package com.whoswiser

internal fun duelLink(origin: String, code: String) = "$origin/join/$code"
internal fun guestLink(origin: String, code: String) = "$origin/play/$code"

internal val invitationCode = Regex("[A-HJKMNP-Z2-9]{5}")

internal fun inviteCodeFrom(scheme: String?, host: String?, segments: List<String>): String? {
    val code = when {
        scheme == "whoswiser" && host == "join" -> segments.singleOrNull()
        scheme == "https" && host == "whoswiser.com" && segments.size == 2 && segments.first() == "join" -> segments.last()
        else -> null
    }
    return code?.uppercase()?.takeIf { it.matches(invitationCode) }
}
