package com.whoswiser

import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import kotlinx.serialization.encodeToString
import okhttp3.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test
import java.util.concurrent.TimeUnit

class SocialTest {
    private val friend = Person("lisa", "Lisa", "friend", 1, "Hej!", 500L)
    private val board = Friends("ABC12345", true, false, listOf(friend))
    private val incoming = ChatMessage(9_200_000_000L, "lisa", "Hej!", 500L)
    private val sent = ChatMessage(incoming.id + 1, "me", "Hej du!", 700L)
    private val token = "test-token"

    @Test fun friendsRequireAnAccountAndTestLoginRequiresLoopback() {
        val guest = User("me", "Vera")
        assertEquals(Screen.Account(AfterLogin.Friends), guest.nextScreen("", AfterLogin.Friends))
        assertEquals(Screen.Friends, guest.copy(provider = "apple").nextScreen("", AfterLogin.Friends))
        assertEquals(Screen.Join, guest.copy(provider = "google").nextScreen("ABC12", AfterLogin.Friends))
        assertTrue(localTestOrigin("http://127.0.0.1:8787"))
        assertTrue(localTestOrigin("http://localhost"))
        for (invalid in listOf("https://whoswiser.com", "http://localhost.invalid", "http://127.0.0.1@invalid",
            "http://127.0.0.1:88787", "http://10.0.2.2")) assertFalse(localTestOrigin(invalid))
    }

    @Test fun validationMatchesPlainTextLimits() {
        assertEquals("ABC12345", friendCode(" aBc1-23 45 "))
        assertNull(friendCode("abcdefg"))
        assertNull(friendCode("abcdef/+"))
        assertNull(friendCode("abcdef123"))
        assertFalse("  ".canSend())
        assertTrue("x".repeat(500).canSend())
        assertFalse("x".repeat(501).canSend())
        assertTrue("1\n2\n3\n4\n5".canSend())
        assertFalse("1\n2\n3\n4\n5\n6".canSend())
    }

    @Test fun badgeIsUnreadMessagesAndIncomingRequestsOnly() {
        val snapshot = board.copy(people = listOf(
            friend.copy(unread = 4), friend.copy(id = "2", relation = "incoming"),
            friend.copy(id = "3", relation = "outgoing"), friend.copy(id = "4", relation = "blocked"),
        ))
        assertEquals(5, snapshot.badge)
        assertNull(snapshot.friend("2"))
        assertEquals(0, snapshot.copy(suspended = true).badge)
        assertNull(snapshot.copy(suspended = true).friend("lisa"))
    }

    @Test fun localAndServerHistoryMergeChronologicallyWithoutRepeats() {
        val history = History(listOf(sent), true).merge(listOf(incoming, sent))
        assertEquals(listOf(incoming, sent), history.messages)
        val earlier = (1L..220L).map { incoming.copy(id = it) }
        val full = history.merge(earlier)
        assertEquals(200, full.messages.size)
        assertEquals(23L, full.messages.first().id)
        assertEquals(sent, full.messages.last())
        assertFalse(full.more)
        val gap = History(listOf(sent.copy(id = sent.id + 100L)), true)
        assertEquals(gap, history.refreshed(gap))
        assertEquals(history, history.refreshed(History(listOf(sent), true)))
    }

    private fun MockWebServer.socialApi() = SocialApi(url("/").toString().trimEnd('/'), token)
    private inline fun <reified T> MockWebServer.ok(value: T) = enqueue(MockResponse().setBody(wire.encodeToString(value)))
    private fun MockWebServer.expect(path: String, method: String = "POST"): String {
        val request = requireNotNull(takeRequest(2, TimeUnit.SECONDS))
        assertEquals("/api/friends$path", request.path)
        assertEquals(method, request.method)
        assertEquals("Bearer $token", request.getHeader("Authorization"))
        return request.body.readUtf8()
    }

