package com.whoswiser

import kotlinx.serialization.encodeToString
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.*
import org.junit.Test

class AccountTest : SwedishTextTest() {
    private val origin = "https://whoswiser.com"
    private val state = "r".repeat(43)
    private val code = "_".repeat(43)
    private val login = PendingLogin(state, newVerifier(), "apple", false, "ABC23", 15L)
    private val link = "whoswiser://auth?state=$state&code=$code"

    @Test fun onlyConfiguredProvidersCanStart() {
        val apple = wire.decodeFromString<Providers>("""{"google":false,"apple":true}""")
        assertTrue(apple.supports("apple"))
        assertFalse(apple.supports("email"))
        assertFalse(apple.supports("google"))
        assertFalse(Providers(false, false).available)
    }

    @Test fun profileNameTrimsOuterSpacesAndChecksSingleLineUtf16Length() {
        val change = ProfileName("   Ösa  Å   ")
        assertEquals(wire.parseToJsonElement("""{"name":"Ösa  Å"}"""), change.request("Alex"))
        assertNull(change.request("Ösa  Å"))
        val fullName = "🦉".repeat(8)
        assertEquals(fullName, ProfileName(" $fullName ").request("Alex")?.get("name")?.jsonPrimitive?.content)
        listOf("", " \u00a0", "A\nB", "A\tB", "A\u0000B", "A\u0085B", "A\u2028B", "A\u2029B",
            "A\u202eB", "A\u2066B", "A\uD800", "a".repeat(17), fullName + "a").forEach {
            assertNull(it, ProfileName(it).request("Alex"))
        }
    }

    @Test fun onlyTheSamePlayersNameChangesOnTheTicket() {
        val scopes = Scopes(Tally(5, 2), Tally(7, 5))
        val profile = Profile("Alex", 12, 7, listOf(Category("Djur", 12, 7, 2, .5f, 950.0, null)), scopes, "Djur", null)
        for (provider in listOf(null, "apple", "google")) {
            val saved = User("id", "Åsa", provider)
            assertEquals(profile.copy(name = "Åsa"), profile.renamed(saved, "id", provider))
            for (unexpected in listOf(saved.copy(id = "other"), saved.copy(provider = "review"), saved.copy(name = ""))) {
                assertThrows(SerializationException::class.java) { profile.renamed(unexpected, "id", provider) }
            }
        }
    }

    @Test fun profileNameErrorsExplainHowToRetry() {
        assertEquals(R.string.invalid_name, nameError("bad_request"))
        assertEquals(R.string.name_content, nameError("social_content"))
        assertEquals(R.string.social_limit, nameError("social_limit"))
        assertEquals(R.string.connection_failed, nameError(null))
    }

    @Test fun proofMatchesRfc7636AndStartNeverSendsVerifier() {
        val verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
        val request = startRequest("google", verifier, false)
        assertEquals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", request.getValue("challenge").jsonPrimitive.content)
        assertEquals("signIn", request.getValue("intent").jsonPrimitive.content)
        assertFalse(request.toString().contains(verifier))
        assertEquals("link", startRequest("apple", verifier, true).getValue("intent").jsonPrimitive.content)
        assertTrue(newVerifier().matches(Regex("[A-Za-z0-9_-]{43}")))
    }

    @Test fun browserMayOnlyOpenTheConfiguredWorkersAuthorizationRoute() {
        val path = "/api/auth/authorize?state=$state"
        assertTrue(BrowserStart(origin + path, state).validFor(origin))
        listOf(
            "http://whoswiser.com$path", "https://other.example$path",
            "$origin@evil.example$path", "$origin:8080$path", "$origin$path#ignored",
            "$origin/api/auth/../rooms", "$origin/api/auth/%2e%2e/rooms", "$origin/join/ABC23"
        ).forEach { assertFalse(it, BrowserStart(it, state).validFor(origin)) }
    }

    @Test fun callbackMustBeExactFreshSingleUseAndMatchCurrentState() {
        val result = requireNotNull(parseBrowserResult(link))
        assertEquals(code, result.code)
        assertTrue(login.matches(result, 15))
        assertFalse(login.matches(result, 14))
        assertFalse(login.matches(result, 600015))
        assertFalse(login.matches(result.copy(state = "a".repeat(43)), 100))
        assertFalse(login.copy(code = code).matches(result, 100))
        assertEquals("cancelled", parseBrowserResult("whoswiser://auth?error=cancelled&state=$state")?.error)
        assertEquals("failed", parseBrowserResult("whoswiser://auth?error=failed&state=$state")?.error)
        listOf(
            "$link&code=$code", "$link&state=$state", "$link#error", "$link&error=cancelled",
            link.replace("auth?", "auth/?"), link.replace("auth?", "auth:443?"),
            link.replace("auth?", "user@auth?"), link.replace("auth?", "join?"),
            link.replace("whoswiser:", "https:"), "whoswiser://auth?code=$code",
            "whoswiser://auth?state=$state&error=unknown", "whoswiser://auth?state=$state&code=small",
        ).forEach { assertNull(it, parseBrowserResult(it)) }
    }

