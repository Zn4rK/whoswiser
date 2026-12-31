package com.whoswiser

import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonObject
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test

class RoomConnectionTest : SwedishTextTest() {
    private val lobby = Room("ABC234", "lobby", -1, 2, listOf(Player("Agnes", 0)),
        0, null, null, 1000, you = "Agnes", game = 2)
    private val asking = lobby.copy(phase = "question", index = 0, question =
        Question(1, 0, 2, "Djur", "Ugglor", "Vilken?", listOf("A", "B", "C", "D"), 1000, 15000, 1000))

    private class Visit(val server: MockWebServer, initial: Room) {
        private var page = Screen.Couch(initial, initial.deadline(1000L))
        private val path = "/api/rooms/" + initial.code
        val commands = Channel<String>(Channel.UNLIMITED)
        val snapshots = Channel<Room>(Channel.UNLIMITED)
        var interruptions = 0
        private suspend fun request(route: String, body: JsonObject? = null) =
            exchange(server.url(route).toUrl(), "host-token", body) {
                wire.decodeFromString<Room>(it.inputStream.bufferedReader().use { reader -> reader.readText() })
            }

        val link = RoomConnection(
            open = { RoomSocket(server.url("/").toString().trimEnd('/'), initial.code, "host-token") },
            read = { request(path) },
            post = { action, body -> request("$path/$action", body) },
            current = { page },
            accept = { page = page.updated(it, 1000L); snapshots.trySend(page.room) },
            interrupted = { interruptions++ },
            now = { 1000L },
        )

