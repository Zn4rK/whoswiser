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
    private val started by derivedStateOf { intro.value.elapsed >= 0L }
    val canAnswer by derivedStateOf { started && left.longValue > 0L }
    val seconds by derivedStateOf { (left.longValue + 999L) / 1000L }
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

/** Only this small composable reads the sub-second countdown. */
@Composable
internal fun RoomProgress(turn: RoomTurn, revealed: Boolean, mirrored: Boolean = false) {
    Box(Modifier.graphicsLayer { alpha = turn.intro.value.reveal() }) {
        if (revealed) Bar(1f, Mint)
        else Bar(turn.remaining.toFloat() / turn.limit, when {
            turn.remaining < 5_000L -> Coral
            mirrored -> Mint
            else -> Grape
        })
    }
}

internal fun Room.advanceLabel(loading: Boolean) = when {
    phase == "lobby" -> if (loading) "Startar …" else "Starta quizet"
    loading -> "Hämtar …"
    index == total - 1 -> "Visa resultat"
    else -> "Nästa fråga"
}
