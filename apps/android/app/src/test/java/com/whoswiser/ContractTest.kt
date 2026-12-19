package com.whoswiser

import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class ContractTest {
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