    @Test fun consentRequestReadReportingAndDuelUseAuthenticatedStructuredPayloads() = runBlocking {
        MockWebServer().use { server ->
            val api = server.socialApi()
            server.ok(board)
            assertEquals(board, api.agree())
            assertEquals("""{"accept":true}""", server.expect("/agree"))
            server.ok(board)
            api.request("ABCD1234")
            assertEquals("""{"code":"ABCD1234"}""", server.expect("/request"))
            server.ok(board)
            api.action("lisa", "block")
            assertEquals("""{"action":"block"}""", server.expect("/lisa/action"))
            server.ok(History(listOf(incoming), false))
            assertEquals(incoming, api.messages("lisa", sent.id).messages.single())
            server.expect("/lisa/messages?before=${sent.id}", "GET")
            server.ok(Acknowledgement(true))
            assertTrue(api.read("lisa", incoming.id))
            assertEquals("""{"through":${incoming.id}}""", server.expect("/lisa/read"))
            server.ok(Acknowledgement(true))
            assertTrue(api.report("lisa", incoming.id, "spam"))
            assertEquals("""{"reason":"spam","messageId":${incoming.id}}""", server.expect("/lisa/report"))
            server.ok(Acknowledgement(true))
            assertTrue(api.report("lisa", null, "other"))
            assertEquals("""{"reason":"other"}""", server.expect("/lisa/report"))
            val challenge = Outgoing(null)
            server.ok(sent.copy(duelCode = "QWERT"))
            assertEquals("QWERT", api.send("lisa", challenge).duelCode)
            assertEquals("""{"nonce":"${challenge.nonce}"}""", server.expect("/lisa/challenge"))
        }
    }

    @Test fun websocketRefreshesOnConnectAndChangedWithoutUserTextOrTokenInUrl() = runBlocking {
        MockWebServer().use { server ->
            val connected = CompletableDeferred<WebSocket>()
            server.enqueue(MockResponse().withWebSocketUpgrade(object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) { connected.complete(webSocket) }
                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null) }
            }))
            var emissions = 0
            withTimeout(5000L) {
                server.socialApi().changes().take(2).collect {
                    if (++emissions == 1) connected.await().send("""{"type":"changed"}""")
                }
            }
            server.expect("/ws", "GET")
            assertEquals(2, emissions)
        }
    }

    @Test fun sendRetryIsExplicitIdempotentAndClearedOnAccountChange() = runBlocking {
        MockWebServer().use { server ->
            val social = Social("me", server.socialApi(), this) { fail("Unexpected invalidation") }
            suspend fun until(condition: () -> Boolean) = withTimeout(5000L) {
                while (!condition()) delay(10L)
            }
            try {
                server.ok(board.copy(agreed = false))
                social.retry()
                until { social.board != null }
                server.expect("", "GET")
                assertFalse(social.open("lisa"))
                social.request("ABCDEFGH")
                assertFalse(social.acting)
                server.ok(board)
                social.agree()
                until { !social.acting }
                server.expect("/agree")
                server.ok(History(listOf(incoming), false))
                assertTrue(social.open("lisa"))
                val room = requireNotNull(social.chat)
                until { room.history != null }
                server.expect("/lisa/messages", "GET")
                social.report(friend, sent, "spam")
                assertFalse(social.acting)
                server.ok(Acknowledgement(true))
                social.read(room, incoming.id)
                server.expect("/lisa/read")
                assertEquals(0, social.board?.badge)
                server.enqueue(MockResponse().setResponseCode(503).setBody("""{"error":{"code":"unknown"}}"""))
                social.send(room, sent.text)
                social.send(room, "duplicate")
                until { social.pending("lisa")?.failure != null }
                val original = server.expect("/lisa/messages")
                server.ok(sent)
                social.retrySend(room)
                until { room.history?.messages?.last() == sent }
                assertEquals(original, server.expect("/lisa/messages"))
                assertNull(social.pending("lisa"))
                assertEquals(6, server.requestCount)
            } finally {
                social.close()
            }
            assertNull(social.board)
            assertNull(social.chat)
            assertFalse(social.open("lisa"))
        }
    }
}