    @Test fun nameStepSurvivesProcessDeathWithTheSameProofAndDuelInvite() {
        val pending = login.copy(code = code, needsName = true, destination = AfterLogin.JoinDuel)
        val saved = wire.encodeToString(Credentials(pending = pending))
        val restored = requireNotNull(wire.decodeFromString<Credentials>(saved).pending)
        assertEquals(pending, restored)
        val request = restored.finishRequest("  Maja  ")
        assertEquals("Maja", request.getValue("name").jsonPrimitive.content)
        assertEquals(pending.finishRequest(null).toMap(), request.toMap() - "name")
        assertEquals("ABC23", restored.invite)
    }

    @Test fun onlySessionsWithTheExpectedProviderCanBeInstalled() {
        val reply = wire.decodeFromString<AuthReply>("""{"user":{"id":"id","provider":"apple","name":"Maj"},"token":"session"}""")
        assertEquals("Maj", reply.session("apple").user.name)
        assertThrows(ApiError::class.java) { reply.session("google") }
        val ask = wire.decodeFromString<AuthReply>("""{"nameRequired":true}""")
        assertTrue(ask.nameRequired)
        assertThrows(ApiError::class.java) { ask.session("apple") }
    }

    @Test fun guestAndReturningAccountUseDifferentDuelEntrances() {
        val guest = wire.decodeFromString<User>("""{"id":"id","name":"Maj"}""")
        val account = guest.copy(provider = "google")
        assertEquals(Screen.Home, guest.nextScreen("", AfterLogin.Home))
        assertEquals(Screen.Account(AfterLogin.JoinDuel), guest.nextScreen("ABC23", AfterLogin.Home))
        assertEquals(Screen.Account(AfterLogin.CreateDuel), guest.nextScreen("", AfterLogin.CreateDuel))
        assertEquals(Screen.Join, account.nextScreen("ABC23", AfterLogin.Home))
        assertEquals(Screen.Join, account.nextScreen("", AfterLogin.JoinDuel))
        val unknown = guest.copy(provider = "unverified")
        assertEquals(Screen.Account(AfterLogin.JoinDuel), unknown.nextScreen("ABC23", AfterLogin.Home))
    }

    @Test fun bothKindsOfDuelLinkRequireAnAccountAndSurviveTheSignInRoundTrip() {
        val guest = User("id", "Maj")
        val links = listOf(
            inviteCodeFrom("https", "whoswiser.com", listOf("join", "abc23")),
            inviteCodeFrom("whoswiser", "join", listOf("ABC23")),
        )
        for (invite in links) {
            val gate = Screen.Account(AfterLogin.JoinDuel)
            assertEquals(gate, guest.nextScreen(requireNotNull(invite), AfterLogin.Home))
            for (provider in listOf("apple", "google")) {
                val request = login.copy(invite = invite, provider = provider, destination = gate.destination)
                val restored = wire.decodeFromString<PendingLogin>(wire.encodeToString(request))
                assertEquals("ABC23", restored.invite)
                assertEquals(Screen.Join, guest.copy(provider = provider).nextScreen(restored.invite, restored.destination))
                assertEquals(gate, guest.nextScreen(restored.invite, restored.destination))
            }
        }
    }

    @Test fun roomLinksAndSixCharacterCodesAreNeverTruncatedToADuel() {
        for (text in listOf(" abc23 ", "whoswiser://join/abc23", "$origin/join/ABC23")) {
            assertEquals("ABC23", duelCodeInput(text, origin))
        }
        for (text in listOf("ABC234", guestLink(origin, "ABC234"), "whoswiser://play/ABC234",
            "https://other.example/join/ABC23", "$origin/join/ABC234", "ABC10")) {
            assertFalse(invitationCode.matches(duelCodeInput(text, origin)))
        }
    }

    @Test fun switchingToExistingAccountPreservesGuestAndLinkingReplacesIt() {
        val record = Credentials(token = "guest", pending = login)
        val switched = record.replace("account", saveGuest = true, room = "ABC234")
        assertEquals(Credentials("account", guest = SavedGuest("guest", "ABC234")), switched)
        assertEquals(Credentials("guest"), switched.replace(null, saveGuest = false, room = "OTHER"))
        val linked = record.replace("linked", saveGuest = false, room = "ABC234")
        assertEquals(Credentials("linked"), linked)
        assertEquals(Credentials(), linked.replace(null, saveGuest = false, room = null))
    }

    @Test fun invitationHasFourFullUnpaintedModulesOnAllSides() {
        val matrix = invitationMatrix(guestLink(origin, "ABC234"))
        assertEquals(matrix.width, matrix.height)
        assertTrue(matrix.get(4, 4))
        for (i in 0 until matrix.width) for (j in 0 until 4) {
            assertFalse(matrix.get(i, j))
            assertFalse(matrix.get(i, matrix.height - 1 - j))
            assertFalse(matrix.get(j, i))
            assertFalse(matrix.get(matrix.width - 1 - j, i))
        }
    }
}
