package com.whoswiser

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.*
import okhttp3.*
import java.io.IOException

// No application-level heartbeat. A quiet lobby should generate no Worker requests.
private val roomClient = OkHttpClient.Builder().followRedirects(false).build()

internal fun retryDelay(failures: Int): Long = 2_000L shl failures.coerceIn(0, 4)

private fun parseRoom(text: String): Room {
    val body = wire.parseToJsonElement(text).jsonObject
    val error = body["error"]?.jsonObject
    if (error != null) throw ApiError(error.getValue("code").jsonPrimitive.content)
    return wire.decodeFromJsonElement(body)
}

/**
 * One connection per visible room. OkHttp callbacks only write to a channel.
 * The caller's coroutine handles snapshots and acknowledges commands in order.
 */
internal class RoomSocket(origin: String, private val code: String, token: String) {
    private val request = Request.Builder().url("$origin/api/rooms/$code/ws")
        .header("Authorization", "Bearer $token").build()
    private val messages = Channel<String>(capacity = 128)
    private var socket: WebSocket? = null
    private class Pending(val game: Int, val index: Int, val answering: Boolean) {
        val ack = CompletableDeferred<Unit>()
        fun confirmedBy(room: Room) = room.game == game && (room.index > index ||
            (answering && room.index == index && (room.choice != null || room.phase == "reveal")))
    }
    private var pending: Pending? = null

    private val listener = object : WebSocketListener() {
        override fun onMessage(webSocket: WebSocket, text: String) {
            if (messages.trySend(text).isFailure) messages.close(IOException("Room updates overflow"))
        }

        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
            webSocket.close(1000, null)
            messages.close(IOException("Room closed"))
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
            messages.close(IOException("Room disconnected", t))
        }
    }

    suspend fun advance(index: Int, game: Int = 1) = send(index, null, game)
    suspend fun answer(index: Int, choice: Int, game: Int = 1) = send(index, choice, game)

    /** False means the command was never queued and it is safe to use the HTTP fallback. */
    private suspend fun send(index: Int, choice: Int?, game: Int): Boolean {
        val active = socket ?: return false
        check(pending == null)
        val move = Pending(game, index, choice != null)
        pending = move
        try {
            val command = buildJsonObject {
                put("type", if (choice == null) "next" else "answer")
                put("index", index)
                if (choice != null) put("choice", choice)
                if (game > 1) put("game", game)
            }
            if (!active.send(command.toString())) return false
            // A lost response must not trigger an automatic second move. Re-sync on reconnect.
            if (withTimeoutOrNull(7_000L) { move.ack.await() } == null) {
                active.cancel()
                throw IOException("Missing room acknowledgement")
            }
            return true
        } finally {
            pending = null
        }
    }

    suspend fun watch(onRoom: (Room) -> Unit) {
        val active = roomClient.newWebSocket(request, listener)
        try {
            var wait: Long? = 10_000L // Bound the handshake and initial snapshot.
            while (true) {
                val timeout = wait
                val text = if (timeout == null) messages.receive()
                    else withTimeoutOrNull(timeout) { messages.receive() }
                        ?: throw IOException("Missing room snapshot")
                val next = try {
                    parseRoom(text)
                } catch (e: ApiError) {
                    val command = pending ?: throw e
                    command.ack.completeExceptionally(e)
                    continue
                }
                if (next.code != code) throw IOException("Wrong room")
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
