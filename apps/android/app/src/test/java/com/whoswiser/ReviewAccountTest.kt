package com.whoswiser

import java.net.URL
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.CookieJar
import okhttp3.mockwebserver.MockWebServer
import okio.Buffer
import org.junit.Assert.*
import org.junit.Test

class ReviewAccountTest : SwedishTextTest() {
    private val regular = "https://whoswiser.com"
    private val demo = "https://whoswiser-play-review.eagerpatch.workers.dev"
    private val account = User("test-id", "Demo player", "review")
    private val token = "review.ww." + "_".repeat(43)
    private val login = PendingLogin("state", "verifier", "apple", false, "ABC23", 15L)

    @Test fun loginAlwaysUsesTheDedicatedPlayWorkerWithoutAnExistingIdentity() {
        val secret = newVerifier()
        val request = ReviewAccount.request("  TEST  ", secret)
        assertEquals("$demo/api/review/login", request.url.toString())
        assertEquals("POST", request.method)
        assertNull(request.header("Cookie"))
        assertNull(request.header("Authorization"))
        assertEquals("no-store", request.header("Cache-Control"))
        assertEquals("android", request.header("X-WhosWiser-Client"))
        val buffer = Buffer()
        requireNotNull(request.body).writeTo(buffer)
        val data = wire.parseToJsonElement(buffer.readUtf8()).jsonObject
        assertEquals(setOf("username", "password"), data.keys)
        assertEquals("test", data.getValue("username").jsonPrimitive.content)
        assertEquals(secret, data.getValue("password").jsonPrimitive.content)
        assertFalse(liveClient.followRedirects)
        assertFalse(liveClient.followSslRedirects)
        assertSame(CookieJar.NO_COOKIES, liveClient.cookieJar)
        assertFalse(validOrigin(demo))
        assertTrue(validOrigin(regular))
    }

    @Test fun onlyMatchingReviewProviderAndWellFormedScopedBearerCanOpenADemo() {
        val reply = Session(token, account)
        val accepted = ReviewAccount.validated(reply)
        assertEquals(account, accepted.user)
        assertEquals(token, accepted.token)
        listOf("", token.drop(7), token.dropLast(1), token + "a", token.dropLast(1) + "/", token + "\n").forEach {
            assertThrows(ApiError::class.java) { ReviewAccount.validated(reply.copy(token = it)) }
        }
        for (provider in listOf(null, "google", "apple", "unknown")) {
            assertThrows(ApiError::class.java) {
                ReviewAccount.validated(reply.copy(user = account.copy(provider = provider)))
            }
        }
        assertFalse("review".isLoginProvider())
        assertFalse(Providers(true, true).supports("review"))
        assertThrows(ApiError::class.java) { AuthReply(account, token).session("review") }
        assertThrows(ApiError::class.java) { AuthReply(account.copy(provider = "google"), token).session("google") }
    }

    @Test fun normalCredentialsAndDemoCredentialsNeverShareStorage() {
        assertTrue(Credentials().canStartDemo)
        assertFalse(Credentials("guest-token").canStartDemo)
        assertFalse(Credentials(pending = login).canStartDemo)
        assertFalse(Credentials(guest = SavedGuest("guest-token", "ABC234")).canStartDemo)
        assertFalse(Credentials(token).persistable)
        assertFalse(Credentials(guest = SavedGuest(token, "ABC234")).persistable)
        assertFalse(Credentials(pending = login.copy(provider = "review")).persistable)
        assertTrue(Credentials("auth-token", login, SavedGuest("guest-token", "ABC234")).persistable)
    }

    @Test fun requestsCannotCrossTheReviewBoundaryEvenOnRedirectOrReconnect() {
        for (path in listOf("duels", "profile", "auth/logout", "auth/delete", "pool/next", "reports")) {
            ReviewAccount.checkRoute(URL("$demo/api/$path"), token)
            assertThrows(ApiError::class.java) { ReviewAccount.checkRoute(URL("$regular/api/$path"), token) }
            assertThrows(ApiError::class.java) { ReviewAccount.checkRoute(URL("$demo/api/$path"), "regular-token") }
        }
        for (other in listOf(demo.replace("https:", "http:"), "$demo:8443", "$demo.example.org", "$demo@other.example")) {
            assertThrows(ApiError::class.java) { ReviewAccount.checkRoute(URL("$other/api/profile"), token) }
        }
        SocialApi(demo, token)
        RoomSocket(demo, "ABC234", token)
        assertThrows(ApiError::class.java) { SocialApi(regular, token) }
        assertThrows(ApiError::class.java) { RoomSocket(regular, "ABC234", token) }
        assertThrows(ApiError::class.java) { SocialApi(demo, "real-token") }
        assertThrows(ApiError::class.java) { RoomSocket(demo, "ABC234", "real-token") }
        MockWebServer().use { server ->
            assertThrows(ApiError::class.java) {
                runBlocking { exchange(server.url("/api/me").toUrl(), token, null) { fail("Unexpected request") } }
            }
            assertEquals(0, server.requestCount)
        }
    }

    @Test fun reviewersCanOpenFriendsAndDuelsWithoutOAuth() {
        assertTrue(account.provider.isPlayerAccount())
        assertEquals(Screen.Friends, account.nextScreen("", AfterLogin.Friends))
        assertEquals(Screen.Join, account.nextScreen("", AfterLogin.JoinDuel))
        assertEquals(Screen.Home, account.nextScreen("", AfterLogin.CreateDuel))
        assertNull(inviteCodeFrom("https", URL(demo).host, listOf("join", "ABC23")))
        assertEquals("$demo/play/ABC234", guestLink(demo, "ABC234"))
    }
}
