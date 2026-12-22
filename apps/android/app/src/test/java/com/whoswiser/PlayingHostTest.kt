package com.whoswiser

import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.serialization.encodeToString
import okhttp3.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test

class PlayingHostTest : SwedishTextTest() {
    private val room = wire.decodeFromString<Room>("""
        {"code":"ABC234","phase":"question","index":1,"total":10,
         "players":[{"name":"Agnes","score":0},{"name":"Mia","score":1}],"answered":0,
         "question":{"round":0,"index":1,"total":10,"category":"Geografi","topic":"Huvudstad",
         "question":"Var ligger Berlin?","options":["Frankrike","Tyskland","Danmark","Sverige"],
         "startsAt":2000,"serverNow":4100,"timeLimitMs":20000},
         "serverNow":4100,"correctChoice":null,"choice":null,"you":"Mia","yourAnswerCorrect":null}
    """.trimIndent())

    @Test fun roomFeedbackNeedsAnAcknowledgedChoiceAndTheSharedScreenNeverGetsTheTime() {
        val details = RoomDetails("Berlin ligger i Tyskland.")
        val pending = room.copy(details = details, yourElapsedMs = 1420L)
        assertNull(pending.feedback(shared = false))
        assertNull(pending.copy(choice = 0).feedback(shared = false))
        val mine = pending.copy(choice = 0, yourAnswerCorrect = false)
        val snapshot = wire.decodeFromString<Room>(wire.encodeToString(mine))
        assertEquals("Din svarstid · 1,4 s", snapshot.feedback(shared = false)?.time)
        assertEquals(details.explanation, mine.feedback(shared = false)?.note)
        assertNull(mine.feedback(shared = true))
        assertNull(mine.copy(you = null).feedback(shared = false))
        val revealed = mine.copy(phase = "reveal", correctChoice = 1)
        assertEquals(details.explanation, revealed.feedback(shared = true)?.note)
        assertNull(revealed.feedback(shared = true)?.time)
        assertNull(revealed.copy(choice = null).feedback(shared = false)?.time)
        assertNull(revealed.copy(yourElapsedMs = null).feedback(shared = false)?.time)
        assertNull(revealed.copy(phase = "finished").feedback(shared = false))
        assertNull(Screen.Couch(revealed, null).tab)
    }

