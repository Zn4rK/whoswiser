package com.whoswiser

import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.conflate
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*
import okhttp3.*
import java.io.IOException
import java.net.URL
import java.util.UUID

@Serializable
internal data class Person(
    val id: String, val name: String, val relation: String, val unread: Int,
    val latest: String? = null, val at: Long,
)

@Serializable
internal data class Friends(
    val code: String, val agreed: Boolean, val suspended: Boolean, val people: List<Person>,
) {
    val badge: Int get() = if (suspended) 0 else people.sumOf {
        when (it.relation) {
            "incoming" -> 1
            "friend" -> it.unread
            else -> 0
        }
    }

    fun friend(id: String) = people.firstOrNull { !suspended && it.id == id && it.relation == "friend" }
}

@Serializable
internal data class ChatMessage(
    val id: Long, val sender: String, val text: String, val at: Long, val duelCode: String? = null,
)

@Serializable
internal data class History(val messages: List<ChatMessage>, val more: Boolean) {
    // Keep previously loaded pages only when they overlap the latest batch. If a
    // whole page arrived in the background, start from that page so paging can't skip a gap.
    fun refreshed(latest: History): History {
        val first = latest.messages.firstOrNull()?.id
        if (!latest.more || messages.none { it.id == first }) return latest
        return merge(latest.messages)
    }

    fun merge(incoming: List<ChatMessage>, earlier: Boolean = more): History {
        val all = (messages + incoming).associateBy { it.id }.values.sortedBy { it.id }.takeLast(200)
        return History(all, earlier && all.size < 200)
    }
}

internal fun friendCode(text: String): String? =
    text.replace(Regex("[\\s-]"), "").uppercase().takeIf { it.matches(Regex("[A-Z0-9]{8}")) }

internal fun String.canSend() = isNotBlank() && length <= 500 && lines().size <= 5

// The same nonce is retained across an ambiguous failure and a manual retry.
// A challenge has no user-entered body. Only an explicit confirmation creates one.
internal data class Outgoing(val text: String?, val nonce: String = UUID.randomUUID().toString()) {
    fun body() = buildJsonObject {
        put("nonce", nonce)
        if (text != null) put("text", text)
    }
}

internal fun socialError(e: Exception): String = when ((e as? ApiError)?.code) {
    "account_required", "unauthorized" -> "Logga in igen för att öppna Vänner."
    "bad_request" -> "Kontrollera uppgifterna och försök igen."
    "not_found" -> "Koden eller spelaren är inte tillgänglig."
    "social_conflict" -> "Kontrollera vänlistan. Du kan inte lägga till dig själv eller samma vän två gånger."
    "social_limit" -> "Du har nått gränsen just nu. Försök igen lite senare."
    "social_rules" -> "Godkänn spelreglerna först."
    "social_suspended" -> "Ditt konto har inte tillgång till Vänner och chatt just nu."
    "social_content" -> "Undvik länkar, mejladresser och telefonnummer i meddelanden och spelarnamn."
    else -> "Ingen kontakt med Vänner. Försök igen."
}

/** Bound to a single verified session. A later account cannot inherit an old pending request. */
internal class SocialApi(origin: String, private val bearer: String) {
    private val base = "$origin/api/friends"

    private suspend inline fun <reified T> fetch(path: String, body: JsonObject? = null): T =
        exchange(URL(base + path), bearer, body) { connection ->
            wire.decodeFromString<T>(connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() })
        }

    private fun user(id: String): String {
        if (!id.matches(Regex("[A-Za-z0-9_-]+"))) throw ApiError("bad_request")
        return "/$id"
    }

    suspend fun overview(): Friends = fetch("")
    suspend fun agree(): Friends = fetch("/agree", buildJsonObject { put("accept", true) })
    suspend fun request(code: String): Friends = fetch("/request", buildJsonObject { put("code", code) })
    suspend fun action(id: String, action: String): Friends =
        fetch(user(id) + "/action", buildJsonObject { put("action", action) })

    suspend fun messages(id: String, before: Long? = null): History =
        fetch(user(id) + "/messages" + (before?.let { "?before=$it" } ?: ""))

    suspend fun send(id: String, outgoing: Outgoing): ChatMessage {
        val endpoint = if (outgoing.text == null) "/challenge" else "/messages"
        return fetch(user(id) + endpoint, outgoing.body())
    }

    suspend fun read(id: String, through: Long) =
        fetch<Acknowledgement>(user(id) + "/read", buildJsonObject { put("through", through) }).ok

    suspend fun report(id: String, message: Long?, reason: String) =
        fetch<Acknowledgement>(user(id) + "/report", buildJsonObject {
            put("reason", reason)
            if (message != null) put("messageId", message)
        }).ok

    // No application heartbeat, messages or access tokens in the URL. Each connection starts with
    // a refresh because an invalidation can have been missed while the app was in the background.
    fun changes() = callbackFlow<Unit> {
        val request = Request.Builder().url("$base/ws").header("Authorization", "Bearer $bearer").build()
        val socket = liveClient.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) { trySend(Unit) }
            override fun onMessage(webSocket: WebSocket, text: String) {
                val kind = runCatching { wire.parseToJsonElement(text).jsonObject["type"]?.jsonPrimitive?.content }.getOrNull()
                if (kind == "changed") trySend(Unit)
            }
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
                close(IOException("Friends disconnected"))
            }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                close(IOException("Friends disconnected", t))
            }
        })
        awaitClose { socket.close(1000, null) }
    }.conflate()
}
