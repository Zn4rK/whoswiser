package com.whoswiser

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.IOException
import java.net.URL
import java.security.SecureRandom

internal val roomTicketPattern = Regex("[0-9a-f]{64}")

/** One independent credential per room. Never put a ticket in a screen, intent, URL or log. */
@Serializable
internal class GuestSeat private constructor(
    val code: String, private val ticket: String, val name: String?, val lastUsed: Long,
) {
    init {
        require(roomCodePattern.matches(code) && roomTicketPattern.matches(ticket))
    }

    companion object {
        fun issue(code: String): GuestSeat {
            val random = ByteArray(32).also { SecureRandom().nextBytes(it) }
            val ticket = random.joinToString("") { (it.toInt() and 255).toString(16).padStart(2, '0') }
            return GuestSeat(code, ticket, null, System.currentTimeMillis())
        }
    }

    fun confirmed(name: String?) = GuestSeat(code, ticket, name, System.currentTimeMillis())
    fun matches(other: GuestSeat?) = code == other?.code && ticket == other.ticket
    fun socket(origin: String) = RoomSocket(origin, code, token = null, ticket = ticket)

    suspend fun join(origin: String, name: String): Room =
        request(origin, "join", buildJsonObject { put("name", name); put("mapSupport", true) })

    suspend fun request(origin: String, action: String? = null, body: JsonObject? = null): Room {
        require(action in listOf(null, "join", "vote", "answer", "pin", "leave") && (action == null) == (body == null))
        val url = URL("$origin/api/rooms/$code" + (action?.let { "/$it" } ?: ""))
        try {
            return exchange(url, bearer = null, body, roomTicket = ticket) { http ->
                val room = wire.decodeFromString<Room>(http.inputStream.bufferedReader().use { it.readText() })
                if (room.code != code) throw IOException("Wrong room")
                if (action != "leave" && !room.playing) throw ApiError("seat_lost")
                room
            }
        } catch (e: ApiError) {
            // A retired ticket says nothing about the player's account session.
            if (e.code == "unauthorized") throw ApiError("seat_lost")
            throw e
        }
    }
}

/** One instance per server and signed-in or local player, in memory only for review. */
internal class GuestSeats(
    initial: List<GuestSeat> = emptyList(),
    private val save: suspend (List<GuestSeat>) -> Unit = {},
) {
    private val lock = Mutex()
    private var seats by mutableStateOf(initial)
    operator fun get(code: String) = seats.find { it.code == code }
    val recent get() = seats.firstOrNull { it.name != null && it.lastUsed >= System.currentTimeMillis() - 4 * 60 * 60_000L }

    // Persist before the POST. A lost response or process death can safely retry the same join.
    suspend fun acquire(code: String) = lock.withLock {
        get(code) ?: GuestSeat.issue(code).also { replace(it) }
    }

    suspend fun confirm(seat: GuestSeat, name: String) = lock.withLock {
        if (seat.matches(get(seat.code))) replace(seat.confirmed(name))
    }

    suspend fun retire(seat: GuestSeat, reason: ApiError?) = lock.withLock {
        if (!seat.matches(get(seat.code))) return@withLock
        // A kick retires a ticket even across rematches. Hide the shortcut but keep using
        // the same ticket for this code. Only an explicit leave frees up a fresh seat.
        val blocked = reason?.code == "seat_removed" || reason?.code == "seat_lost"
        replace(seat.confirmed(null), remove = !blocked)
    }

    private suspend fun replace(seat: GuestSeat, remove: Boolean = false) {
        val rest = seats.filterNot { it.code == seat.code }
        val next = if (remove) rest else (listOf(seat) + rest).take(32)
        save(next)
        seats = next
    }
}

internal fun ApiError.endsRoom() = code in listOf("not_found", "seat_lost", "seat_left", "seat_removed")

internal fun roomIssue(code: String) = when (code) {
    "not_found" -> R.string.room_missing
    "seat_removed" -> R.string.room_removed
    "seat_lost", "seat_left" -> R.string.room_lost
    "not_your_turn" -> R.string.room_started
    "duel_full" -> R.string.room_full
    "bad_request" -> R.string.name_taken
    else -> R.string.connection_failed
}
