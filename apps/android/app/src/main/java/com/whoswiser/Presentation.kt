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
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/** A second layout for the current host state, with no network or separate session. */
@Composable
fun Presentation(game: Game, page: Screen.Host, close: () -> Unit) {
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

    BoxWithConstraints(Modifier.fillMaxSize().safeDrawingPadding()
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
                QuestionHeader(room.index + 1, room.total, close, "Tillbaka till värdvyn", leading = {
                    if (cancelInHeader) CancelQuiz(game, room, mirrored = true)
                }) { RoomClock(turn, room) }
            } else {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(spacing)) {
                    IconButton(onClick = close, modifier = Modifier.surfaceFace(Color.White, CircleShape)) {
                        Icon(Icons.Rounded.Close, "Tillbaka till värdvyn", tint = Ink)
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
                    Board(room)
                    StageButton("Spela igen", !game.busy) { game.replay(room) }
                }
                else -> if (q != null && turn != null) {
                    if (showAnswers && room.phase == "reveal") {
                        MovingTopic(q, turn.intro, Modifier.heightIn(max = headingLimit),
                            originTop = 64.dp, large = big)
                        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(Space.item)) {
                            room.correctChoice?.let { index ->
                                FitText("Rätt svar · ${q.options[index]}", Modifier.fillMaxWidth(), 24, Good)
                            }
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
                    } else StageQuestion(game, page, q, turn, columns, wide, big, short)
                    Row(Modifier.fillMaxWidth().height(48.dp), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                        if (!cancelInHeader) CancelQuiz(game, room, mirrored = true)
                        if (room.phase == "reveal") {
                            if (wide && cancelInHeader) {
                                val leaders = room.players.take(2).joinToString("    ") { "${it.name}  ${it.score} p" }
                                FitText(leaders, Modifier.weight(1f), 19, Ink, TextAlign.Start, style = QuizType.metadata)
                            }
                            FilledTonalButton(onClick = { showAnswers = !showAnswers },
                                modifier = if (wide && cancelInHeader) Modifier.width(137.dp) else Modifier.weight(1f),
                                contentPadding = PaddingValues(horizontal = Space.tight)) {
                                FitText(if (showAnswers) "Visa frågan" else "Allas svar",
                                    Modifier.fillMaxWidth().heightIn(max = 36.dp), 16, style = QuizType.action)
                            }
                            StageButton(room.advanceLabel(game.advancing), !game.busy,
                                if (wide && cancelInHeader) Modifier.width(158.dp) else Modifier.weight(1f)) { game.advance(room) }
                        } else {
                            val prompt = when {
                                !room.playing -> ""
                                room.choice != null -> "Värdens svar är låst  ·  "
                                page.pendingChoice != null -> if (game.busy) "Skickar …  ·  " else "Tryck på samma svar igen  ·  "
                                else -> "Värden kan också svara  ·  "
                            }
                            FitText("$prompt${room.answered} av ${room.players.size} har svarat",
                                Modifier.fillMaxSize().then(turn.reveal()), 21, style = QuizType.metadata)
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
        colors = ButtonDefaults.buttonColors(containerColor = Sun, disabledContainerColor = Lilac)) {
        FitText(text, Modifier.fillMaxWidth().heightIn(max = 40.dp), 18, style = QuizType.action)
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
    val guests = room.players.take(6).joinToString("  •  ") { it.name } +
        if (room.players.size > 6) "   +${room.players.size - 6}" else ""
    val welcome: @Composable (Modifier) -> Unit = { modifier ->
        Column(modifier.padding(Space.tight), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                val side = minOf(maxWidth, maxHeight, 248.dp)
                Owl(side)
            }
            FitText(if (guests.isEmpty()) "Samla gänget!" else "${room.players.size} i soffan",
                Modifier.fillMaxWidth().heightIn(max = 70.dp), if (wide) 40 else 32)
            FitText(guests.ifEmpty { "Svara i mobilen" },
                Modifier.heightIn(max = 62.dp), 21, Grape, style = QuizType.body)
            FitText(room.voting?.let { "${room.questionCount} · ${it.summary}" } ?: room.questionCount,
                Modifier.heightIn(max = 55.dp), 18, Good, style = QuizType.metadata)
        }
    }
    val invite: @Composable (Modifier) -> Unit = { modifier ->
        val shape = RoundedCornerShape(ShapeSize.panel.dp)
        BoxWithConstraints(modifier.surfaceFace(Color.White, shape).padding(Space.panel)) {
            val showInstruction = maxHeight >= 212.dp
            val showCode = maxHeight >= 276.dp
            Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(Space.item)) {
                if (showInstruction) FitText("Skanna för att spela", Modifier.fillMaxWidth().heightIn(max = 42.dp), 26)
                BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    Qr(guest, minOf(maxWidth, maxHeight))
                }
                // The code is already available in the header on short displays.
                if (showCode) FitText(room.code, Modifier.fillMaxWidth().heightIn(max = 42.dp), 28, Grape, style = QuizType.code)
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
    game: Game, page: Screen.Host, q: Question, turn: RoomTurn, columns: Int, wide: Boolean, big: Boolean, short: Boolean,
) {
    val room = page.room
    val haptic = LocalHapticFeedback.current
    val gap = if (short) Space.micro else Space.tight
    val weight = if (wide) 1.45f else if (columns == 1) 2.45f else 1.9f
    val paper = Modifier.weight(weight).fillMaxWidth().questionPaper(q.category, turn.intro, short)
        .padding(horizontal = Space.group, vertical = if (short) Space.micro else Space.tight)
    if (wide) {
        Row(paper, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.group)) {
            MovingTopic(q, turn.intro, Modifier.weight(1f), originTop = 72.dp, large = big)
            FitText(q.question, Modifier.weight(1.7f).fillMaxHeight().then(turn.reveal()),
                if (big) 52 else 30, style = QuizType.question)
        }
    } else {
        BoxWithConstraints(paper) {
            val cap = maxHeight * .48f
            Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(gap, Alignment.CenterVertically)) {
                MovingTopic(q, turn.intro, Modifier.heightIn(max = cap), originTop = 72.dp, large = big)
                FitText(q.question, Modifier.weight(1f, fill = false).fillMaxWidth().then(turn.reveal()),
                    if (big) 56 else 30, style = QuizType.question)
            }
        }
    }
    repeat(4 / columns) { row ->
        Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(gap)) {
            repeat(columns) { col ->
                val index = row * columns + col
                val correct = room.phase == "reveal" && room.correctChoice == index
                val fill = when {
                    correct -> Mint
                    room.phase == "reveal" -> Lilac
                    else -> Color.White
                }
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
                    .surfaceFace(fill, RoundedCornerShape(ShapeSize.field.dp)).then(tap)
                    .padding(horizontal = if (short) Space.tight else Space.item, vertical = if (short) 2.dp else Space.micro),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(gap)) {
                    AnswerBadge(index, if (correct) Color.White else palette[index],
                        if (correct) AnswerMark.Right else AnswerMark.None, if (big) 52 else if (short) 28 else 34)
                    val names = room.namesFor(index)
                    val size = if (big) 40 else 26
                    if (names.isEmpty()) {
                        FitText(q.options[index], Modifier.weight(1f).fillMaxHeight(), size, Ink, TextAlign.Start, style = QuizType.choice)
                    } else {
                        Column(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.Center) {
                            FitText(q.options[index], Modifier.weight(1f, fill = false), size, Ink, TextAlign.Start, style = QuizType.choice)
                            MirroredNames(names, big)
                        }
                    }
                }
            }
        }
    }
}

