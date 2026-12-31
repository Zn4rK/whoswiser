package com.whoswiser

import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.*
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test

class GuestRoomTest : SwedishTextTest() {
    private val code = "ABC234"
    private val public = "https://whoswiser.com"
    private val lobby = Room(code, "lobby", -1, 1, listOf(Player("Kim", 0), Player("Sam", 0)),
        0, null, null, 1000, you = "Kim")
    private val question = lobby.copy(phase = "question", index = 0, question =
        Question(0, 0, 1, "Djur", "Ugglor", "Vilken?", listOf("A", "B", "C", "D"), 1000, 15000, 1000))
    private val answered = question.copy(choice = 2, yourAnswerCorrect = true, yourElapsedMs = 410, answered = 1, serverNow = 1410)

    @Test fun onlyExactRoomLinksAndCodesCanPrefillTheForm() {
        for (text in listOf("abc234", " AbC234 ", "$public/play/abc234", "whoswiser://play/aBc234")) {
            assertEquals(code, pastedRoomCode(text, public))
        }
        val demo = ReviewAccount.ORIGIN
        assertEquals(code, pastedRoomCode("$demo/play/$code", demo))
        assertNull(pastedRoomCode("$demo/play/$code", public))
        assertNull(pastedRoomCode("$public/play/$code", demo))
        assertEquals(code, roomDeepLink("whoswiser://play/abc234"))
        assertNull(roomDeepLink("$public/play/$code"))
        assertNull(inviteCodeFrom("whoswiser", "play", listOf(code)))
        assertEquals("ABC23", inviteCodeFrom("whoswiser", "join", listOf("abc23")))
        for (text in listOf("ABC23", "ABC2345", "AI2345", "AB0123", "ABO234", "Aß234", "ABC2/4",
            "$public/join/ABC23", "$public/play/$code#token", "$public.evil/play/$code",
            "http://whoswiser.com/play/$code", "https://attacker@whoswiser.com/play/$code",
            "whoswiser://play/$code?role=host", "whoswiser://play/$code/extra", "whoswiser://play:443/$code",
            "whoswiser://play/ABC%3234", "whoswiser://x@play/$code", "whoswiser://join/ABC23")) {
            assertNull(text, pastedRoomCode(text, public))
            assertNull(text, roomDeepLink(text))
        }
    }

    @Test fun aLostJoinSurvivesProcessDeathAndKicksCannotMintAFreshTicket() = runBlocking {
        var saved = ""
        val book = GuestSeats { saved = wire.encodeToString(it) }
        val first = book.acquire(code)
        assertNull(book.recent)
        val restored = GuestSeats(wire.decodeFromString<List<GuestSeat>>(saved)) { saved = wire.encodeToString(it) }
        assertTrue(first.matches(restored.acquire(code)))
        assertFalse(first.matches(GuestSeats().acquire(code)))
        assertFalse(first.matches(restored.acquire("DEF567")))
        restored.confirm(first, "Kim")
        assertEquals("Kim", restored.recent?.name)
        restored.retire(first, ApiError("seat_removed"))
        assertNull(restored.recent)
        val afterKick = GuestSeats(wire.decodeFromString<List<GuestSeat>>(saved))
        assertTrue(first.matches(afterKick.acquire(code)))
        afterKick.retire(first, ApiError("seat_lost"))
        assertTrue(first.matches(afterKick.acquire(code)))
        restored.retire(first, ApiError("seat_left"))
        val replacement = restored.acquire(code)
        assertFalse(first.matches(replacement))
        restored.confirm(first, "Kim")
        assertNull(restored.recent)
        restored.confirm(replacement, "Sam")
        restored.retire(first, ApiError("not_found"))
        assertEquals("Sam", restored.recent?.name)
        restored.retire(replacement, ApiError("not_found"))
        assertNull(restored[code])
    }

