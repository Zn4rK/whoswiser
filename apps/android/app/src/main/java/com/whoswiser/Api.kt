package com.whoswiser

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.*
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class ApiError(val code: String) : IOException(when (code) {
    "app_required" -> "Uppdatera appen för att leda soffquizet."
    "unauthorized" -> "Din spelarsession har gått ut."
    "not_found" -> "Vi hittar ingen match med den koden."
    "not_your_turn" -> "Det är inte din tur just nu."
    "duel_full" -> "Duellen är redan full."
    "duel_finished" -> "Duellen är avslutad."
    "invalid_category" -> "Välj en annan kategori."
    "no_open_question", "wrong_question" -> "Frågan har redan stängts."
    "bad_request" -> "Kontrollera dina uppgifter och försök igen."
    else -> "Servern svarar inte. Försök igen."
})

internal val wire = Json { ignoreUnknownKeys = true }
internal val emptyBody = buildJsonObject {}

internal fun RoomVote.payload(game: Int) = buildJsonObject {
    put("game", game)
    putJsonArray("categories") { categories.forEach { add(it) } }
    put("count", count)
}

class Api(context: Context) {
    private val settings = context.getSharedPreferences("settings", Context.MODE_PRIVATE)
    var origin: String = settings.getString("origin", null) ?: BuildConfig.ORIGIN
        private set
    // A token and room are always bound to one origin, including when switching debug servers.
    private val authKey get() = "token@$origin"
    private val roomKey get() = "room@$origin"
    var token: String?
        get() = settings.getString(authKey, null)
        set(value) { settings.edit().putString(authKey, value).apply() }
    var room: String?
        get() = settings.getString(roomKey, null)
        set(value) { settings.edit().putString(roomKey, value).apply() }

    fun configure(url: String) {
        require(BuildConfig.DEBUG && validOrigin(url))
        origin = url
        settings.edit().putString("origin", origin).apply()
    }

    internal suspend inline fun <reified T> call(path: String, body: JsonObject? = null): T =
        wire.decodeFromString(request(path, body))

    suspend fun request(path: String, body: JsonObject?): String =
        exchange(URL("$origin/api/$path"), token, body) { http ->
            http.inputStream.bufferedReader().use { it.readText() }
        }

    suspend fun submit(route: String, body: JsonObject, verdict: (Answer) -> Unit): Stats? =
        postAnswer(URL("$origin/api/$route/answer"), token, body, verdict)
}

private const val NDJSON = "application/x-ndjson"

/** Publish the committed answer on the caller's dispatcher before waiting for optional stats. */
internal suspend fun postAnswer(url: URL, bearer: String?, body: JsonObject, verdict: (Answer) -> Unit): Stats? {
    val caller = currentCoroutineContext().minusKey(Job)
    return exchange(url, bearer, body, streamAnswer = true) { http ->
        val streaming = http.contentType?.substringBefore(';')?.trim().equals(NDJSON, ignoreCase = true)
        http.inputStream.bufferedReader(Charsets.UTF_8).use { input ->
            val json = if (streaming) input.readLine() ?: throw IOException("No verdict") else input.readText()
            val first = wire.decodeFromString<Answer>(json)
            withContext(caller) { verdict(first) }
            if (!streaming) return@use null
            try {
                val second = input.readLine()?.let { wire.decodeFromString<Answer>(it) }
                second?.takeIf { it.questionId == first.questionId }?.stats
            } catch (_: IOException) {
                null // The score was committed even if the remaining stream was interrupted.
            } catch (_: kotlinx.serialization.SerializationException) {
                null
            }
        }
    }
}

private suspend fun <T> exchange(
    url: URL, bearer: String?, body: JsonObject?, streamAnswer: Boolean = false,
    read: suspend (HttpURLConnection) -> T,
): T = withContext(Dispatchers.IO) {
    val http = url.openConnection() as HttpURLConnection
    try {
        http.instanceFollowRedirects = false
        http.useCaches = false
        http.setRequestProperty("X-WhosWiser-Client", "android")
        http.connectTimeout = 7000
        http.readTimeout = 10000
        if (bearer != null) http.setRequestProperty("Authorization", "Bearer $bearer")
        if (streamAnswer) {
            http.setRequestProperty("Accept", NDJSON)
            http.setRequestProperty("Accept-Encoding", "identity")
        }
        if (body != null) {
            http.requestMethod = "POST"
            http.doOutput = true
            http.setRequestProperty("Content-Type", "application/json")
            http.outputStream.use { it.write(body.toString().toByteArray()) }
        }
        if (http.responseCode !in 200..299) {
            val response = http.errorStream?.bufferedReader()?.use { it.readText() }
            val code = runCatching {
                wire.parseToJsonElement(response.orEmpty()).jsonObject["error"]
                    ?.jsonObject?.get("code")?.jsonPrimitive?.content
            }.getOrNull()
            throw ApiError(code ?: "unknown")
        }
        read(http)
    } finally {
        http.disconnect()
    }
}

fun validOrigin(url: String): Boolean =
    url.matches(Regex("https?://[a-zA-Z0-9._-]+(:[0-9]{1,5})?")) &&
        runCatching { URL(url).port in -1..65535 }.getOrDefault(false)