        fun socket(room: Room, silent: Boolean = false) {
            server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    webSocket.send(wire.encodeToString(room))
                }
                override fun onMessage(webSocket: WebSocket, text: String) {
                    commands.trySend(text)
                    if (!silent) webSocket.close(1000, null)
                }
                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                    webSocket.close(1000, null)
                }
            }))
        }

        suspend fun resume(scope: CoroutineScope, expected: Room): Job {
            val job = scope.launch { link.watch() }
            assertEquals(expected, snapshots.receive())
            assertEquals("$path/ws", server.takeRequest().path)
            return job
        }
    }

    private fun visit(initial: Room, test: suspend CoroutineScope.(Visit) -> Unit) = runBlocking {
        MockWebServer().use { server ->
            withTimeout(7000L) { test(Visit(server, initial)) }
        }
    }

    @Test fun silentlyLostStartReadsFreshLobbyBeforeSendingOneGuardedRetry() = visit(lobby) { visit ->
        visit.socket(lobby, silent = true)
        visit.socket(lobby)
        visit.server.enqueue(MockResponse().setBody(wire.encodeToString(asking)))
        val job = visit.resume(this, lobby)
        visit.link.move(lobby)
        assertEquals("""{"type":"next","index":-1,"game":2}""", visit.commands.receive())
        assertEquals(lobby, visit.snapshots.receive())
        assertEquals(asking, visit.snapshots.receive())
        assertEquals("/api/rooms/ABC234/ws", visit.server.takeRequest().path)
        val retry = visit.server.takeRequest()
        assertEquals("/api/rooms/ABC234/next", retry.path)
        assertEquals("Bearer host-token", retry.getHeader("Authorization"))
        assertEquals("""{"game":2,"index":-1}""", retry.body.readUtf8())
        assertEquals(3, visit.server.requestCount)
        assertEquals(1, visit.interruptions)
        job.cancelAndJoin()
    }

    @Test fun droppedAcknowledgementOfCommittedAnswerIsRecoveredWithoutPostingAgain() = visit(asking) { visit ->
        val committed = asking.copy(choice = 2, answered = 1)
        visit.socket(asking)
        visit.socket(committed)
        val job = visit.resume(this, asking)
        visit.link.move(asking, 2)
        assertEquals("""{"type":"answer","index":0,"choice":2,"game":2}""", visit.commands.receive())
        assertEquals(committed, visit.snapshots.receive())
        assertEquals(2, visit.server.requestCount)
        job.cancelAndJoin()
    }

    @Test fun pinFallbackSendsOnlyTheSameCoordinatesAfterAFreshSnapshot() {
        val map = asking.copy(map = RoomMap("se", 75))
        val pin = MapPin(.25, .75)
        visit(map) { visit ->
            val committed = map.copy(choice = 0, answered = 1, map = map.map!!.copy(pin = pin))
            visit.socket(map)
            visit.socket(map)
            visit.server.enqueue(MockResponse().setBody(wire.encodeToString(committed)))
            val job = visit.resume(this, map)
            visit.link.move(map, pin = pin)
            assertEquals("""{"type":"pin","index":0,"x":0.25,"y":0.75,"game":2}""", visit.commands.receive())
            assertEquals(map, visit.snapshots.receive())
            assertEquals(committed, visit.snapshots.receive())
            assertEquals("/api/rooms/ABC234/ws", visit.server.takeRequest().path)
            val retry = visit.server.takeRequest()
            assertEquals("/api/rooms/ABC234/pin", retry.path)
            assertEquals("""{"game":2,"index":0,"x":0.25,"y":0.75}""", retry.body.readUtf8())
            job.cancelAndJoin()
        }
    }

    @Test fun upgradeOutageUsesFreshSnapshotAndRetriesOnlySameUncommittedChoice() = visit(asking) { visit ->
        val committed = asking.copy(choice = 1, answered = 1)
        visit.socket(asking)
        visit.server.enqueue(MockResponse().setResponseCode(503))
        visit.server.enqueue(MockResponse().setBody(wire.encodeToString(asking)))
        visit.server.enqueue(MockResponse().setBody(wire.encodeToString(committed)))
        val job = visit.resume(this, asking)
        visit.link.move(asking, 1)
        assertEquals(asking, visit.snapshots.receive())
        assertEquals(committed, visit.snapshots.receive())
        assertEquals("/api/rooms/ABC234/ws", visit.server.takeRequest().path)
        assertEquals("GET", visit.server.takeRequest().method)
        val retry = visit.server.takeRequest()
        assertEquals("/api/rooms/ABC234/answer", retry.path)
        assertEquals("""{"game":2,"index":0,"choice":1}""", retry.body.readUtf8())
        assertEquals(4, visit.server.requestCount)
        job.cancelAndJoin()
    }

    @Test fun reconnectNeverAdvancesAnotherGameWithSameIndex() = visit(lobby) { visit ->
        val rematch = lobby.copy(game = 3)
        visit.socket(lobby)
        visit.socket(rematch)
        val job = visit.resume(this, lobby)
        visit.link.move(lobby)
        assertEquals(rematch, visit.snapshots.receive())
        assertEquals(2, visit.server.requestCount)
        job.cancelAndJoin()
    }

    @Test fun backgroundCancelsPendingRetryAndForegroundReceivesCurrentQuestion() = visit(lobby) { visit ->
        visit.socket(lobby, silent = true)
        val job = visit.resume(this, lobby)
        val move = launch { visit.link.move(lobby) }
        visit.commands.receive()
        job.cancelAndJoin()
        move.join()
        assertEquals(1, visit.server.requestCount)
        visit.socket(asking)
        visit.resume(this, asking).cancelAndJoin()
        assertEquals(2, visit.server.requestCount)
    }

    @Test fun expiredRoomIsTerminalWithoutFallbackOrPolling() = visit(lobby) { visit ->
        visit.server.enqueue(MockResponse().setResponseCode(404))
        val error = runCatching { visit.link.watch() }.exceptionOrNull()
        assertEquals("not_found", (error as ApiError).code)
        assertEquals(1, visit.server.requestCount)
    }

    @Test fun networkHandoffReplacesSilentSocketAndDoesNotAnswerAfterReveal() = visit(asking) { visit ->
        val closed = asking.copy(phase = "reveal", serverNow = 16_000, correctChoice = 2)
        visit.socket(asking, silent = true)
        visit.socket(closed)
        val job = visit.resume(this, asking)
        val pending = launch { visit.link.move(asking, 1) }
        visit.commands.receive()
        visit.link.reconnect()
        assertEquals(closed, visit.snapshots.receive())
        pending.join()
        assertEquals(2, visit.server.requestCount)
        job.cancelAndJoin()
    }
}
