package com.whoswiser

import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class RoomMapTest : SwedishTextTest() {
    private val point = MapPin(.25, .75)
    private val room = wire.decodeFromString<Room>("""
        {"code":"ABC234","phase":"question","index":1,"total":5,"serverNow":400,"answered":0,
        "question":{"round":0,"index":1,"total":5,"category":"Geografi","topic":"Världen","question":"Var?",
            "options":[],"startsAt":500,"serverNow":400,"timeLimitMs":30000},
        "map":{"radiusKm":250,"region":"world"},"correctChoice":null,"maps":true,"you":"Kim",
        "players":[{"name":"Kim","score":0},{"name":"Jules","score":1}]}
    """)
    private val answer = room.map!!.copy(pin = point, target = MapTarget(.5, .5, "Oslo"),
        guesses = listOf(MapGuess(.48, .45, "Jules", 4.1, true), MapGuess(.25, .75, "Kim", 399.5, false)))

    @Test fun onlyOrdinaryMapCapableLobbiesAllowTurningMapsOn() {
        val lobby = room.copy(phase = "lobby", map = null, maps = false)
        assertFalse(lobby.canToggleMaps)
        assertFalse(lobby.copy(mapAvailable = false).canToggleMaps)
        assertTrue(lobby.copy(mapAvailable = true).canToggleMaps)
        assertTrue(lobby.copy(mapAvailable = false, maps = true).canToggleMaps)
        assertFalse(lobby.copy(mapAvailable = true, quiz = RoomQuiz("Min", "custom")).canToggleMaps)
        assertFalse(room.canToggleMaps)
    }

    @Test fun hostSeesWhoNeedsToRejoinUntilMapSupportReturns() {
        val lobby = wire.decodeFromString<Room>("""
            {"code":"ABC234","phase":"lobby","index":-1,"total":10,"serverNow":400,"answered":0,
             "players":[{"name":"Kim","score":0},{"name":"Jules","score":0}],
             "question":null,"correctChoice":null,"mapAvailable":false,"mapUnsupported":["Jules"]}
        """)
        assertFalse(lobby.canToggleMaps)
        assertEquals(txt(R.string.map_update_named, "Jules"), lobby.mapToggleHint)
        assertTrue(lobby.mapToggleHint.contains("QR-koden"))
        assertTrue(lobby.mapToggleHint.contains("uppdatera appen"))
        val ready = lobby.copy(mapAvailable = true, mapUnsupported = emptyList(), serverNow = 500)
        val updated = Screen.Couch(lobby, null).updated(ready, 500).room
        assertTrue(updated.canToggleMaps)
        assertEquals(txt(R.string.map_hint), updated.mapToggleHint)
    }

    @Test fun blockedHintSupportsOlderServersAndBoundsLongLists() {
        val lobby = room.copy(phase = "lobby", map = null, maps = false, mapAvailable = false)
        assertEquals(txt(R.string.map_update), lobby.mapToggleHint)
        assertTrue(lobby.mapToggleHint.contains("QR-koden"))
        assertTrue(lobby.copy(mapUnsupported = listOf("Ava", "Lo")).mapToggleHint.contains("Ava och Lo"))
        val crowded = lobby.copy(mapUnsupported = (1..100).map { "Spelare $it" })
        assertEquals(txt(R.string.map_update_named, "Spelare 1, Spelare 2 och 98 till"), crowded.mapToggleHint)
    }

    @Test fun acceptsOnlyCoordinatesInsideTheMapAndOnlyUntilTheSameTurnDeadline() {
        assertEquals(point, readPin("""{"x":0.25,"y":0.75}"""))
        assertEquals(MapPin(1.0, 0.0), readPin("""{"x":1,"y":0}"""))
        for (invalid in listOf("{}", "NaN", """{"x":-1,"y":0}""", """{"x":0,"y":1.1}"""))
            assertNull(readPin(invalid))
        val page = Screen.Couch(room, room.deadline(400), draftPin = point, hosting = false)
        assertFalse(page.accepts(point, 499))
        assertTrue(page.accepts(point, 500))
        assertFalse(page.accepts(point, 30500))
        assertFalse(page.accepts(0, 501))
        assertFalse(page.copy(room = room.copy(map = null)).accepts(point, 501))
        val pending = page.copy(pendingPin = point)
        assertTrue(pending.accepts(point, 1000))
        assertFalse(pending.accepts(point.copy(x = .2), 1000))
        assertEquals(point, pending.updated(room.copy(answered = 1), 1000).pendingPin)
        assertNull(pending.updated(room.copy(choice = 0, answered = 1), 1000).pendingPin)
        assertNull(pending.updated(room.copy(index = 2), 1000).draftPin)
    }

    @Test fun sharedMapNeverGetsPrivatePinAndNoMapReceivesNamesOrTickets() {
        val locked = room.copy(map = answer, choice = 0, yourAnswerCorrect = true, details = RoomDetails("Privat"))
        val page = Screen.Couch(locked, 30500L)
        assertNull(locked.feedback(shared = false))
        assertNull(locked.revealedMap)
        assertFalse(locked.canAnswer)
        assertEquals(wire.parseToJsonElement("""{"region":"world","interactive":false}"""),
            page.mapPayload(shared = true, interactive = true))
        assertEquals(wire.parseToJsonElement("""{"region":"world","interactive":false,"pin":{"x":0.25,"y":0.75}}"""),
            page.mapPayload(shared = false, interactive = true))
        val reveal = locked.copy(phase = "reveal")
        assertEquals("Privat", reveal.feedback(shared = true)?.note)
        assertEquals(1, reveal.correctCount)
        assertTrue(reveal.playerAnswer(reveal.players.first())!!.contains("399,5 km"))
        val expected = wire.parseToJsonElement("""
            {"region":"world","interactive":false,"target":{"x":0.5,"y":0.5},"guesses":[
                {"x":0.48,"y":0.45,"correct":true},{"x":0.25,"y":0.75,"correct":false}]}
        """)
        val closed = page.copy(room = reveal)
        assertEquals(expected, closed.mapPayload(shared = true, interactive = true))
        assertEquals(JsonObject(expected.jsonObject + ("pin" to buildJsonObject { putPin(point) })),
            closed.mapPayload(shared = false, interactive = true))
    }
}
