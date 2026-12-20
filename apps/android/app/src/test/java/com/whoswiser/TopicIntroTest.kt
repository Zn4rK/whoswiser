package com.whoswiser

import org.junit.Assert.*
import org.junit.Test

class TopicIntroTest {
    private fun at(ms: Long) = TopicIntro(ms - 650, motion = true)

    @Test fun wordsRiseThenHoldUntilTheSharedSettle() {
        assertEquals(0f, at(0).word(0))
        assertTrue(at(30).word(0) > at(30).word(1))
        assertEquals(1f, at(180).word(8))
        assertEquals(1f, at(220).underline)
        assertEquals(0f, at(235).settle)
        assertTrue(at(250).settle < .02f)
        assertTrue(at(475).settle > .92f)
        assertEquals(1f, at(560).settle)
    }

    @Test fun promptAndAllChoicesArriveByTheClockStart() {
        assertEquals(0f, at(475).reveal())
        assertTrue(at(510).reveal() > at(510).reveal(0))
        assertTrue(at(530).reveal(0) > at(530).reveal(3))
        for (elapsed in listOf(0L, 400L, 20000L)) {
            val current = TopicIntro(elapsed, motion = true)
            assertEquals(1f, current.settle)
            assertEquals(1f, current.reveal())
            for (i in 0..3) assertEquals(1f, current.reveal(i))
        }
    }

    @Test fun reducedMotionKeepsTheSameStartTimeWithoutTravel() {
        val early = TopicIntro(-640L, motion = false)
        assertEquals(1f, early.settle)
        assertEquals(1f, early.word(2))
        assertEquals(0f, early.reveal(0))
        assertEquals(1f, TopicIntro(0L, motion = false).reveal(0))
    }

    @Test fun longHeadingsKeepEveryWordAtNormalAndAccessibleSizes() {
        assertEquals(listOf(0..1), topicLines(listOf(60, 50), 5, 340))
        assertEquals(listOf(0..1, 2..2), topicLines(listOf(86, 28, 132), 5, 330))
        assertEquals(listOf(0..0), topicLines(listOf(304), 5, 312))
        val words = listOf(170, 55, 184, 255)
        val rows = topicLines(words, 10, 290)
        assertEquals(words.indices.toList(), rows.flatMap { it.toList() })
        assertTrue(rows.all { row -> row.sumOf { words[it] } + (row.last - row.first) * 10 <= 290 })
    }
}
