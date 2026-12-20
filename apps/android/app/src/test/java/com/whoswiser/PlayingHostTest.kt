package com.whoswiser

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

    @Test fun aPresenterCanCancelButAnOldDialogCannotCancelTheNextQuestionOrGame() {
        val presenting = room.copy(you = null)
        val page = Screen.Host(presenting, deadline = 100L)
        assertTrue(page.canCancel(presenting))
        assertTrue(page.copy(room = presenting.copy(phase = "reveal")).canCancel(presenting))
        assertTrue(Screen.Host(room.copy(choice = 2), 100L).canCancel(room))
        assertFalse(page.canCancel(presenting.copy(phase = "lobby")))
        assertFalse(page.copy(room = presenting.copy(phase = "finished")).canCancel(presenting))
        assertFalse(page.copy(room = presenting.copy(index = 2)).canCancel(presenting))
        assertFalse(page.copy(room = presenting.copy(game = 2)).canCancel(presenting))
        assertFalse(page.copy(room = presenting.copy(code = "DEF567")).canCancel(presenting))
    }

    @Test fun cancellationDiscardsTheOldTimerPendingChoiceAndLateReveal() {
        val page = Screen.Host(room, deadline = 100L, pendingChoice = 2)
        val counts = page.updated(room.copy(answered = 1), 90L)
        assertEquals(2, counts.pendingChoice)
        assertEquals(100L, counts.deadline)
        val reset = room.copy(game = 2, phase = "lobby", index = -1, question = null,
            players = room.players.map { it.copy(score = 0) })
        val lobby = counts.updated(reset, 120L)
        assertNull(lobby.pendingChoice)
        assertNull(lobby.deadline)
        assertFalse(lobby.accepts(2, 120L))
        assertFalse(lobby.canCancel(room))
        assertSame(lobby, lobby.updated(room.copy(choice = 2, serverNow = 10_000), 130L))
        assertSame(lobby, lobby.updated(room.copy(phase = "reveal", serverNow = 30_000), 140L))
        val repeatedIndex = counts.updated(room.copy(game = 2), 150L)
        assertNull(repeatedIndex.pendingChoice)
        assertEquals(room.deadline(150L), repeatedIndex.deadline)
    }

    @Test fun onlyAnExistingGuestCanBeRemovedFromTheCurrentHostView() {
        for (phase in listOf("lobby", "question", "reveal", "finished")) {
            val active = room.copy(phase = phase)
            val host = Screen.Host(active, deadline = null)
            assertTrue(host.canKick(active, "Agnes"))
            assertFalse(host.canKick(active, "Mia"))
            assertFalse(host.canKick(active, "agnes"))
            assertFalse(host.canKick(active.copy(game = 2), "Agnes"))
            assertFalse(host.canKick(active.copy(index = 2), "Agnes"))
            assertFalse(host.canKick(active.copy(code = "DEF567"), "Agnes"))
            assertFalse(host.copy(room = active.copy(players = active.players.drop(1))).canKick(active, "Agnes"))
            val presenter = active.copy(you = null)
            assertTrue(Screen.Host(presenter, null).canKick(presenter, "Agnes"))
        }
    }

    @Test fun removingAGuestMayDecreaseTheAnswerCountWithoutResettingTheClock() {
        val active = room.copy(answered = 1)
        val page = Screen.Host(active, deadline = 100L)
        val impossible = active.copy(answered = 0, serverNow = 4150)
        assertSame(page, page.updated(impossible, 70L))
        val smaller = impossible.copy(players = active.players.drop(1))
        val next = page.updated(smaller, 70L)
        assertEquals(0, next.room.answered)
        assertEquals(100L, next.deadline)
        assertFalse(next.canKick(active, "Agnes"))
        assertSame(next, next.updated(active.copy(serverNow = 4150), 71L))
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
        assertEquals("Rätt · B · Tyskland", revealed.playerAnswer(revealed.players[0]))
        assertEquals("Fel · A · Frankrike", revealed.playerAnswer(revealed.players[1]))
        assertEquals("Inget svar", revealed.playerAnswer(revealed.players[2]))
        assertEquals(2, revealed.ownScore)
    }

    @Test fun answerNamesArePrivateUntilTheQuestionClosesEvenIfTheHostHasAnswered() {
        val locked = room.copy(choice = 0, yourAnswerCorrect = false, answered = 3,
            players = listOf(Player("Agnes", 1, 1), Player("Mia", 1, 0), Player("Lo", 0, 0), Player("Vidar", 0)))
        for (index in listOf(0, 1, 2, 3, null)) {
            assertTrue(locked.namesFor(index).isEmpty())
            assertTrue(locked.copy(correctChoice = 1).namesFor(index).isEmpty())
        }
        val reveal = locked.copy(phase = "reveal", correctChoice = 1)
        assertEquals("Mia (du) · Lo", reveal.namesFor(0).joinToString(" · "))
        assertEquals(AnswerMark.Wrong, reveal.mark(0))
        assertEquals(listOf("Agnes"), reveal.namesFor(1))
        assertEquals(AnswerMark.Right, reveal.mark(1))
        assertTrue(reveal.namesFor(2).isEmpty())
        assertEquals(listOf("Vidar"), reveal.namesFor(null))
        assertEquals(listOf("Mia", "Lo"), reveal.copy(you = null, choice = null).namesFor(0))
        assertEquals(listOf("Vidar (du)"), reveal.copy(you = "Vidar", choice = null).namesFor(null))
        assertTrue(reveal.copy(phase = "finished").namesFor(1).isEmpty())
    }

    @Test fun fullHostListAndMirrorPagesKeepEveryNameInOrderWithoutSplittingPlayers() {
        val players = (1..100).map { Player("Långt namn $it", 1, 3) }
        val reveal = room.copy(phase = "reveal", you = players.last().name, players = players, correctChoice = 3)
        val names = reveal.namesFor(3)
        assertEquals(100, names.size)
        assertEquals("Långt namn 100 (du)", names.last())
        val pages = namePages(names) { it.length <= 40 }
        assertTrue(pages.size > 1)
        assertTrue(pages.all { it.length <= 40 })
        assertEquals(names.joinToString(" · "), pages.joinToString(" · "))
        assertEquals(names, namePages(names) { false })
        assertEquals(listOf(names.joinToString(" · ")), namePages(names) { true })
        assertEquals(emptyList<String>(), namePages(emptyList()) { true })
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