    @Test fun guestHttpUsesOnePrivateTicketForJoinReadVoteAnswerAndLeave() = runBlocking {
        MockWebServer().use { server ->
            val seat = GuestSeat.issue(code)
            val origin = server.url("/").toString().trimEnd('/')
            val vote = RoomVote(listOf("Djur"), 1).payload(1)
            val answer = buildJsonObject { put("game", 1); put("index", 0); put("choice", 2) }
            val leave = buildJsonObject { put("game", 1) }
            val pin = buildJsonObject { put("game", 1); put("index", 1); putPin(MapPin(.5, .25)) }
            for (room in listOf(lobby, lobby, lobby, answered, answered, lobby.copy(you = null))) {
                server.enqueue(MockResponse().setBody(wire.encodeToString(room)))
            }
            assertEquals(lobby, seat.join(origin, "Kim"))
            assertEquals(lobby, seat.request(origin))
            assertEquals(lobby, seat.request(origin, "vote", vote))
            assertEquals(answered, seat.request(origin, "answer", answer))
            assertEquals(answered, seat.request(origin, "pin", pin))
            assertNull(seat.request(origin, "leave", leave).you)
            val paths = listOf("/join", "", "/vote", "/answer", "/pin", "/leave")
            val bodies = listOf("""{"name":"Kim","mapSupport":true}""", "", vote.toString(), answer.toString(), pin.toString(), leave.toString())
            var ticket: String? = null
            paths.forEachIndexed { index, suffix ->
                val request = server.takeRequest()
                assertEquals("/api/rooms/$code$suffix", request.path)
                assertEquals(if (index == 1) "GET" else "POST", request.method)
                assertNull(request.getHeader("Authorization"))
                assertEquals(QuestionLanguage.current, request.getHeader("X-Question-Language"))
                val header = requireNotNull(request.getHeader("X-Room-Ticket"))
                if (ticket == null) ticket = header
                assertEquals(ticket, header)
                assertTrue(header.matches(Regex("[0-9a-f]{64}")))
                assertFalse(seat.toString().contains(header))
                assertEquals(bodies[index], request.body.readUtf8())
            }
            for (action in listOf("participation", "kick", "rematch", "next", "cancel", "maps")) {
                val denied = runCatching { seat.request(origin, action, leave) }.exceptionOrNull()
                assertTrue(denied is IllegalArgumentException)
            }
            assertEquals(paths.size, server.requestCount)
        }
    }

    @Test fun roomErrorsStayLocalAndAPublicSnapshotCannotBecomeAGuestView() = runBlocking {
        MockWebServer().use { server ->
            val origin = server.url("/").toString().trimEnd('/')
            val seat = GuestSeat.issue(code)
            for ((code, resource) in mapOf("bad_request" to R.string.name_taken, "duel_full" to R.string.room_full,
                "not_your_turn" to R.string.room_started, "not_found" to R.string.room_missing, "unauthorized" to R.string.room_lost)) {
                server.enqueue(MockResponse().setResponseCode(if (code == "unauthorized") 401 else 400)
                    .setBody("""{"error":{"code":"$code"}}"""))
                val error = runCatching { seat.join(origin, "Kim") }.exceptionOrNull() as ApiError
                assertNotEquals("unauthorized", error.code)
                assertEquals(resource, roomIssue(error.code))
            }
            server.enqueue(MockResponse().setBody(wire.encodeToString(lobby.copy(you = null))))
            val error = runCatching { seat.request(origin) }.exceptionOrNull() as ApiError
            assertEquals("seat_lost", error.code)
            assertTrue(error.endsRoom())
        }
    }

