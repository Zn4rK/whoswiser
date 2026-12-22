package com.whoswiser

internal fun duelLink(origin: String, code: String) = "$origin/join/$code"
internal fun guestLink(origin: String, code: String) = "$origin/play/$code"

internal val invitationCode = Regex("[A-HJKMNP-Z2-9]{5}")
internal val roomCodePattern = Regex("[A-HJKMNP-Z2-9]{6}")

// Only extract a code. A pasted invitation must never select a server, role or credential.
private fun normalizedRoomCode(input: String) = input.takeIf { it.length == 6 && it.all { c -> c.code < 128 } }
    ?.uppercase()?.takeIf(roomCodePattern::matches)

internal fun roomDeepLink(url: String): String? =
    if (url.startsWith("whoswiser://play/")) normalizedRoomCode(url.removePrefix("whoswiser://play/")) else null

internal fun pastedRoomCode(input: String, origin: String): String? {
    val value = input.trim()
    return normalizedRoomCode(value) ?: roomDeepLink(value)
        ?: normalizedRoomCode(value.removePrefix("$origin/play/"))
        ?: if (origin != ReviewAccount.ORIGIN) normalizedRoomCode(value.removePrefix("https://whoswiser.com/play/")) else null
}

internal fun inviteCodeFrom(scheme: String?, host: String?, segments: List<String>): String? {
    val code = when {
        scheme == "whoswiser" && host == "join" -> segments.singleOrNull()
        scheme == "https" && host == "whoswiser.com" && segments.size == 2 && segments.first() == "join" -> segments.last()
        else -> null
    }
    return code?.uppercase()?.takeIf { it.matches(invitationCode) }
}
