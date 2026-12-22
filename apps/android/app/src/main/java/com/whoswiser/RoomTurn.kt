package com.whoswiser

import android.os.SystemClock
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.clearAndSetSemantics
import kotlinx.coroutines.delay

/** The local host and the mirrored screen share one turn. Recomposition never starts a new timer. */
@Stable
internal class RoomTurn(
    val intro: State<TopicIntro>,
    private val left: LongState,
    val limit: Long,
) {
    val started by derivedStateOf { intro.value.elapsed >= 0L }
    val canAnswer by derivedStateOf { started && left.longValue > 0L }
    val seconds by derivedStateOf { secondsLeft(left.longValue) }
    val remaining get() = left.longValue

    fun reveal(index: Int = -1): Modifier {
        val content = if (started) Modifier else Modifier.clearAndSetSemantics { }
        return content.reveal(intro, index)
    }
}

@Composable
internal fun rememberRoomTurn(page: Screen.Host, q: Question): RoomTurn {
    val intro = rememberIntro(page.introStart)
    val deadline = page.deadline
    fun timeLeft() = if (deadline == null) 0L
        else (deadline - SystemClock.elapsedRealtime()).coerceIn(0L, q.timeLimitMs)
    val left = remember(deadline) { mutableLongStateOf(timeLeft()) }
    LaunchedEffect(left) {
        while (left.longValue > 0L) {
            delay(minOf(left.longValue, 100L))
            left.longValue = timeLeft()
        }
    }
    return remember(intro, left) { RoomTurn(intro, left, q.timeLimitMs) }
}

@Composable
internal fun RoomClock(turn: RoomTurn, room: Room) {
    if (room.phase == "reveal") Verdict(txt(R.string.reveal_count, room.players.count { it.choice == room.correctChoice }, room.players.size), Mist)
    else Box(Modifier.graphicsLayer { alpha = turn.intro.value.reveal() }) {
        Countdown(turn.limit) { turn.remaining }
    }
}

internal fun Room.advanceLabel(loading: Boolean) = when {
    phase == "lobby" -> if (loading) txt(R.string.starting) else txt(R.string.start_quiz)
    loading -> txt(R.string.loading)
    index == total - 1 -> txt(R.string.see_results)
    else -> txt(R.string.next_question)
}
