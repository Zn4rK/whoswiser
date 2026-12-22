package com.whoswiser

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.*
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class ApiError(val code: String) : IOException(when (code) {
    "demo_failed" -> txt(R.string.demo_failed)
    "demo_wait" -> txt(R.string.demo_wait)
    "demo_unavailable" -> txt(R.string.demo_unavailable)
    "auth_unavailable" -> txt(R.string.auth_unavailable)
    "account_required" -> txt(R.string.account_required)
    "auth_failed" -> txt(R.string.auth_failed)
    "account_exists" -> txt(R.string.account_linked)
    "credential_store" -> txt(R.string.credential_store)
    "app_required" -> txt(R.string.update_required)
    "unauthorized" -> txt(R.string.expired)
    "not_found" -> txt(R.string.match_missing)
    "not_your_turn" -> txt(R.string.not_your_turn)
    "duel_full" -> txt(R.string.duel_full)
    "duel_finished" -> txt(R.string.duel_finished)
    "invalid_category" -> txt(R.string.invalid_category)
    "no_open_question", "wrong_question" -> txt(R.string.wrong_question)
    "bad_request" -> txt(R.string.bad_request)
    else -> txt(R.string.offline)
})

internal val wire = Json { ignoreUnknownKeys = true }
internal val emptyBody = buildJsonObject {}

internal const val REPORT_LIMIT = 280
internal val questionReasons = linkedMapOf(
    "wrong_answer" to R.string.wrong_answer,
    "multiple_correct" to R.string.multiple_correct,
    "outdated" to R.string.outdated,
    "unclear" to R.string.unclear,
    "typo" to R.string.typo,
)

internal fun Screen.Play.reportPayload(reason: String, note: String): JsonObject? {
    val id = answer?.questionId ?: return null
    if (report != null || reason !in questionReasons || note.length > REPORT_LIMIT) return null
    return buildJsonObject {
        put("questionId", id)
        put("reason", reason)
        if (note.isNotBlank()) put("note", note.trim())
    }
}

// Only an explicit category selection can start a timed question.
internal fun openRequest(category: String?) = buildJsonObject {
    put("open", true)
    if (category != null) put("category", category)
}

internal fun RoomVote.payload(game: Int) = buildJsonObject {
    put("game", game)
    putJsonArray("categories") { categories.forEach { add(it) } }
    put("count", count)
}

internal class Api(context: Context, private val review: ReviewAccount? = null) {
    val isReview get() = review != null
    private var reviewRoom: String? = null
    private val settings = context.getSharedPreferences("settings", Context.MODE_PRIVATE)
    var origin: String = if (isReview) ReviewAccount.ORIGIN else if (BuildConfig.DEBUG) {
        settings.getString("origin", null)?.takeIf(::validOrigin) ?: BuildConfig.ORIGIN
    } else BuildConfig.ORIGIN
        private set
    // A token and room are always bound to one origin, including when switching debug servers.
    private val store = CredentialStore(settings)
    suspend fun seats(player: String) = store.seats(origin, player)
    fun clearSeats(player: String) = store.clearSeats(origin, player)
    private var credentials by mutableStateOf(Credentials())
    private val roomKey get() = "room@$origin"
    val token get() = review?.token ?: credentials.token
    val canReview get() = !isReview && credentials.canStartDemo
    internal val pending get() = credentials.pending
    internal val hasGuest get() = credentials.guest != null
    var room: String?
        get() = if (isReview) reviewRoom else settings.getString(roomKey, null)
        set(value) {
            if (isReview) reviewRoom = value
            else settings.edit().putString(roomKey, value).apply()
        }

    fun configure(url: String) {
        require(!isReview && BuildConfig.DEBUG && validOrigin(url))
        origin = url
        credentials = Credentials()
        settings.edit().putString("origin", origin).apply()
    }

    internal suspend fun restore() {
        check(!isReview)
        credentials = store.load(origin)
    }

    internal suspend fun saveLogin(login: PendingLogin?) {
        check(!isReview)
        val next = credentials.copy(pending = login)
        store.save(origin, next)
        credentials = next
    }

    internal suspend fun replaceSession(token: String?, keepRoom: Boolean = false, saveGuest: Boolean = false) {
        if (isReview || ReviewAccount.reserved(token)) throw ApiError("auth_failed")
        val restored = if (token == null) credentials.guest else null
        val next = credentials.replace(token, saveGuest, room)
        store.save(origin, next, clearRoom = !keepRoom, restoredRoom = restored?.room)
        credentials = next
    }

    internal suspend inline fun <reified T> loginRequest(path: String, data: JsonObject, linking: Boolean): T = try {
        request("auth/$path", data, authenticated = linking) { wire.decodeFromString<T>(it) }
    } catch (e: ApiError) {
        // A failed anonymous sign-in says nothing about a local guest session kept during switching.
        if (!linking && e.code == "unauthorized") throw ApiError("auth_failed")
        throw e
    }

    internal suspend fun languages(): List<LanguageChoice> =
        request("languages", null, authenticated = false) { wire.decodeFromString<List<LanguageChoice>>(it) }

    internal suspend fun providers(): Providers =
        request("auth/providers", null, authenticated = false) { wire.decodeFromString<Providers>(it) }

    internal suspend inline fun <reified T> call(path: String, body: JsonObject? = null): T =
        request(path, body) { wire.decodeFromString<T>(it) }

    // Capture the active origin and bearer together, then decode on the exchange's IO dispatcher.
    internal suspend fun <T> request(path: String, body: JsonObject?, authenticated: Boolean = true, decode: (String) -> T): T =
        exchange(URL("$origin/api/$path"), if (authenticated) token else null, body) { http ->
            decode(http.inputStream.bufferedReader().use { it.readText() })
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

internal suspend fun <T> exchange(
    url: URL, bearer: String?, body: JsonObject?, streamAnswer: Boolean = false,
    roomTicket: String? = null,
    read: suspend (HttpURLConnection) -> T,
): T = withContext(Dispatchers.IO) {
    require(roomTicket == null || (bearer == null && roomTicketPattern.matches(roomTicket)))
    ReviewAccount.checkRoute(url, bearer)
    val http = url.openConnection() as HttpURLConnection
    try {
        http.instanceFollowRedirects = false
        http.useCaches = false
        http.setRequestProperty("X-WhosWiser-Client", "android")
        http.setRequestProperty(QuestionLanguage.HEADER, QuestionLanguage.current)
        http.connectTimeout = 7000
        http.readTimeout = 10000
        if (bearer != null) http.setRequestProperty("Authorization", "Bearer $bearer")
        if (roomTicket != null) http.setRequestProperty("X-Room-Ticket", roomTicket)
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
            throw ApiError(code ?: when {
                roomTicket != null && http.responseCode == 401 -> "seat_lost"
                roomTicket != null && http.responseCode == 404 -> "not_found"
                else -> "unknown"
            })
        }
        read(http)
    } finally {
        http.disconnect()
    }
}

fun validOrigin(url: String): Boolean =
    url.matches(Regex("https?://[a-zA-Z0-9._-]+(:[0-9]{1,5})?")) &&
        runCatching {
            val target = URL(url)
            target.port in -1..65535 && !target.host.equals(URL(ReviewAccount.ORIGIN).host, ignoreCase = true)
        }.getOrDefault(false)
