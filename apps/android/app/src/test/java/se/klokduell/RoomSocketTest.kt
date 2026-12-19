package se.klokduell

import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import okhttp3.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test

class RoomSocketTest {
    @Test fun exponentialReconnectIsBounded() {
        assertEquals(listOf(2000L, 4000L, 8000L, 16000L, 32000L, 32000L), (0..5).map(::retryDelay))
    }

    @Test fun pushAndAdvanceUseOneAuthenticatedConnection() = runBlocking {
        val lobby = """{"code":"ABC234","phase":"lobby","index":-1,"total":1,"players":[{"name":"Agnes","score":0}],"answered":0,"serverNow":4100,"question":null,"correctChoice":null}"""
        val commands = Channel<String>(Channel.UNLIMITED)
        val snapshots = Channel<Room>(Channel.UNLIMITED)
        val server = MockWebServer()
        server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
            var attempts = 0

            override fun onOpen(webSocket: WebSocket, response: Response) {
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
                assertEquals("finished", snapshots.receive().phase)
                job.join()
                assertFalse(stream.advance(1))
                assertEquals(1, server.requestCount)
            }
        } finally {
            server.shutdown()
        }
    }
}