    @Test fun onlyAParticipatingHostCanAnswerAndRetryTheSamePick() {
        val page = Screen.Couch(room, deadline = 100L)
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

    @Test fun oneStartSurvivesFreshCountsPrivateFeedbackReconnectAndReveal() {
        val q = requireNotNull(room.question).copy(startsAt = 4750L)
        val opening = room.copy(question = q)
        val page = Screen.Couch(opening, opening.deadline(1_000L))
        assertEquals(1650L, page.start)
        assertEquals(1650L, page.introStart)
        assertFalse(page.accepts(1, 1649L))
        assertTrue(page.accepts(1, 1650L))
        assertFalse(page.accepts(1, 21650L))
        assertFalse(page.copy(room = opening.copy(you = null)).accepts(1, 1650L))

        val counts = opening.copy(answered = 1, serverNow = 4550L, question = q.copy(serverNow = 4550L))
        val updated = page.updated(counts, 1410L)
        assertEquals(page.start, updated.start)
        assertEquals(21610L, updated.deadline) // more accurate deadline, unchanged animation
        val locked = updated.copy(pendingChoice = 1)
        val reconnect = locked.updated(counts.copy(serverNow = 5000L), 1950L)
        assertEquals(1, reconnect.pendingChoice)
        assertEquals(page.start, reconnect.start)
        assertFalse(reconnect.accepts(0, 1950L))
        val feedback = reconnect.updated(counts.copy(serverNow = 5100L, choice = 1,
            yourAnswerCorrect = true), 2050L)
        assertEquals(page.start, feedback.start)
        assertNull(feedback.pendingChoice)
        assertFalse(feedback.accepts(1, 2050L))
        val revealed = feedback.room.copy(phase = "reveal", serverNow = 5200L, correctChoice = 1)
        val closed = feedback.updated(revealed, 2150L)
        assertEquals(page.start, closed.start)
        assertNull(closed.deadline)
        assertEquals(0L, closed.introStart)
        assertEquals(0L, Screen.Couch(revealed, null).introStart)
        val next = opening.copy(index = 2, serverNow = 5500L, question = q.copy(index = 2, startsAt = 6150L, serverNow = 5500L))
        assertEquals(3050L, closed.updated(next, 2400L).start)
    }

    @Test fun reconnectingToAnAlreadyRunningQuestionNeverBuysAFreshIntro() {
        val page = Screen.Couch(room, room.deadline(10_000L))
        assertEquals(7900L, page.introStart)
        assertEquals(1f, TopicIntro(10_000L - page.introStart, true).reveal(3))
        assertTrue(page.accepts(0, 10_000L))
    }

    @Test fun stageAndLoadingStatesRespectScreenSpaceAndTheCurrentMove() {
        assertEquals(1, stageColumns(330f, 740f))
        assertEquals(2, stageColumns(712f, 350f))
        assertEquals(2, stageColumns(320f, 475f))
        assertEquals("Startar …", room.copy(phase = "lobby").advanceLabel(true))
        assertEquals("Hämtar …", room.copy(phase = "reveal").advanceLabel(true))
        assertEquals("Nästa fråga", room.copy(phase = "reveal").advanceLabel(false))
        assertEquals("Visa resultat", room.copy(phase = "reveal", index = 9).advanceLabel(false))
    }

    @Test fun aPresenterCanCancelButAnOldDialogCannotCancelTheNextQuestionOrGame() {
        val presenting = room.copy(you = null)
        val page = Screen.Couch(presenting, deadline = 100L)
        assertTrue(page.canCancel(presenting))
        assertTrue(page.copy(room = presenting.copy(phase = "reveal")).canCancel(presenting))
        assertTrue(Screen.Couch(room.copy(choice = 2), 100L).canCancel(room))
        assertFalse(page.canCancel(presenting.copy(phase = "lobby")))
        assertFalse(page.copy(room = presenting.copy(phase = "finished")).canCancel(presenting))
        assertFalse(page.copy(room = presenting.copy(index = 2)).canCancel(presenting))
        assertFalse(page.copy(room = presenting.copy(game = 2)).canCancel(presenting))
        assertFalse(page.copy(room = presenting.copy(code = "DEF567")).canCancel(presenting))
    }

    @Test fun cancellationDiscardsTheOldTimerPendingChoiceAndLateReveal() {
        val page = Screen.Couch(room, deadline = 100L, pendingChoice = 2)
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
            val host = Screen.Couch(active, deadline = null)
            assertTrue(host.canKick(active, "Agnes"))
            assertFalse(host.canKick(active, "Mia"))
            assertFalse(host.canKick(active, "agnes"))
            assertFalse(host.canKick(active.copy(game = 2), "Agnes"))
            assertFalse(host.canKick(active.copy(index = 2), "Agnes"))
            assertFalse(host.canKick(active.copy(code = "DEF567"), "Agnes"))
            assertFalse(host.copy(room = active.copy(players = active.players.drop(1))).canKick(active, "Agnes"))
            val presenter = active.copy(you = null)
            assertTrue(Screen.Couch(presenter, null).canKick(presenter, "Agnes"))
        }
    }

    @Test fun removingAGuestMayDecreaseTheAnswerCountWithoutResettingTheClock() {
        val active = room.copy(answered = 1)
        val page = Screen.Couch(active, deadline = 100L)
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
        val mirror = reveal.namesFor(3, shared = true)
        assertEquals(players.map { it.name }, mirror)
        val widths = mirror.map { it.length * 7 + 16 }
        val pages = namePages(widths, 330, 6, 2)
        assertTrue(pages.size > 1)
        assertTrue(pages.all { it.size <= 2 })
        assertTrue(pages.flatten().all { row -> row.sumOf { widths[it] } + (row.last - row.first) * 6 <= 330 })
        assertEquals(mirror, pages.flatten().flatMap { row -> row.map { mirror[it] } })
        assertEquals(listOf(listOf(0..0), listOf(1..2)), namePages(listOf(300, 30, 34), 70, 6, 1))
        assertTrue(namePages(emptyList(), 70, 6, 2).isEmpty())
    }

    @Test fun sameInitialsAndPersonalLabelsNeverConfuseVoters() {
        val voters = listOf(Player("Mia", 2, 1), Player("Mira", 2, 1), Player("Mia (du)", 2, 1), Player("Milo", 0))
        val reveal = room.copy(phase = "reveal", players = voters, you = "Mia", correctChoice = 1)
        val picks = reveal.votersFor(1)
        assertEquals(listOf("Mia", "Mira", "Mia (du)"), picks.map { it.name })
        assertEquals(listOf(true, false, false), picks.map { it.mine })
        assertEquals(listOf("Mia", "Mira", "Mia (du)"), reveal.namesFor(1, shared = true))
        assertEquals(listOf(AnswerVoter("Milo")), reveal.votersFor(null))
        assertTrue(reveal.copy(phase = "question").votersFor(1).isEmpty())
        assertTrue(reveal.copy(correctChoice = null).votersFor(null).isEmpty())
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
