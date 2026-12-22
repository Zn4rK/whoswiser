package com.whoswiser

import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.serialization.encodeToString
import okhttp3.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test

class RoomSocketTest : SwedishTextTest() {
    @Test fun exponentialReconnectIsBounded() {
        assertEquals(listOf(250L, 2000L, 4000L, 8000L, 16000L, 32000L, 32000L), (0..6).map(::retryDelay))
    }

    @Test fun missingAcknowledgementDisconnectsWithoutRepeatingTheMove() = runBlocking {
        val lobby = """{"code":"ABC234","phase":"lobby","index":-1,"total":1,"players":[],"answered":0,"serverNow":4100,"question":null,"correctChoice":null}"""
        val ready = CompletableDeferred<Unit>()
        val commands = Channel<String>(Channel.UNLIMITED)
        MockWebServer().use { server ->
            server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) { webSocket.send(lobby) }
                override fun onMessage(webSocket: WebSocket, text: String) { commands.trySend(text) }
            }))
            val stream = RoomSocket(server.url("/").toString().trimEnd('/'), "ABC234", "guest-token")
            val watch = launch {
                try { stream.watch { ready.complete(Unit) } } catch (_: java.io.IOException) { }
            }
            withTimeout(5_000L) { ready.await() }
            val error = withTimeout(4_000L) { runCatching { stream.advance(-1) }.exceptionOrNull() }
            assertEquals("Missing room acknowledgement", error?.message)
            assertEquals("""{"type":"next","index":-1}""", commands.tryReceive().getOrNull())
            assertTrue(commands.tryReceive().isFailure)
            watch.cancelAndJoin()
        }
    }

    @Test fun oneAuthenticatedConnectionCoversPlayingResultsDeparturesAndRematch() = runBlocking {
        val lobby = """{"code":"ABC234","phase":"lobby","index":-1,"total":1,"players":[{"name":"Agnes","score":0}],"answered":0,"serverNow":4100,"question":null,"correctChoice":null}"""
        val commands = Channel<String>(Channel.UNLIMITED)
        val snapshots = Channel<Room>(Channel.UNLIMITED)
        val connection = CompletableDeferred<WebSocket>()
        val server = MockWebServer()
        server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
            var attempts = 0

            override fun onOpen(webSocket: WebSocket, response: Response) {
                connection.complete(webSocket)
                webSocket.send(lobby)
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                commands.trySend(text)
                if (attempts++ == 0) webSocket.send("""{"error":{"code":"wrong_question","message":"Fel fråga"}}""")
                else webSocket.send(lobby.replace("lobby", "finished").replace("-1", "1"))
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
            }
        }))
        server.start()
        try {
            withTimeout(10_000L) {
                val stream = RoomSocket(server.url("/").toString().trimEnd('/'), "ABC234", "guest-token")
                val job = launch { stream.watch { snapshots.trySend(it) } }
                assertEquals("lobby", snapshots.receive().phase)
                val request = server.takeRequest()
                assertEquals("/api/rooms/ABC234/ws", request.path)
                assertEquals("Bearer guest-token", request.getHeader("Authorization"))
                val error = runCatching { stream.advance(-1) }.exceptionOrNull()
                assertEquals("wrong_question", (error as ApiError).code)
                assertEquals("""{"type":"next","index":-1}""", commands.receive())
                assertTrue(stream.advance(-1))
                val podium = snapshots.receive()
                assertEquals("finished", podium.phase)
                assertEquals(1, podium.players.size)
                assertTrue(job.isActive)
                val socket = connection.await()
                socket.send(wire.encodeToString(podium.copy(players = emptyList(), serverNow = 5000)))
                val empty = snapshots.receive()
                assertTrue(podium.acceptsUpdate(empty))
                assertFalse(empty.canRemove("Agnes"))
                assertTrue(empty.players.isEmpty())
                socket.send(wire.encodeToString(empty.copy(phase = "lobby", index = -1, game = 2, serverNow = 6000)))
                val rematch = snapshots.receive()
                assertTrue(empty.acceptsUpdate(rematch))
                assertEquals(2, rematch.game)
                assertEquals("lobby", rematch.phase)
                assertTrue(job.isActive)
                job.cancelAndJoin()
                assertFalse(stream.advance(1))
                assertEquals(1, server.requestCount)
            }
        } finally {
            server.shutdown()
        }
    }
}
