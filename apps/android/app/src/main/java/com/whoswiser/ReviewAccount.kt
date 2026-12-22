package com.whoswiser

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URL

/** Only this flow can install a review session. Neither the origin nor the provider
 * is configurable by deep link, debug server settings or an OAuth response. */
internal class ReviewAccount private constructor(val user: User, val token: String) {
    companion object {
        const val ORIGIN = "https://whoswiser-play-review.eagerpatch.workers.dev"
        const val PROVIDER = "review"
        private val tokenPattern = Regex("review[.]ww[.][A-Za-z0-9_-]{43}")

        fun reserved(token: String?) = token?.startsWith("review.") == true

        fun checkRoute(url: URL, bearer: String?) {
            // Validate the actual destination at the HTTP and websocket boundaries.
            val reviewHost = url.host.equals(URL(ORIGIN).host, ignoreCase = true)
            if (!reviewHost && !reserved(bearer)) return
            if (url.toExternalForm().startsWith("$ORIGIN/api/") &&
                (bearer == null || tokenPattern.matches(bearer))) return
            throw ApiError("auth_failed")
        }

        fun validated(session: Session): ReviewAccount {
            if (session.user.provider != PROVIDER || session.user.id.isBlank() ||
                session.user.name.isBlank() || !tokenPattern.matches(session.token)) {
                throw ApiError("demo_failed")
            }
            return ReviewAccount(session.user, session.token)
        }

        fun request(username: String, password: String): Request {
            val payload = buildJsonObject {
                put("username", username.trim().lowercase())
                put("password", password)
            }
            return Request.Builder().url("$ORIGIN/api/review/login")
                .header("X-WhosWiser-Client", "android")
                .header(QuestionLanguage.HEADER, QuestionLanguage.current)
                .header("Cache-Control", "no-store")
                .post(payload.toString().toRequestBody("application/json".toMediaType())).build()
        }

        // No OAuth bearer, cookies, disk cache, automatic retries or redirects.
        private val client by lazy { liveClient.newBuilder().retryOnConnectionFailure(false).build() }

        suspend fun signIn(username: String, password: String): ReviewAccount = withContext(Dispatchers.IO) {
            client.newCall(request(username, password)).execute().use { reply ->
                if (reply.code != 200) throw ApiError(when (reply.code) {
                    400, 401, 403 -> "demo_failed"
                    429 -> "demo_wait"
                    else -> "demo_unavailable"
                })
                val data = reply.body?.string() ?: throw ApiError("demo_failed")
                try {
                    validated(wire.decodeFromString<Session>(data))
                } catch (_: SerializationException) {
                    throw ApiError("demo_failed")
                }
            }
        }
    }
}
