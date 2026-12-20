package com.whoswiser

import org.junit.Assert.*
import org.junit.Test

class TopicIntroTest {
    private fun at(ms: Long) = TopicIntro(ms - 650, motion = true)

    @Test fun wordsRiseThenHoldUntilTheSharedSettle() {
        assertEquals(0f, at(0).word(0))
        assertTrue(at(30).word(0) > at(30).word(1))
        assertEquals(1f, at(180).word(8))
        assertEquals(1f, at(220).eyebrow)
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
        assertEquals(listOf(0..1, 2..2), topicLines(listOf(86, 28, 132), 5, 240))
        assertEquals(listOf(0..0), topicLines(listOf(304), 5, 312))
        val words = listOf(170, 55, 184, 255)
        val rows = topicLines(words, 10, 290)
        assertEquals(words.indices.toList(), rows.flatMap { it.toList() })
        assertTrue(rows.all { row -> row.sumOf { words[it] } + (row.last - row.first) * 10 <= 290 })
    }

    @Test fun repeatIsAnnouncedOnceAndNeedsNoSeparator() {
        assertNull(distinctTopic("Musik", " musik "))
        assertNull(distinctTopic("Film", " "))
        assertEquals("Oscars", distinctTopic("Film", "Oscars"))
        assertEquals(TopicLayout(80, 26, 0, 0, 0, 0, 0), arrangeTopic(240, 80, 26, 0, 0, 0, 26, 8, 12))
    }

    @Test fun labelAndTopicAlignInlineOrStackWithinAvailableWidth() {
        val inline = arrangeTopic(228, 90, 26, 110, 22, 22, 26, 8, 12)
        assertEquals(228, inline.width)
        assertEquals(26, inline.height)
        assertEquals(2, inline.topicY)
        val stacked = arrangeTopic(227, 90, 26, 110, 22, 22, 26, 8, 12)
        assertEquals(34, stacked.topicX)
        assertTrue(stacked.topicY >= 26)
        assertTrue(stacked.chevronX + 12 < stacked.topicX)
        val multiline = arrangeTopic(240, 140, 44, 196, 66, 22, 26, 8, 12)
        assertEquals(230, multiline.width)
        assertEquals(114, multiline.height)
    }
}