    @Test fun guestSocketUsesOnlyTheFirstFrameForIdentificationAndStaysGuestThroughRematch() = runBlocking {
        MockWebServer().use { server ->
            val frames = Channel<String>(Channel.UNLIMITED)
            val snapshots = Channel<Room>(Channel.UNLIMITED)
            val seat = GuestSeat.issue(code)
            val origin = server.url("/").toString().trimEnd('/')
            val rematch = lobby.copy(game = 2, serverNow = 3000)
            server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
                var identified = false
                override fun onMessage(webSocket: WebSocket, text: String) {
                    frames.trySend(text)
                    if (!identified) {
                        identified = true
                        webSocket.send(wire.encodeToString(question))
                    } else {
                        webSocket.send(wire.encodeToString(answered))
                        webSocket.send(wire.encodeToString(answered.copy(phase = "reveal", correctChoice = 2)))
                        webSocket.send(wire.encodeToString(lobby.copy(phase = "finished", index = 1, serverNow = 2000)))
                        webSocket.send(wire.encodeToString(rematch))
                    }
                }
                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null) }
            }))
            var page = Screen.Couch(question, question.deadline(1000L), hosting = false)
            val link = RoomConnection(open = { seat.socket(origin) },
                read = { error("Unexpected fallback") }, post = { _, _ -> error("Unexpected fallback") },
                current = { page }, accept = { page = page.updated(it, 1000L); snapshots.trySend(page.room) },
                interrupted = { error("Unexpected disconnect") }, now = { 1000L })
            withTimeout(5000L) {
                val job = launch { link.watch() }
                assertEquals(question, snapshots.receive())
                val request = server.takeRequest()
                assertEquals("/api/rooms/$code/ws?role=guest", request.path)
                assertNull(request.getHeader("Authorization"))
                assertNull(request.getHeader("X-Room-Ticket"))
                val auth = wire.parseToJsonElement(frames.receive()).jsonObject
                assertEquals(setOf("type","ticket","mapSupport"), auth.keys)
                assertEquals("true", auth.getValue("mapSupport").jsonPrimitive.content)
                assertEquals("guest", auth.getValue("type").jsonPrimitive.content)
                assertTrue(auth.getValue("ticket").jsonPrimitive.content.matches(Regex("[0-9a-f]{64}")))
                assertFalse(page.canCancel(question))
                assertFalse(page.canKick(question, "Sam"))
                link.move(question, 2)
                assertEquals("""{"type":"answer","index":0,"choice":2,"game":1}""", frames.receive())
                assertEquals(answered, snapshots.receive())
                assertEquals("reveal", snapshots.receive().phase)
                assertEquals("finished", snapshots.receive().phase)
                assertEquals(rematch, snapshots.receive())
                assertFalse(page.hosting)
                link.move(rematch)
                assertTrue(frames.tryReceive().isFailure)
                assertEquals(1, server.requestCount)
                job.cancelAndJoin()
            }
        }
    }

    @Test fun guestSocketClosesWithALocalReasonInsteadOfReconnecting() = runBlocking {
        MockWebServer().use { server ->
            val origin = server.url("/").toString().trimEnd('/')
            for ((status, reason) in mapOf(4002 to "seat_left", 4003 to "seat_removed", 4004 to "not_found", 0 to "seat_lost")) {
                server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
                    override fun onMessage(webSocket: WebSocket, text: String) {
                        if (status == 0) webSocket.send("""{"error":{"code":"unauthorized"}}""")
                        else webSocket.close(status, null)
                    }
                    override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null) }
                }))
                val link = RoomConnection(open = { GuestSeat.issue(code).socket(origin) },
                    read = { error("Unexpected fallback") }, post = { _, _ -> error("Unexpected fallback") },
                    current = { Screen.Couch(lobby, null, hosting = false) }, accept = { fail() },
                    interrupted = { error("Unexpected reconnect") }, now = { 1000L })
                val error = withTimeout(5000L) { runCatching { link.watch() }.exceptionOrNull() as ApiError }
                assertEquals(reason, error.code)
            }
            assertEquals(4, server.requestCount)
        }
    }

    @Test fun aDroppedGuestAnswerUsesTheSameTicketAndGameForHttpRecovery() = runBlocking {
        MockWebServer().use { server ->
            val seat = GuestSeat.issue(code)
            val origin = server.url("/").toString().trimEnd('/')
            val active = question.copy(game = 3)
            val accepted = answered.copy(game = 3)
            val frames = Channel<String>(Channel.UNLIMITED)
            val snapshots = Channel<Room>(Channel.UNLIMITED)
            server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
                override fun onMessage(webSocket: WebSocket, text: String) {
                    frames.trySend(text)
                    if (text.contains("\"guest\"")) webSocket.send(wire.encodeToString(active))
                    else webSocket.close(1000, null)
                }
            }))
            server.enqueue(MockResponse().setResponseCode(503))
            server.enqueue(MockResponse().setBody(wire.encodeToString(active)))
            server.enqueue(MockResponse().setBody(wire.encodeToString(accepted)))
            var page = Screen.Couch(active, active.deadline(1000L), hosting = false)
            val link = RoomConnection(open = { seat.socket(origin) },
                read = { seat.request(origin) }, post = { action, body -> seat.request(origin, action, body) },
                current = { page }, accept = { page = page.updated(it, 1000L); snapshots.trySend(page.room) },
                interrupted = {}, now = { 1000L })
            withTimeout(7000L) {
                val job = launch { link.watch() }
                assertEquals(active, snapshots.receive())
                val ticket = wire.parseToJsonElement(frames.receive()).jsonObject.getValue("ticket").jsonPrimitive.content
                link.move(active, 2)
                assertEquals("""{"type":"answer","index":0,"choice":2,"game":3}""", frames.receive())
                assertEquals(active, snapshots.receive())
                assertEquals(accepted, snapshots.receive())
                job.cancelAndJoin()
                repeat(2) {
                    val upgrade = server.takeRequest()
                    assertEquals("/api/rooms/$code/ws?role=guest", upgrade.path)
                    assertNull(upgrade.getHeader("Authorization"))
                    assertNull(upgrade.getHeader("X-Room-Ticket"))
                }
                val get = server.takeRequest()
                val retry = server.takeRequest()
                assertEquals("GET", get.method)
                assertEquals("/api/rooms/$code/answer", retry.path)
                assertEquals("""{"game":3,"index":0,"choice":2}""", retry.body.readUtf8())
                listOf(get, retry).forEach {
                    assertEquals(ticket, it.getHeader("X-Room-Ticket"))
                    assertNull(it.getHeader("Authorization"))
                }
            }
        }
    }
}
