package com.whoswiser

import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class ContractTest {
    private val prompt = Question(0, 0, 10, "Film", "Hjältar", "Vem?",
        listOf("A", "B", "C", "D"), 1650, 20000, 1000)
    private val answer = Answer("subject-1", true, false, 1, 1420, "  En förklaring. ", null, null, false)

    @Test fun responseTimeUsesTheVerdictAndNeverTheTimeoutPenalty() {
        assertEquals("Din svarstid · 1,4 s", answer.feedback().time)
        assertEquals("En förklaring.", answer.feedback().note)
        val late = answer.copy(timedOut = true, elapsedMs = 20000)
        assertNull(late.feedback().time)
        assertEquals("En förklaring.", late.feedback().note)
        assertNull(answer.copy(explanation = "  ").feedback().note)
    }

    @Test fun reportsRequireAVerdictOneKnownReasonAndAtMost280Characters() {
        val unanswered = Screen.Play("pool/sets/test", prompt, 123, null)
        assertNull(unanswered.reportPayload("typo", ""))
        val play = unanswered.copy(answer = answer)
        assertEquals(listOf("wrong_answer", "multiple_correct", "outdated", "unclear", "typo"),
            questionReasons.keys.toList())
        assertNull(play.reportPayload("other", ""))
        assertEquals(wire.parseToJsonElement("""{"questionId":"subject-1","reason":"typo"}"""),
            play.reportPayload("typo", "  "))
        assertEquals("Rätta ordet", play.reportPayload("typo", "  Rätta ordet ")?.get("note")?.jsonPrimitive?.content)
        assertNotNull(play.reportPayload("typo", "a".repeat(280)))
        assertNull(play.reportPayload("typo", "a".repeat(281)))
        assertNotNull(play.copy(reportIssue = "Försök igen").reportPayload("typo", "Ord"))
        for (result in listOf(Report(true), Report(false))) {
            assertNull(play.copy(report = result).reportPayload("typo", "Ord"))
        }
    }

    @Test fun tabsBelongOnlyToRootDestinationsIncludingTheGuestFriendsGate() {
        val scores = Scopes(Tally(0, 0), Tally(0, 0))
        val profile = Profile("Alex", 0, 0, emptyList(), scores, null, null)
        assertEquals(MainTab.Play, Screen.Home.tab)
        assertEquals(MainTab.Friends, Screen.Friends.tab)
        assertEquals(MainTab.Friends, Screen.Account(AfterLogin.Friends).tab)
        assertEquals(MainTab.Profile, Screen.PlayerProfile(profile).tab)
        for (screen in listOf(Screen.Welcome, Screen.Join, Screen.Chat("id"), Screen.Browse(null),
            Screen.Account(AfterLogin.CreateDuel), Screen.Play("pool/sets/test", prompt, 123, null))) {
            assertNull(screen.tab)
        }
    }

    @Test fun mixedProgressReusesTheCountSlotOnlyAfterAnAnswer() {
        val legacy = wire.decodeFromString<Pool>("""{"mixed":{"setsPlayed":2,"setsTotal":40},"categories":[]}""")
        val current = wire.decodeFromString<Pool>("""
            {"mixed":{"setsPlayed":2,"setsTotal":40},"categories":[],
             "resumeMixed":{"setId":"set","answered":3,"number":3,"questionCount":10,"category":null}}
        """.trimIndent())
        assertEquals("2 av 40 omgångar klara", legacy.mixedStatus)
        assertEquals("Fortsätt · 3 av 10 besvarade", current.mixedStatus)
        assertEquals(legacy.mixedStatus, current.copy(resumeMixed = current.resumeMixed?.copy(answered = 0)).mixedStatus)
    }

    @Test fun categoryActionsCanReceiveTheQuestionInTheFirstReplyOrUseTheOlderFlow() {
        assertEquals(wire.parseToJsonElement("""{"open":true}"""), openRequest(null))
        assertEquals(wire.parseToJsonElement("""{"open":true,"category":"Film"}"""), openRequest("Film"))
        val q = """{"round":0,"index":0,"total":10,"category":"Film","topic":"Hjältar",
            "question":"Vem?","options":["A","B","C","D"],"startsAt":1650,"serverNow":1000,"timeLimitMs":20000}"""
        val ticket = """{"setId":"set","answered":0,"number":1,"questionCount":10,"category":"Film"}"""
        val legacyPlan = wire.decodeFromString<Plan>("""{"ticket":$ticket}""")
        val plan = wire.decodeFromString<Plan>("""{"ticket":$ticket,"question":$q}""")
        assertEquals(legacyPlan.ticket, plan.ticket)
        assertNull(legacyPlan.question)
        assertEquals(1650L, plan.question?.startTime(1000L))
        val duel = wire.decodeFromString<Duel>("""
            {"id":"d","code":"ABC23","status":"playing","players":[],"you":0,"action":"play",
             "round":0,"totalRounds":6,"rounds":[],"scores":[0,0],"winner":null,"forfeited":false,
             "categoryChoices":[],"deadline":null,"rematchId":null,"question":$q}
        """.trimIndent())
        assertEquals(plan.question, duel.question)
    }

    @Test fun roomCodeAndCurrentQuestionDecode() {
        val room = wire.decodeFromString<Room>("""
            {"code":"ABC234","phase":"question","index":1,"total":10,
             "players":[{"name":"Agnes","score":1}],"answered":0,
             "question":{"round":0,"index":1,"total":10,"category":"Geografi","topic":"Huvudstad",
             "question":"Var ligger Berlin?","options":["A","B","C","D"],
             "startsAt":1800000000000,"serverNow":1800000004300,"timeLimitMs":20000},
             "serverNow":1800000004300,"correctChoice":null,"choice":null,"you":null}
        """.trimIndent())
        assertEquals("ABC234", room.code)
        assertNull(room.correctChoice)
        val q = requireNotNull(room.question)
        assertEquals(25700L, room.deadline(10000L))
        assertNull(room.copy(phase = "reveal").deadline(10000L))
        assertEquals(5700L, q.startTime(10000L)) // Resuming doesn't buy more time.
        assertEquals(12600L, q.copy(serverNow = q.startsAt - 2600).startTime(10000L))
    }

    @Test fun scoresAreRelativeToTheViewer() {
        val d = wire.decodeFromString<Duel>("""
            {"id":"d","code":"ABC23","status":"finished","players":[{"id":"a","name":"A"},{"id":"b","name":"B"}],
             "you":1,"action":"done","round":5,"totalRounds":6,"rounds":[],
             "scores":[8,9],"winner":1,"forfeited":false,"categoryChoices":[],"deadline":null,"rematchId":null}
        """.trimIndent())
        assertEquals("9 – 8", d.score)
        assertNull(d.question)
        assertEquals("Du vann!", d.verdict)
        assertEquals("Oavgjort!", d.copy(winner = JsonPrimitive("draw")).verdict)
        assertEquals("A vann", d.copy(winner = JsonPrimitive(0)).verdict)
    }

    @Test fun debugServerAddressMustBeAnOrigin() {
        assertTrue(validOrigin("http://10.0.2.2:8787"))
        assertTrue(validOrigin("https://quiz.example.org"))
        assertFalse(validOrigin("https://quiz.example.org/api"))
        assertFalse(validOrigin("https://user:pass@quiz.example.org"))
        assertFalse(validOrigin("http://localhost:66666"))
    }
}
