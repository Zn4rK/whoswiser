package se.klokduell

import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.serialization.encodeToString
import okhttp3.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test

class PlayingHostTest {
    private val room = wire.decodeFromString<Room>("""
        {"code":"ABC234","phase":"question","index":1,"total":10,
         "players":[{"name":"Agnes","score":0},{"name":"Mia","score":1}],"answered":0,
         "question":{"round":0,"index":1,"total":10,"category":"Geografi","topic":"Huvudstad",
         "question":"Var ligger Berlin?","options":["Frankrike","Tyskland","Danmark","Sverige"],
         "startsAt":2000,"serverNow":4100,"timeLimitMs":20000},
         "serverNow":4100,"correctChoice":null,"choice":null,"you":"Mia","yourAnswerCorrect":null}
    """.trimIndent())

    @Test fun onlyAParticipatingHostCanAnswerAndRetryTheSamePick() {
        val page = Screen.Host(room, deadline = 100L)
        assertTrue(page.accepts(1, 50L))
        assertFalse(page.accepts(1, 100L))
        assertFalse(page.accepts(4, 50L))
        assertFalse(page.copy(room = room.copy(you = null)).accepts(1, 50L))
        val retry = page.copy(pendingChoice = 1)
        assertTrue(retry.accepts(1, 50L))
        assertFalse(retry.accepts(2, 50L))
        assertFalse(room.copy(choice = 1).canAnswer)
        assertFalse(room.copy(phase = "reveal").canAnswer)
    }

    @Test fun feedbackIsPrivateUntilRevealAndSummaryIncludesTimeouts() {
        val locked = room.copy(choice = 1, yourAnswerCorrect = true,
            details = RoomDetails("Berlin ligger i Tyskland.", Source("Berlin", "https://sv.wikipedia.org/wiki/Berlin"), "easy"))
        assertEquals(AnswerMark.Right, locked.mark(1))
        assertEquals(AnswerMark.None, locked.mark(1, shared = true))
        assertEquals("Lätt", locked.details?.level)
        assertNull(locked.tally)
        assertNull(locked.playerAnswer(locked.players.first()))
        val revealed = locked.copy(phase = "reveal", correctChoice = 1,
            players = listOf(Player("Mia", 2, 1), Player("Agnes", 0, 0), Player("Eva", 0)))
        assertEquals("1 av 3 svarade rätt", revealed.tally)
        assertEquals("✓  B · Tyskland", revealed.playerAnswer(revealed.players[0]))
        assertEquals("×  A · Frankrike", revealed.playerAnswer(revealed.players[1]))
        assertEquals("–  Inget svar", revealed.playerAnswer(revealed.players[2]))
        assertEquals(2, revealed.ownScore)
    }

    @Test fun aGuestCountCannotUnlockAnOutstandingHostAnswer() = runBlocking {
        val snapshots = Channel<Room>(Channel.UNLIMITED)
        val command = CompletableDeferred<String>()
        val connection = CompletableDeferred<WebSocket>()
        MockWebServer().use { server ->
            server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    connection.complete(webSocket)
                    webSocket.send(wire.encodeToString(room))
                }
                override fun onMessage(webSocket: WebSocket, text: String) {
                    command.complete(text)
                    webSocket.send(wire.encodeToString(room.copy(answered = 1)))
                }
                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                    webSocket.close(1000, null)
                }
            }))
            withTimeout(5_000) {
                val stream = RoomSocket(server.url("/").toString().trimEnd('/'), room.code, "guest-token")
                val watch = launch { stream.watch { snapshots.trySend(it) } }
                assertTrue(snapshots.receive().canAnswer)
                val sent = async { stream.answer(1, 2) }
                assertEquals("""{"type":"answer","index":1,"choice":2}""", command.await())
                assertEquals(1, snapshots.receive().answered)
                assertFalse(sent.isCompleted)
                connection.await().send(wire.encodeToString(room.copy(choice = 2, yourAnswerCorrect = false)))
                assertTrue(sent.await())
                assertEquals(AnswerMark.Wrong, snapshots.receive().mark(2))
                assertEquals(1, server.requestCount)
                watch.cancelAndJoin()
            }
        }
    }
}