/** Use the space under the option for names. The full list is always available in Allas svar. */
@Composable
private fun MirroredNames(names: List<String>, big: Boolean) {
    val measure = rememberTextMeasurer()
    val style = QuizType.metadata.copy(color = Ink,
        fontSize = with(LocalDensity.current) { (if (big) 17.dp else 13.dp).toSp() }, lineHeight = 1.15.em)
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val width = constraints.maxWidth
        val lines = if (maxHeight >= 94.dp) 2 else 1
        val pages = remember(names, width, lines, measure, style) {
            namePages(names) { label ->
                !measure.measure(label, style, maxLines = lines, constraints = Constraints(maxWidth = width)).hasVisualOverflow
            }
        }
        var page by remember(pages) { mutableIntStateOf(0) }
        if (pages.size > 1) LaunchedEffect(pages) {
            while (true) {
                kotlinx.coroutines.delay(3_000)
                page = (page + 1) % pages.size
            }
        }
        Text(pages[page], style = style, minLines = lines, maxLines = lines, overflow = TextOverflow.Ellipsis)
    }
}

internal fun namePages(names: List<String>, fits: (String) -> Boolean): List<String> = buildList {
    var current = ""
    for (name in names) {
        val next = if (current.isEmpty()) name else "$current · $name"
        if (current.isNotEmpty() && !fits(next)) {
            add(current)
            current = name
        } else current = next
    }
    if (current.isNotEmpty()) add(current)
}

@Composable
private fun ColumnScope.Board(room: Room) {
    val winner = room.players.firstOrNull()
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
        GameArt(R.drawable.trophy, 55)
        FitText(when {
            winner == null -> "Inga spelare kvar"
            room.players.getOrNull(1)?.score == winner.score -> "Delad seger!"
            else -> "${winner.name} vann!"
        },
            Modifier.weight(1f).heightIn(max = 76.dp), 46, Ink)
        GameArt(R.drawable.trophy, 55)
    }
    LazyColumn(Modifier.weight(1f).widthIn(max = 680.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.tight)) {
        itemsIndexed(room.players) { _, player ->
            Row(Modifier.fillMaxWidth().surfaceFace(if (player.score == winner?.score) Sun else Color.White, RoundedCornerShape(ShapeSize.field.dp))
                .padding(horizontal = Space.group, vertical = Space.item), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.group)) {
                Title((room.players.indexOfFirst { it.score == player.score } + 1).toString(), 20, Grape)
                FitText(player.name, Modifier.weight(1f), 23, Ink, TextAlign.Start)
                Title("${player.score} / ${room.total}", 20, Ink)
            }
        }
    }
}
