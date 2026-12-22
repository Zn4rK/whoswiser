package com.whoswiser

import org.junit.Assert.*
import org.junit.Test
import java.time.ZonedDateTime

class PlayerProgressTest : SwedishTextTest() {
    @Test fun finishedDailyAndOngoingQuizHaveSeparateDestinations() {
        val progress = wire.decodeFromString<PlayerProgress>("""
            {"answered":14,"correct":10,
              "daily":{"date":"2026-03-29","completed":true,
                "ticket":{"setId":"daily-2026-03-29","number":1,"category":null,"questionCount":10,"answered":10}},
              "best":{"setId":"daily-2026-03-29","category":null,"score":8,"timeMs":47105,"questionCount":10},
              "resume":{"setId":"space","number":5,"category":"Rymden","questionCount":10,"answered":4},
              "rivals":[{"id":"opponent","wins":2,"draws":1,"losses":0}]}
        """.trimIndent())
        assertEquals("Klar · Visa resultat", progress.daily.detail)
        assertEquals(progress.best?.setId, progress.daily.ticket.setId)
        assertEquals("space", progress.resume?.setId)
        assertEquals(2, progress.rivals.single().wins)
        assertEquals(2, Collectibles.level(progress.correct))
    }

    @Test fun streaksIgnoreDuplicateAnswersAndResetAfterMissesOrNewGames() {
        val runs = AnswerRuns()
        val key = "room/ABCD/1"
        for (i in 0..2) runs.record(key, 0, i, true, i.toLong())
        runs.record(key, 0, 2, true, 99L)
        runs.record(key, 0, 1, false, 100L)
        assertEquals(3, runs[key]?.count)
        assertEquals(2L, runs[key]?.awardedAt)
        runs.record("room/ABCD/2", 0, 0, true, null)
        assertEquals(1, runs["room/ABCD/2"]?.count)
        assertNull(runs["room/ABCD/2"]?.awardedAt)
        runs.record(key, 0, 4, true, 200L)
        assertEquals(1, runs[key]?.count)
        runs.record(key, 0, 5, false, 250L)
        assertEquals(0, runs[key]?.count)
        assertNull(runs[key]?.awardedAt)
        runs.clear()
        assertNull(runs[key])
    }

    @Test fun collectionUnlocksAtEachMilestone() {
        for (choices in listOf(Collectibles.avatars, Collectibles.accessories)) {
            for ((key, threshold) in choices) {
                if (threshold > 0) assertFalse(Collectibles.available(choices, key, threshold - 1))
                assertTrue(Collectibles.available(choices, key, threshold))
            }
            assertFalse(Collectibles.available(choices, null, 100))
            assertFalse(Collectibles.available(choices, "missing", 100))
        }
        assertEquals(1, Collectibles.level(9))
        assertEquals(2, Collectibles.level(10))
    }

    @Test fun dailyRollsOverJustAfterStockholmMidnightEvenOnClockChanges() {
        val spring = ZonedDateTime.parse("2026-03-29T00:00:00+01:00[Europe/Stockholm]")
        val autumn = ZonedDateTime.parse("2026-10-25T00:00:00+02:00[Europe/Stockholm]")
        assertEquals(23 * 3600000L + 1000, PlayerProgress.untilTomorrow(spring))
        assertEquals(25 * 3600000L + 1000, PlayerProgress.untilTomorrow(autumn))
    }
}
