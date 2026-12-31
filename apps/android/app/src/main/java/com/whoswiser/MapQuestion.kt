package com.whoswiser

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

@Composable
internal fun MapToggle(game: Game, room: Room) {
    val available = room.canToggleMaps
    val enabled = available && !game.busy
    val state = txt(if (room.maps) R.string.map_on else R.string.map_off)
    Tile(modifier = Modifier.clip(RoundedCornerShape(ShapeSize.action.dp))
        .toggleable(value = room.maps, enabled = enabled, role = Role.Switch) { game.mapQuestions(room, it) }
        .semantics { stateDescription = state },
        padding = Space.item, radius = ShapeSize.action) {
        Row(horizontalArrangement = Arrangement.spacedBy(Space.item), verticalAlignment = Alignment.CenterVertically) {
            TopicIcon("Geografi", if (compactWidth()) 32 else 42)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title(txt(R.string.map_questions), 19)
                if (available) Copy(room.mapToggleHint, size = 15)
            }
            // The whole card owns the toggle action and announces its state once.
            Column(Modifier.clearAndSetSemantics { }, horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Switch(checked = room.maps, enabled = enabled, onCheckedChange = null,
                    colors = SwitchDefaults.colors(
                        checkedTrackColor = Accent, checkedThumbColor = Color.White,
                        uncheckedTrackColor = Mist, uncheckedBorderColor = Accent, uncheckedThumbColor = Accent,
                    ))
                Title(state, 14, if (available) Accent else Muted, style = QuizType.label)
            }
        }
        if (!available) Copy(room.mapToggleHint, Ink, size = 15)
    }
}

@Composable
internal fun PhoneMap(game: Game, page: Screen.Couch, turn: RoomTurn) {
    val room = page.room
    val map = requireNotNull(room.map)
    val config = LocalConfiguration.current
    val wide = config.screenWidthDp > config.screenHeightDp
    val asking = room.phase == "question"
    // Leave room for a three-line prompt, the score rule and the lock button.
    val reserve = if (asking) 462 else 540
    val height = if (wide) 260.dp else (config.screenHeightDp - reserve).coerceIn(250, 500).dp
    val controls: @Composable (Modifier) -> Unit = { modifier ->
        Column(modifier.then(turn.reveal()), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(Space.tight, Alignment.CenterVertically)) {
            Title(txt(R.string.map_score, map.radiusKm), 17, Accent, style = QuizType.action)
            if (room.playing) {
                Copy(txt(when {
                    room.choice != null -> R.string.answer_locked
                    turn.seconds == 0L -> R.string.times_up
                    page.pendingPin != null -> if (game.busy) R.string.answer_selected else R.string.unconfirmed
                    page.draftPin != null -> R.string.map_move
                    else -> R.string.map_tap
                }), Ink, centered = true, size = 15, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                if (room.canAnswer) CTA(txt(if (page.pendingPin == null) R.string.map_lock else R.string.resend_answer),
                    enabled = page.draftPin != null && turn.canAnswer && !game.busy) { game.lockPin(room) }
            }
        }
    }
    if (wide) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            if (asking) controls(Modifier.weight(1f))
            QuizMap(game, page, turn, false, Modifier.weight(1.35f).height(height).then(turn.reveal()))
        }
    } else {
        QuizMap(game, page, turn, false, Modifier.fillMaxWidth().height(height).then(turn.reveal()))
        if (asking) controls(Modifier.fillMaxWidth())
    }
}

@Composable
internal fun MapSummary(room: Room) {
    val result = room.revealedMap ?: return
    result.target?.let { Title(txt(R.string.map_target, it.name), 20) }
    result.guesses.firstOrNull()?.let { best ->
        val closest = result.guesses.takeWhile { it.km == best.km }.joinToString(", ") { it.name }
        Title(txt(R.string.map_closest) + " · " + closest + " · " + best.distance, 17, Accent, style = QuizType.action)
    }
}

@Composable
internal fun ColumnScope.StageMap(game: Game, page: Screen.Couch, q: Question, turn: RoomTurn, wide: Boolean, big: Boolean) {
    val room = page.room
    val intro: @Composable (Modifier) -> Unit = { modifier ->
        Column(modifier.questionPanel(turn.intro, !big).verticalScroll(rememberScrollState()).padding(Space.item),
            verticalArrangement = Arrangement.spacedBy(Space.tight)) {
            MovingTopic(q, turn.intro, Modifier.heightIn(max = 62.dp), originTop = 64.dp, large = big)
            FitText(q.question, Modifier.fillMaxWidth().then(turn.reveal()), if (big) 36 else 22,
                align = TextAlign.Start, style = QuizType.question)
            if (room.phase == "reveal") {
                MapSummary(room)
                if (wide) room.revealedMap?.guesses?.forEachIndexed { index, guess ->
                    Title("${index + 1} · ${guess.name} · ${guess.distance}", if (big) 21 else 16,
                        if (guess.correct) Good else Ink, style = QuizType.action)
                }
            } else Copy(txt(R.string.map_score, room.map!!.radiusKm), Ink, modifier = turn.reveal())
        }
    }
    if (wide) {
        Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            intro(Modifier.weight(1f).fillMaxHeight())
            QuizMap(game, page, turn, true, Modifier.weight(1.4f).fillMaxHeight().then(turn.reveal()))
        }
    } else {
        intro(Modifier.weight(1f, fill = false).fillMaxWidth())
        QuizMap(game, page, turn, true, Modifier.weight(2f).fillMaxWidth().then(turn.reveal()))
    }
}
