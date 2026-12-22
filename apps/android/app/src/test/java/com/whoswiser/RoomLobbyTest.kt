package com.whoswiser

import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.serialization.encodeToString
import okhttp3.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test

class RoomLobbyTest : SwedishTextTest() {
    private val lobby = wire.decodeFromString<Room>("""
        {"code":"ABC234","phase":"lobby","index":-1,"total":13,"players":[{"name":"Vera","score":0}],
        "answered":0,"serverNow":200,"question":null,"correctChoice":null,"you":"Vera",
        "voting":{"categories":["Blandat","Djur","Film","Sport","Geografi"],"counts":[5,10,15,20],
          "maxCount":37,"voters":3,"mine":{"categories":["Film"],"count":13},
          "leaders":[{"category":"Film","votes":2},{"category":"Sport","votes":1}]}}
    """.trimIndent())

    @Test fun decodesLiveResultsAndValidatesCustomCountsAgainstThisBank() {
        assertEquals(1, lobby.game)
        val voting = requireNotNull(lobby.voting)
        assertEquals("Film (2) · Sport (1)", voting.summary)
        assertEquals("Blandat", voting.copy(leaders = emptyList()).summary)
        assertEquals("1 fråga", lobby.copy(total = 1).questionCount)
        assertEquals(RoomVote(listOf("Film"), 13), voting.mine)
        listOf("", "1", "13", "37").forEach { assertTrue(voting.validCount(it)) }
        listOf("-1", "0", "38", "1.5", "99999999999").forEach { assertFalse(voting.validCount(it)) }
    }

    @Test fun mixedExcludesSpecificTopicsAndClearingSendsExplicitNull() {
        val mixed = listOf("Blandat")
        val three = mixed.toggleCategory("Djur").toggleCategory("Film").toggleCategory("Sport")
        assertEquals(listOf("Djur", "Film", "Sport"), three)
        assertEquals(three, three.toggleCategory("Geografi"))
        assertEquals(listOf("Djur", "Sport"), three.toggleCategory("Film"))
        assertEquals(mixed, three.toggleCategory("Blandat"))
        val blank = RoomVote(mixed.toggleCategory("Blandat"), null)
        assertEquals(wire.parseToJsonElement("""{"categories":[],"count":null,"game":2}"""), blank.payload(2))
        assertEquals(wire.parseToJsonElement("""{"categories":["Film"],"count":13,"game":3}"""),
            lobby.voting!!.mine!!.payload(3))
    }

    @Test fun newerGamesResetTheIndexWithoutAcceptingOldSnapshots() {
        val done = lobby.copy(phase = "finished", index = 13, voting = null, serverNow = 500)
        val next = lobby.copy(game = 2, serverNow = 501)
        assertTrue(done.acceptsUpdate(next))
        assertFalse(next.acceptsUpdate(done.copy(serverNow = 900)))
        assertFalse(next.sameTurn(lobby))
        assertFalse(next.acceptsUpdate(next.copy(code = "DEF567")))
        val question = next.copy(phase = "question", index = 0, choice = 1, answered = 1)
        assertFalse(question.acceptsUpdate(next.copy(serverNow = 800)))
        assertFalse(question.acceptsUpdate(question.copy(choice = null)))
        assertFalse(question.copy(phase = "reveal").acceptsUpdate(question))
        assertTrue(question.acceptsUpdate(question.copy(phase = "reveal")))
    }

    @Test fun sharesTheWinAndDecodesFinalAwards() {
        val room = wire.decodeFromString<Room>("""
            {"code":"ABC234","phase":"finished","index":5,"total":5,"serverNow":400,"answered":0,
            "question":null,"correctChoice":null,"players":[
              {"name":"Mira","score":4},{"name":"Vera","score":4},{"name":"Kim","score":3}],
            "awards":[{"kind":"fastest","names":["Mira","Kim"],"value":1234},
                      {"kind":"upset","names":["Vera"],"value":2}]}
        """.trimIndent())
        assertTrue(lobby.awards.isEmpty())
        assertEquals("Delad seger!", room.winnerTitle)
        assertEquals(listOf(1, 1, 3), room.players.map(room::rank))
        assertEquals("Mira & Kim", room.awards.first().winners)
        assertEquals("1,23 s", room.awards.first().detail)
        assertEquals("Ensam rätt 2 gånger", room.awards.last().detail)
    }

    @Test fun castSendsOnlyPublicCodeAndSound() {
        assertEquals("""{"code":"ABC234","sound":true}""", castMessage(lobby.code, true))
        assertEquals("""{"code":"ABC234","sound":false}""", castMessage(lobby.code, false))
    }

    @Test fun resetPushReleasesAnOutstandingAnswerWithoutWaitingForATimeout() = runBlocking {
        val frames = Channel<Room>(Channel.UNLIMITED)
        val question = lobby.copy(phase = "question", index = 0, voting = null)
        MockWebServer().use { server ->
            server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    webSocket.send(wire.encodeToString(question))
                }
                override fun onMessage(webSocket: WebSocket, text: String) {
                    webSocket.send(wire.encodeToString(lobby.copy(game = 2)))
                }
                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                    webSocket.close(1000, null)
                }
            }))
            withTimeout(5_000) {
                val stream = RoomSocket(server.url("/").toString().trimEnd('/'), lobby.code, "guest-token")
                val watch = launch { stream.watch { frames.trySend(it) } }
                assertEquals(1, frames.receive().game)
                val failure = runCatching { stream.answer(0, 3) }.exceptionOrNull()
                assertEquals("wrong_question", (failure as ApiError).code)
                assertEquals(2, frames.receive().game)
                assertEquals(1, server.requestCount)
                watch.cancelAndJoin()
            }
        }
    }

    @Test fun replaySocketIncludesGameAndIgnoresAStaleAcknowledgement() = runBlocking {
        val next = lobby.copy(game = 2)
        val question = next.copy(phase = "question", index = 0, voting = null)
        val frames = Channel<Room>(Channel.UNLIMITED)
        val commands = Channel<String>(Channel.UNLIMITED)
        val connection = CompletableDeferred<WebSocket>()
        MockWebServer().use { server ->
            server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    connection.complete(webSocket)
                    webSocket.send(wire.encodeToString(next))
                }
                override fun onMessage(webSocket: WebSocket, text: String) {
                    commands.trySend(text)
                }
                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                    webSocket.close(1000, null)
                }
            }))
            withTimeout(5_000) {
                val stream = RoomSocket(server.url("/").toString().trimEnd('/'), next.code, "guest-token")
                val watch = launch { stream.watch { frames.trySend(it) } }
                assertEquals(2, frames.receive().game)
                val advance = async { stream.advance(-1, 2) }
                assertEquals("""{"type":"next","index":-1,"game":2}""", commands.receive())
                val socket = connection.await()
                socket.send(wire.encodeToString(question.copy(game = 1)))
                assertEquals(1, frames.receive().game)
                assertFalse(advance.isCompleted)
                socket.send(wire.encodeToString(question))
                assertTrue(advance.await())
                val sent = async { stream.answer(0, 3, 2) }
                assertEquals("""{"type":"answer","index":0,"choice":3,"game":2}""", commands.receive())
                socket.send(wire.encodeToString(question.copy(choice = 3, answered = 1)))
                assertTrue(sent.await())
                watch.cancelAndJoin()
            }
        }
    }
}
