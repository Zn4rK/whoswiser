package com.whoswiser

import org.junit.Assert.*
import org.junit.Test

class TopicIntroTest {
    private fun at(ms: Long) = TopicIntro(ms - 650, motion = true)

    @Test fun slowPicksFinishInThePreviewAndNeverRestartOnReply() {
        val waiting = TopicIntro(2500L, motion = true, ageOfPick = 2620L, preview = true)
        val reply = TopicIntro(-420L, motion = true, ageOfPick = 2620L)
        assertEquals(1f, waiting.pose)
        assertEquals(waiting.pose, reply.pose)
        assertEquals(1f, reply.copy(elapsed = -210L).pose)
        // A mixed pick can introduce another model, which has its own server clock.
        assertEquals(0f, reply.questionPose)
        assertEquals(.5f, reply.copy(elapsed = -210L).questionPose)
        assertEquals(.5f, at(325).pose)
        assertEquals(1f, at(650).pose)
        assertEquals(1f, at(14_000).pose)
        assertEquals(1f, reply.copy(elapsed = 0L).pose)
        assertEquals(1f, reply.copy(motion = false).pose)
    }

    @Test fun onlyTheExplicitTapAnimatesAndAnImmediateAnswerContinuesItsPose() {
        fun tap(age: Long) = TopicIntro(age - PICK_GESTURE_MS, motion = true, ageOfPick = age, preview = true)
        assertEquals(0f, tap(0).pose)
        assertEquals(.5f, tap(210).pose)
        assertEquals(1f, tap(420).pose)
        assertEquals(1f, tap(80).copy(motion = false).pose)
        val reply = TopicIntro(-420, motion = true, ageOfPick = 106)
        assertEquals(tap(106).pose, reply.pose)
        assertEquals(tap(140).pose, reply.copy(elapsed = -386L, ageOfPick = 140).pose)
        assertEquals(1f, reply.copy(elapsed = 0L).pose)
        assertEquals(0f, tap(0).pose)
    }

    @Test fun explicitPickRespondsImmediatelyAndWaitsForTheAuthoritativeQuestion() {
        val tap = TopicIntro(-120L, motion = true, ageOfPick = 0L, preview = true)
        assertTrue(tap.eyebrow > .5f)
        assertEquals(0f, tap.settle)
        val wait = TopicIntro(2500L, motion = true, ageOfPick = 2620L, preview = true)
        assertEquals(1f, wait.eyebrow)
        assertEquals(0f, wait.settle)
        assertEquals(0f, wait.reveal())
        val opened = TopicIntro(-420L, motion = true, ageOfPick = 2620L)
        assertEquals(wait.settle, opened.settle)
        assertEquals(wait.eyebrow, opened.eyebrow)
        assertEquals(0f, opened.word(0))
        assertEquals(0f, opened.swap)
        assertTrue(opened.copy(elapsed = -335L).settle > .2f)
        assertEquals(1f, opened.copy(elapsed = -290L).swap)
        assertEquals(1f, opened.copy(elapsed = 0L).word(3))
        assertEquals(1f, opened.copy(elapsed = 0L).reveal(3))
    }

    @Test fun quickRepliesReducedMotionAndResumedPicksNeverRestartTheEntrance() {
        val preview = TopicIntro(-75L, motion = true, ageOfPick = 45L, preview = true)
        val reply = TopicIntro(-420L, motion = true, ageOfPick = 45L)
        assertEquals(preview.eyebrow, reply.eyebrow)
        assertEquals(preview.settle, reply.settle)
        assertEquals(1f, reply.copy(elapsed = 1500L).eyebrow)
        assertEquals(1f, reply.copy(elapsed = 1500L).settle)
        val still = reply.copy(motion = false)
        assertEquals(1f, still.settle)
        assertEquals(1f, still.swap)
        assertEquals(0f, still.reveal(0))
        assertEquals(1f, still.copy(elapsed = 0L).reveal(0))
    }

    @Test fun replayKeepsItsCategoryAndOtherScreensCannotReopenAPoolPick() {
        fun result(category: String?) = Screen.Result(PoolResult(category, 0, 0, 1, 1, 100.0,
            emptyList(), emptyList()))
        assertTrue(Screen.Browse(null).canPlan(null))
        assertTrue(Screen.Browse(null).canPlan("Musik"))
        assertTrue(result(null).canPlan(null))
        assertTrue(result("Musik").canPlan("Musik"))
        assertFalse(result("Musik").canPlan("Historia"))
        assertFalse(Screen.Home.canPlan("Musik"))
    }

    @Test fun profileCanStartOnlyAnExplicitCategoryFromTheCurrentRecord() {
        val topic = Category("Musik", 0, 0, 1, 0f, 0.0, null)
        val scopes = Scopes(Tally(0, 0), Tally(0, 0))
        val page = Screen.PlayerProfile(Profile("Alex", 0, 0, listOf(topic), scopes, null, null))
        assertTrue(page.canPlan("Musik"))
        assertFalse(page.canPlan(null))
        assertFalse(page.canPlan("Historia"))
    }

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
