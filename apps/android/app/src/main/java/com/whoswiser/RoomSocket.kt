package com.whoswiser

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.*
import okhttp3.*
import java.io.IOException
import java.net.URL

// No application-level heartbeat. A quiet lobby should generate no Worker requests.
internal val liveClient = OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
    .cookieJar(CookieJar.NO_COOKIES).build()

// Recover quickly from a single radio handoff. Repeated failures use bounded backoff.
internal fun retryDelay(failures: Int): Long =
    if (failures <= 0) 250L else 2_000L shl (failures - 1).coerceAtMost(4)

private fun parseRoom(text: String): Room = try {
    wire.decodeFromString<Room>(text)
} catch (e: SerializationException) {
    val error = wire.parseToJsonElement(text).jsonObject["error"]?.jsonObject ?: throw e
    throw ApiError(error.getValue("code").jsonPrimitive.content)
}

/**
 * Parse each snapshot once on OkHttp's reader thread, away from Compose and touch input.
 * The caller's coroutine handles snapshots and acknowledges commands in order.
 */
internal class RoomSocket(origin: String, private val code: String, token: String?, private val ticket: String? = null) {
    init {
        require((token == null) != (ticket == null))
        require(ticket == null || roomTicketPattern.matches(ticket))
        ReviewAccount.checkRoute(URL("$origin/api/rooms/$code/ws"), token)
    }
    private val request = Request.Builder().url("$origin/api/rooms/$code/ws" + if (ticket != null) "?role=guest" else "")
        .header(QuestionLanguage.HEADER, QuestionLanguage.current)
        .apply { if (token != null) header("Authorization", "Bearer $token") }.build()
    private val messages = Channel<Result<Room>>(capacity = 128)
    private var socket: WebSocket? = null
    private class Pending(val game: Int, val index: Int, val answering: Boolean) {
        val ack = CompletableDeferred<Unit>()
        fun confirmedBy(room: Room) = room.game == game && (room.index > index ||
            (answering && room.index == index && (room.choice != null || room.phase == "reveal")))
    }
    private var pending: Pending? = null

    private val listener = object : WebSocketListener() {
        override fun onOpen(webSocket: WebSocket, response: Response) {
            if (ticket != null) webSocket.send(buildJsonObject {
                put("type", "guest")
                put("ticket", ticket)
                put("mapSupport", true)
            }.toString())
        }

        override fun onMessage(webSocket: WebSocket, text: String) {
            val result = runCatching { parseRoom(text) }
            if (messages.trySend(result).isFailure) messages.close(IOException("Room updates overflow"))
        }

        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
            webSocket.close(1000, null)
            messages.close(when {
                code == 4004 -> ApiError("not_found")
                ticket != null && code == 4002 -> ApiError("seat_left")
                ticket != null && code == 4003 -> ApiError("seat_removed")
                else -> IOException("Room closed")
            })
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
            // An expired room, or a code reassigned to another host, cannot be resumed.
            messages.close(when {
                ticket != null && response?.code in listOf(401, 403) -> ApiError("seat_lost")
                response?.code == 404 || response?.code == 403 -> ApiError("not_found")
                else -> IOException("Room disconnected", t)
            })
        }
    }

    suspend fun advance(index: Int, game: Int = 1) = send(index, null, game)
    suspend fun answer(index: Int, choice: Int, game: Int = 1) = send(index, choice, game)
    suspend fun pin(index: Int, point: MapPin, game: Int) = send(index, null, game, point)

    /** False means the command was never queued and it is safe to use the HTTP fallback. */
    private suspend fun send(index: Int, choice: Int?, game: Int, pin: MapPin? = null): Boolean {
        val answering = choice != null || pin != null
        if (ticket != null && !answering) return false
        val active = socket ?: return false
        check(pending == null)
        val move = Pending(game, index, answering)
        pending = move
        try {
            val command = buildJsonObject {
                put("type", if (pin != null) "pin" else if (answering) "answer" else "next")
                put("index", index)
                if (choice != null) put("choice", choice)
                if (pin != null) putPin(pin)
                if (ticket != null || game > 1 || pin != null) put("game", game)
            }
            if (!active.send(command.toString())) return false
            // A stale connection can accept a write locally without ever delivering it.
            // RoomConnection reconciles the turn against a fresh snapshot before a retry.
            if (withTimeoutOrNull(1_250L) { move.ack.await() } == null) {
                active.cancel()
                throw IOException("Missing room acknowledgement")
            }
            return true
        } finally {
            pending = null
        }
    }

    suspend fun watch(onRoom: (Room) -> Unit) {
        val active = liveClient.newWebSocket(request, listener)
        try {
            var wait: Long? = 10_000L // Bound the handshake and initial snapshot.
            while (true) {
                val timeout = wait
                val snapshot = if (timeout == null) messages.receive()
                    else withTimeoutOrNull(timeout) { messages.receive() }
                        ?: throw IOException("Missing room snapshot")
                val next = try {
                    snapshot.getOrThrow()
                } catch (e: ApiError) {
                    if (ticket != null && e.code == "unauthorized") throw ApiError("seat_lost")
                    if (ticket != null && e.endsRoom()) throw e
                    val command = pending ?: throw e
                    command.ack.completeExceptionally(e)
                    continue
                }
                if (next.code != code) throw IOException("Wrong room")
                if (ticket != null && !next.playing) throw ApiError("seat_lost")
                socket = active
                onRoom(next)
                pending?.let {
                    if (next.game > it.game) it.ack.completeExceptionally(ApiError("wrong_question"))
                    else if (it.confirmedBy(next)) it.ack.complete(Unit)
                }
                // Only an active question has a deadline for the next push (the reveal).
                wait = next.question?.takeIf { next.phase == "question" }?.let {
                    (it.startsAt + it.timeLimitMs - next.serverNow).coerceAtLeast(0) + 5_000L
                }
            }
        } finally {
            socket = null
            pending?.ack?.completeExceptionally(IOException("Room disconnected"))
            messages.cancel()
            active.close(1000, null)
        }
    }
}
