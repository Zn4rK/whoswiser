package com.whoswiser

import android.os.SystemClock
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.IOException

// Cloudflare can return a plain gateway error with no application error code.
internal fun IOException.refreshRoom() = this !is ApiError || when (code) {
    "unknown", "wrong_question", "no_open_question", "not_found" -> true
    else -> false
}

/**
 * One foreground visit to a room. Like the view model, all methods run on Main.
 * Only a NEW connection's first snapshot or a fresh HTTP read can settle an
 * uncertain delivery. An unrelated count from the old socket never qualifies.
 */
internal class RoomConnection(
    private val open: () -> RoomSocket,
    private val read: suspend () -> Room,
    private val post: suspend (String, JsonObject) -> Room,
    private val current: () -> Screen.Couch?,
    private val accept: (Room) -> Unit,
    private val interrupted: () -> Unit,
    private val now: () -> Long = SystemClock::elapsedRealtime,
) {
    private val restart = MutableStateFlow(0)
    private val fresh = MutableStateFlow(0)
    private var active = false
    private var live: RoomSocket? = null

    /** Wake a sleeping backoff immediately after a Wi-Fi/mobile handoff. */
    fun reconnect() {
        if (active) restart.value++
    }

    suspend fun watch() {
        active = true
        try {
            restart.collectLatest { connect() }
        } finally {
            // A paused or dismissed screen must not send a delayed second command.
            active = false
            fresh.value++
        }
    }

    private suspend fun connect() {
        var failures = 0
        while (current() != null) {
            val stream = open()
            val started = now()
            var received = false
            try {
                stream.watch { room ->
                    if (current() != null) {
                        live = stream
                        accept(room)
                        if (!received) fresh.value++
                        received = true
                    }
                }
                return
            } catch (e: Exception) {
                if (e !is IOException && e !is SerializationException) throw e
                if (e is ApiError && e.endsRoom()) throw e
            } finally {
                live = null
            }
            if (current() == null) return
            interrupted()
            // Reopen a dropped live stream directly. If the upgrade itself is
            // unavailable, keep recovering snapshots via the authenticated API.
            if (!received) {
                try {
                    val snapshot = read()
                    if (current() == null) return
                    accept(snapshot)
                    fresh.value++
                } catch (e: Exception) {
                    if (e !is IOException && e !is SerializationException) throw e
                    if (e is ApiError && (e.endsRoom() || e.code == "unauthorized")) throw e
                }
            }
            if (now() - started > 30_000L) failures = 0
            delay(retryDelay(failures++))
        }
    }

    private fun outstanding(turn: Room, choice: Int?, pin: MapPin?): Boolean {
        val page = current() ?: return false
        if (!active || !page.room.sameTurn(turn)) return false
        if (pin != null) return page.accepts(pin, now())
        return if (choice == null) page.hosting && page.room.phase == turn.phase &&
            (turn.phase == "lobby" || turn.phase == "reveal") && page.room.players.isNotEmpty()
        else page.accepts(choice, now())
    }

    /**
     * The server checks game and index atomically, accepting an identical
     * answer only once. Never replay a different pick, a kick, or a fresh room.
     */
    suspend fun move(turn: Room, choice: Int? = null, pin: MapPin? = null) {
        require(pin == null || choice == null)
        if (!outstanding(turn, choice, pin)) return
        val initial = fresh.value
        val stream = live
        suspend fun submit() {
            val snapshot = post(if (pin != null) "pin" else if (choice == null) "next" else "answer", buildJsonObject {
                put("game", turn.game)
                put("index", turn.index)
                if (choice != null) put("choice", choice)
                if (pin != null) putPin(pin)
            })
            if (active && current()?.room?.sameTurn(turn) == true) accept(snapshot)
        }
        try {
            try {
                val sent = when {
                    pin != null -> stream?.pin(turn.index, pin, turn.game)
                    choice != null -> stream?.answer(turn.index, choice, turn.game)
                    else -> stream?.advance(turn.index, turn.game)
                }
                if (sent != true) submit()
                return
            } catch (e: IOException) {
                if (e is ApiError) throw e
                if (!outstanding(turn, choice, pin)) return
                // A failed socket is already rejoining. A failed HTTP fallback
                // may need to interrupt a much longer offline backoff.
                if (stream == null) reconnect()
            }
            // Give brief handoffs a chance, but never start a quiz minutes later.
            withTimeoutOrNull(4_000L) { fresh.first { it != initial } } ?: return
            if (outstanding(turn, choice, pin)) submit()
        } catch (e: IOException) {
            if (!active || current()?.room?.sameTurn(turn) != true) return
            if (!e.refreshRoom()) throw e
            interrupted()
            reconnect()
        }
    }
}
