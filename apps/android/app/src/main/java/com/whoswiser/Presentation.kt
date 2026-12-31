package com.whoswiser

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/** A second layout for the current host state, with no network or separate session. */
@Composable
fun Presentation(game: Game, page: Screen.Couch, close: () -> Unit) {
    val room = page.room
    val q = room.question
    val turn = q?.let { rememberRoomTurn(page, it) }
    var showAnswers by remember(room.code, room.game, room.index) { mutableStateOf(false) }
    val window = LocalActivity.current?.window
    val view = LocalView.current
    DisposableEffect(window, view) {
        val wasAwake = view.keepScreenOn
        val controller = window?.let { WindowCompat.getInsetsController(it, view) }
        val behavior = controller?.systemBarsBehavior
        view.keepScreenOn = true
        controller?.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller?.hide(WindowInsetsCompat.Type.systemBars())
        onDispose {
            view.keepScreenOn = wasAwake
            if (behavior != null) controller?.systemBarsBehavior = behavior
            controller?.show(WindowInsetsCompat.Type.systemBars())
        }
    }

    BoxWithConstraints(Modifier.fillMaxSize().mirrorLight().safeDrawingPadding()
        .padding(horizontal = Space.screen, vertical = Space.tight)) {
        val wide = maxWidth > maxHeight
        val big = maxWidth > 900.dp && maxHeight > 500.dp
        val short = maxHeight < 360.dp || (!wide && maxHeight < 520.dp)
        val columns = stageColumns(maxWidth.value, maxHeight.value)
        val spacing = if (short) Space.micro else Space.tight
        val headingLimit = when {
            big -> 95.dp
            short -> 52.dp
            wide -> 68.dp
            else -> 90.dp
        }
        val cancelInHeader = maxWidth >= 476.dp
        Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(spacing),
            horizontalAlignment = Alignment.CenterHorizontally) {
            if (q != null && turn != null) {
                QuestionHeader(room.index + 1, room.total, close, txt(R.string.host_view), leading = {
                    if (cancelInHeader) CancelQuiz(game, room, mirrored = true)
                }) { RoomClock(turn, room) }
            } else {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(spacing)) {
                    IconButton(onClick = close, modifier = Modifier.surfaceFace(Color.White, CircleShape)) {
                        Icon(Icons.Rounded.Close, txt(R.string.host_view), tint = Ink)
                    }
                    Wordmark(Modifier.weight(1f))
                    Tag(room.code, Ink, Mint)
                }
            }
            when (room.phase) {
                "lobby" -> {
                    Box(Modifier.weight(1f).fillMaxWidth()) { Party(room, guestLink(game.origin, room.code), wide) }
                    StageButton(room.advanceLabel(game.advancing), room.players.isNotEmpty() && !game.busy) { game.advance(room) }
                }
                "finished" -> {
                    Board(room, wide)
                    StageButton(txt(R.string.play_again), !game.busy) { game.replay(room) }
                }
                else -> if (q != null && turn != null) {
                    if (showAnswers && room.phase == "reveal") {
                        MovingTopic(q, turn.intro, Modifier.heightIn(max = headingLimit),
                            originTop = 64.dp, large = big)
                        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(Space.item)) {
                            room.correctChoice?.let { index ->
                                FitText(txt(R.string.correct_option, q.options[index]), Modifier.fillMaxWidth(), 24, Good, TextAlign.Start)
                            }
                            UnansweredVoters(room, shared = true)
                            MapSummary(room)
                            if (wide) {
                                Row(horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                                    if (room.details != null) Column(Modifier.weight(1f)) { RoomInfo(room) }
                                    Column(Modifier.weight(1f)) { RoomStandings(room) }
                                }
                            } else {
                                RoomInfo(room)
                                RoomStandings(room)
                            }
                        }
                    } else if (room.map != null) StageMap(game, page, q, turn, wide, big)
                    else StageQuestion(game, page, q, turn, columns, wide, big, short)
                    Row(Modifier.fillMaxWidth().height(48.dp), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                        if (!cancelInHeader) CancelQuiz(game, room, mirrored = true)
                        if (room.phase == "reveal") {
                            if (wide && cancelInHeader) {
                                val leaders = room.players.take(2).joinToString("    ") { txt(R.string.leader_score, it.name, it.score) }
                                FitText(leaders, Modifier.weight(1f), 19, Ink, TextAlign.Start, style = QuizType.metadata)
                            }
                            FilledTonalButton(onClick = { showAnswers = !showAnswers },
                                border = faceBorder(Mist),
                                modifier = if (wide && cancelInHeader) Modifier.width(137.dp) else Modifier.weight(1f),
                                contentPadding = PaddingValues(horizontal = Space.tight)) {
                                FitText(if (showAnswers) txt(R.string.show_question) else txt(R.string.everyone_answers),
                                    Modifier.fillMaxWidth().heightIn(max = 36.dp), 16, style = QuizType.action)
                            }
                            StageButton(room.advanceLabel(game.advancing), !game.busy,
                                if (wide && cancelInHeader) Modifier.width(158.dp) else Modifier.weight(1f)) { game.advance(room) }
                        } else {
                            val prompt = when {
                                !room.playing -> ""
                                room.choice != null -> txt(R.string.host_locked)
                                room.map != null -> txt(if (page.draftPin == null) R.string.map_tap else R.string.map_move)
                                page.pendingChoice != null -> if (game.busy) txt(R.string.busy_prompt) else txt(R.string.retry_prompt)
                                else -> txt(R.string.host_prompt)
                            }
                            FitText(txt(R.string.answer_progress, prompt, room.answered, room.players.size),
                                Modifier.weight(1f).fillMaxHeight().then(turn.reveal()), 21, style = QuizType.metadata)
                            if (room.map != null && room.canAnswer) StageButton(
                                txt(if (page.pendingPin == null) R.string.map_lock else R.string.resend_answer),
                                turn.canAnswer && page.draftPin != null && !game.busy, Modifier.width(110.dp)
                            ) { game.lockPin(room) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StageButton(text: String, enabled: Boolean, modifier: Modifier = Modifier.width(180.dp), action: () -> Unit) {
    Button(onClick = action, enabled = enabled, modifier = modifier.height(48.dp),
        contentPadding = PaddingValues(horizontal = Space.tight),
        colors = ButtonDefaults.buttonColors(containerColor = Ink, disabledContainerColor = Mist)) {
        FitText(text, Modifier.fillMaxWidth().heightIn(max = 40.dp), 18, if (enabled) Color.White else Ink, style = QuizType.action)
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun FitText(
    text: String, modifier: Modifier = Modifier, maxSize: Int = 32,
    color: Color = Ink, align: TextAlign = TextAlign.Center, style: TextStyle = QuizType.label,
) {
    val minimum = with(LocalDensity.current) { minOf(12f, 11.dp.toSp().value).sp }
    Box(modifier, contentAlignment = Alignment.Center) {
        BasicText(text, Modifier.fillMaxWidth(), style = style.copy(fontSize = TextUnit.Unspecified,
            lineHeight = 1.16.em, color = color, textAlign = align),
            autoSize = TextAutoSize.StepBased(minimum, maxSize.sp, 1.sp))
    }
}

@Composable
private fun Party(room: Room, guest: String, wide: Boolean) {
    val guests = room.players.map { it.name }
    val welcome: @Composable (Modifier) -> Unit = { modifier ->
        Column(modifier.padding(Space.tight), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                val side = minOf(maxWidth, maxHeight, 248.dp)
                Owl(side)
            }
            FitText(if (guests.isEmpty()) txt(R.string.gather) else txt(R.string.couch_count, room.players.size),
                Modifier.fillMaxWidth().heightIn(max = 70.dp), if (wide) 40 else 32)
            if (guests.isEmpty()) FitText(txt(R.string.use_phone),
                Modifier.heightIn(max = 62.dp), 21, Accent, style = QuizType.body)
            else Box(Modifier.fillMaxWidth().heightIn(max = 62.dp)) {
                MirroredNames(guests, big = true, onColor = false, lobby = true)
            }
            FitText(room.quiz?.let { "${it.title} · ${room.questionCount}" }
                ?: room.voting?.let { "${room.questionCount} · ${it.summary}" } ?: room.questionCount,
                Modifier.heightIn(max = 55.dp), 18, Good, style = QuizType.metadata)
        }
    }
    val invite: @Composable (Modifier) -> Unit = { modifier ->
        BoxWithConstraints(modifier.featurePanel(Pink).padding(Space.panel)) {
            val showInstruction = maxHeight >= 212.dp
            val showCode = maxHeight >= 276.dp
            Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(Space.item)) {
                if (showInstruction) FitText(txt(R.string.scan_play), Modifier.fillMaxWidth().heightIn(max = 42.dp), 26)
                BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    Qr(guest, minOf(maxWidth, maxHeight))
                }
                // The code is already available in the header on short displays.
                if (showCode) FitText(room.code, Modifier.fillMaxWidth().heightIn(max = 42.dp), 28, Ink, style = QuizType.code)
            }
        }
    }
    if (wide) {
        Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(Space.group)) {
            welcome(Modifier.weight(1.15f).fillMaxHeight())
            invite(Modifier.weight(1f).fillMaxHeight())
        }
    } else {
        Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(Space.item)) {
            welcome(Modifier.weight(.75f).fillMaxWidth())
            invite(Modifier.weight(1.25f).fillMaxWidth())
        }
    }
}

// Four full-width targets on a phone, two rows when height is scarce.
internal fun stageColumns(width: Float, height: Float): Int =
    if (width > height || height < 520f) 2 else 1

@Composable
private fun ColumnScope.StageQuestion(
    game: Game, page: Screen.Couch, q: Question, turn: RoomTurn, columns: Int, wide: Boolean, big: Boolean, short: Boolean,
) {
    val room = page.room
    val haptic = LocalHapticFeedback.current
    val gap = if (short) Space.micro else Space.tight
    val weight = if (wide) 1.55f else if (columns == 1) 2.15f else 1.9f
    val paper = Modifier.weight(weight).fillMaxWidth().questionPanel(turn.intro, short)
        .padding(horizontal = Space.group, vertical = if (short) Space.micro else Space.tight)
    BoxWithConstraints(paper) {
        val cap = maxHeight * if (wide) .38f else .46f
        Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(gap, Alignment.CenterVertically)) {
            MovingTopic(q, turn.intro, Modifier.heightIn(max = cap), originTop = 72.dp, large = big)
            FitText(q.question, Modifier.weight(1f, fill = false).fillMaxWidth().then(turn.reveal()),
                if (big) 52 else 30, align = TextAlign.Start, style = QuizType.question)
        }
    }
    repeat(4 / columns) { row ->
        Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(gap)) {
            repeat(columns) { col ->
                val index = row * columns + col
                val correct = room.phase == "reveal" && room.correctChoice == index
                val mark = if (correct) AnswerMark.Right else AnswerMark.None
                // A public screen acknowledges a tap only with a discreet haptic and neutral status.
                val source = remember { MutableInteractionSource() }
                val tap = if (turn.canAnswer && !game.busy &&
                    (page.pendingChoice == null || page.pendingChoice == index) && room.canAnswer)
                    Modifier.clickable(source, indication = null, role = Role.Button) {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        game.answerRoom(room, index)
                    }
                else Modifier
                Row(Modifier.weight(1f).fillMaxHeight().then(turn.reveal(index))
                    .answerFace(mark, RoundedCornerShape(ShapeSize.field.dp)).then(tap)
                    .padding(horizontal = if (short) Space.tight else Space.item, vertical = if (short) 2.dp else Space.micro),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(gap)) {
                    AnswerBadge(index, mark, if (big) 52 else if (short) 28 else 34)
                    val names = room.namesFor(index, shared = true)
                    val size = if (big) 40 else 26
                    if (names.isEmpty()) {
                        FitText(q.options[index], Modifier.weight(1f).fillMaxHeight(), size, Ink, TextAlign.Start, style = QuizType.choice)
                    } else {
                        Column(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.Center) {
                            FitText(q.options[index], Modifier.weight(1f, fill = false), size, Ink, TextAlign.Start, style = QuizType.choice)
                            MirroredNames(names, big, onColor = correct)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.Board(room: Room, wide: Boolean) {
    val winner = room.players.firstOrNull()
    LazyColumn(Modifier.weight(1f).widthIn(max = 1024.dp).fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(Space.item), contentPadding = PaddingValues(vertical = Space.tight)) {
        item {
            if (wide) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.group)) {
                    RoomWinner(room, Modifier.weight(1f))
                    ScorePodium(room, Modifier.weight(1f))
                }
            } else Column(verticalArrangement = Arrangement.spacedBy(Space.item)) {
                RoomWinner(room)
                ScorePodium(room)
            }
        }
        if (room.awards.isNotEmpty()) item { RoomAwards(room, wide) }
        itemsIndexed(room.players.drop(3)) { _, player ->
            Row(Modifier.fillMaxWidth().surfaceFace(if (player.score == winner?.score) Sun else Color.White, RoundedCornerShape(ShapeSize.field.dp))
                .padding(horizontal = Space.group, vertical = Space.item), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.group)) {
                Title(room.rank(player).toString(), 20, Accent)
                FitText(player.name, Modifier.weight(1f), 23, Ink, TextAlign.Start)
                Title("${player.score} / ${room.total}", 20, Ink)
            }
        }
    }
}
