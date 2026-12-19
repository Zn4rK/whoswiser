package com.whoswiser

import org.junit.Assert.*
import org.junit.Test

class CastTargetTest {
    @Test fun stopSuppressesCallbacksAndOnlyEndsTheSessionOnce() {
        val target = CastTarget<Any>()
        val tv = Any()
        var ended = 0
        assertTrue(target.attach(tv, tv))
        assertTrue(target.stop(tv) {
            assertTrue(target.stopping)
            ended++
        })
        assertFalse(target.attach(tv, tv))
        target.stop(tv) { ended++ }
        assertEquals(1, ended)
        target.disconnected(tv)
        assertFalse(target.stopping)
        assertNull(target.session)
        assertFalse(target.attach(tv, tv))
    }

    @Test fun systemStopPreventsResumeButUnplannedSuspensionCanResume() {
        val target = CastTarget<Any>()
        val tv = Any()
        target.attach(tv, tv)
        target.disconnected(tv)
        assertTrue(target.attach(tv, tv))
        target.ending(tv)
        target.disconnected(tv)
        assertFalse(target.attach(tv, tv))
        val next = Any()
        assertTrue(target.attach(next, next))
        target.ending(tv)
        target.disconnected(tv)
        assertSame(next, target.session)
        assertFalse(target.stopping)
    }

    @Test fun failedStopCanBeRetriedWithoutEndingADifferentSession() {
        val target = CastTarget<Any>()
        val tv = Any()
        target.attach(tv, tv)
        assertFalse(target.stop(tv) { throw IllegalStateException() })
        assertFalse(target.stopping)
        assertTrue(target.stop(tv) {})
        target.retry()
        assertFalse(target.stopping)
        val next = Any()
        target.stop(next) { fail("An outdated button must not end the replacement session") }
        assertFalse(target.attach(tv, next))
        assertTrue(target.attach(next, next))
    }
}
