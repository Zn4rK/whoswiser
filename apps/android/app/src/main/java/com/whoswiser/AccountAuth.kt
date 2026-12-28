package com.whoswiser

import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.*
import java.net.URI
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

@Serializable
internal data class Providers(val apple: Boolean, val google: Boolean) {
    val available get() = apple || google
    fun supports(provider: String) = when (provider) {
        "google" -> google
        "apple" -> apple
        else -> false
    }
}

@Serializable internal data class BrowserStart(val url: String, val state: String)
@Serializable internal data class Acknowledgement(val ok: Boolean)

enum class AfterLogin { Home, CreateDuel, JoinDuel, Friends, MyQuizzes }

internal fun String?.isLoginProvider() = this == "apple" || this == "google"

internal fun String?.isPlayerAccount() = isLoginProvider() || this == ReviewAccount.PROVIDER

// The Worker counts UTF-16 code units. Never truncate a pasted name in the middle of an emoji.
internal const val PLAYER_NAME_LIMIT = 16

private val invalidNameCharacters = Regex("""[\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]""")

internal class ProfileName(input: String) {
    val text = input.trim { it.isWhitespace() || it == '\uFEFF' }
    val issue = when {
        text.length !in 1..PLAYER_NAME_LIMIT -> R.string.name_format
        invalidNameCharacters.containsMatchIn(text) -> R.string.name_characters
        else -> null
    }

    fun request(current: String): JsonObject? {
        if (issue != null || text == current) return null
        return buildJsonObject { put("name", text) }
    }
}

internal fun Profile.renamed(user: User, playerId: String, provider: String?): Profile {
    val saved = ProfileName(user.name)
    if (user.id != playerId || user.provider != provider || saved.issue != null || saved.text != user.name || user.name == name) {
        throw SerializationException("Unexpected profile response")
    }
    return copy(name = user.name)
}

internal fun nameError(code: String?) = when (code) {
    "bad_request" -> R.string.invalid_name
    "social_content" -> R.string.name_content
    "social_limit" -> R.string.social_limit
    else -> R.string.connection_failed
}

internal fun localTestOrigin(origin: String) =
    origin.matches(Regex("http://(?:127\\.0\\.0\\.1|localhost)(?::[0-9]{1,5})?")) && validOrigin(origin)

internal fun User.nextScreen(invite: String, destination: AfterLogin): Screen = when {
    invite.isNotEmpty() || destination == AfterLogin.JoinDuel ->
        if (provider.isPlayerAccount()) Screen.Join else Screen.Account(AfterLogin.JoinDuel)
    destination == AfterLogin.CreateDuel && !provider.isPlayerAccount() -> Screen.Account(AfterLogin.CreateDuel)
    destination == AfterLogin.Friends -> if (provider.isPlayerAccount()) Screen.Friends else Screen.Account(destination)
    else -> Screen.Home
}

private val encoder = Base64.getUrlEncoder().withoutPadding()
private val opaque = Regex("[A-Za-z0-9_-]{43}")

internal fun newVerifier(): String = encoder.encodeToString(ByteArray(32).also { SecureRandom().nextBytes(it) })
internal fun verifierChallenge(verifier: String): String =
    encoder.encodeToString(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII)))

internal fun startRequest(provider: String, verifier: String, linking: Boolean) = buildJsonObject {
    put("provider", provider)
    put("intent", if (linking) "link" else "signIn")
    put("challenge", verifierChallenge(verifier))
}

// Only an HTTPS authorization route on the selected Worker may be opened in Custom Tabs.
internal fun BrowserStart.validFor(origin: String): Boolean {
    val target = runCatching { URI(url) }.getOrNull() ?: return false
    return state.matches(opaque) && target.scheme == "https" && target.rawUserInfo == null &&
        "https://" + target.rawAuthority == origin && target.rawFragment == null &&
        target.rawPath.startsWith("/api/auth/") && '%' !in target.rawPath && target.normalize() == target
}

internal data class BrowserResult(val state: String, val code: String?, val error: String?)

// A private-scheme launch may come from any app. Reject ambiguous input before checking pending state.
internal fun parseBrowserResult(url: String): BrowserResult? {
    if (url.length > 1024) return null
    val target = runCatching { URI(url) }.getOrNull() ?: return null
    if (target.scheme != "whoswiser" || target.rawAuthority != "auth" ||
        target.rawPath != "" || target.rawFragment != null) return null
    val pairs = target.rawQuery?.split('&') ?: return null
    if (pairs.size != 2) return null
    val data = pairs.associate { it.substringBefore('=') to it.substringAfter('=', "") }
    val state = data["state"]?.takeIf { it.matches(opaque) } ?: return null
    val code = data["code"]?.takeIf { it.matches(opaque) }
    val error = data["error"]?.takeIf { it == "cancelled" || it == "failed" }
    return if (code != null || error != null) BrowserResult(state, code, error) else null
}

/** Persisted across activity recreation and process death; never serialized into an Android Intent. */
@Serializable
internal data class PendingLogin(
    val state: String, val verifier: String, val provider: String, val linking: Boolean,
    val invite: String, val startedAt: Long, val code: String? = null, val needsName: Boolean = false,
    val destination: AfterLogin = AfterLogin.Home,
) {
    fun alive(now: Long) = now - startedAt in 0L until 10 * 60_000L
    fun matches(result: BrowserResult, now: Long) = code == null && state == result.state && alive(now)
    fun finishRequest(name: String?) = buildJsonObject {
        put("state", state)
        put("code", requireNotNull(code))
        put("verifier", verifier)
        if (!name.isNullOrBlank()) put("name", name.trim())
    }
}

@Serializable
internal data class SavedGuest(val token: String, val room: String?)

@Serializable
internal data class Credentials(
    val token: String? = null, val pending: PendingLogin? = null, val guest: SavedGuest? = null,
) {
    val canStartDemo get() = token == null && pending == null && guest == null
    val persistable get() = !ReviewAccount.reserved(token) && !ReviewAccount.reserved(guest?.token) &&
        (pending == null || pending.provider.isLoginProvider())

    // Account switching never merges identities. Logging out restores the previous guest, if any.
    fun replace(newToken: String?, saveGuest: Boolean, room: String?): Credentials {
        if (newToken == null) return Credentials(token = guest?.token)
        val previous = if (saveGuest) SavedGuest(requireNotNull(token), room) else null
        return Credentials(newToken, guest = previous)
    }
}

@Serializable
internal data class AuthReply(val user: User? = null, val token: String? = null, val nameRequired: Boolean = false) {
    fun session(expectedProvider: String): Session {
        if (user == null || !expectedProvider.isLoginProvider() || user.provider != expectedProvider ||
            token.isNullOrBlank() || ReviewAccount.reserved(token) || nameRequired) {
            throw ApiError("auth_failed")
        }
        return Session(token, user)
    }
}
