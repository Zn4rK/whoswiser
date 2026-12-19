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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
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

    val backdrop = Brush.linearGradient(listOf(Color(0xFF3B2093), Grape, Color(0xFF4323AC)))
    BoxWithConstraints(Modifier.fillMaxSize().background(backdrop).safeDrawingPadding()
        .padding(horizontal = 18.dp, vertical = 6.dp)) {
        val wide = maxWidth > maxHeight
        val big = maxWidth > 900.dp && maxHeight > 500.dp
        Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(6.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                IconButton(onClick = close, modifier = Modifier.background(Color.White.copy(alpha = .14f), CircleShape)) {
                    Icon(Icons.Rounded.Close, "Tillbaka till värdvyn", tint = Color.White)
                }
                val header = room.question?.let { "Fråga ${it.index + 1} / ${it.total}" }
                    ?: androidx.compose.ui.res.stringResource(R.string.app_name)
                FitText(header, Modifier.weight(1f), maxSize = if (big) 29 else 21, align = TextAlign.Start)
                if (wide) room.question?.let { question ->
                    Box(Modifier.weight(1.8f), contentAlignment = Alignment.Center) {
                        TopicLabel(question.category, size = if (big) 24 else 18)
                    }
                }
                if (page.deadline != null && room.question != null) {
                    TimerTag(page.deadline, room.question.timeLimitMs)
                } else if (room.phase == "reveal") {
                    if (wide) FitText(room.tally.orEmpty(), Modifier.weight(1f), 18, Mint, TextAlign.End)
                } else Tag(room.code, Ink, Mint)
                CancelQuiz(game, room, mirrored = true)
            }
            when (room.phase) {
                "lobby" -> {
                    Box(Modifier.weight(1f).fillMaxWidth()) { Party(room, guestLink(game.origin, room.code), wide) }
                    StageButton("Starta quizet", room.players.isNotEmpty() && !game.busy) { game.advance(room) }
                }
                "finished" -> {
                    Board(room)
                    StageButton("Spela igen", !game.busy) { game.replay(room) }
                }
                else -> room.question?.let { question ->
                    if (!wide) {
                        TopicLabel(question.category, size = if (big) 24 else 18)
                        if (room.phase == "reveal") FitText(room.tally.orEmpty(), Modifier.fillMaxWidth(), 18, Mint)
                    }
                    if (showAnswers && room.phase == "reveal") {
                        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            room.correctChoice?.let { index ->
                                FitText("✓  ${question.options[index]}", Modifier.fillMaxWidth(), 24, Mint)
                            }
                            if (wide) {
                                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                    if (room.details != null) Column(Modifier.weight(1f)) { RoomInfo(room) }
                                    Column(Modifier.weight(1f)) { RoomStandings(room) }
                                }
                            } else {
                                RoomInfo(room)
                                RoomStandings(room)
                            }
                        }
                    } else StageQuestion(game, page, question, big)
                    Row(Modifier.fillMaxWidth().height(48.dp), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        if (room.phase == "reveal") {
                            if (wide) {
                                val leaders = room.players.take(2).joinToString("    ") { "${it.name}  ${it.score} p" }
                                FitText(leaders, Modifier.weight(1f), 19, Color.White, TextAlign.Start)
                            }
                            FilledTonalButton(onClick = { showAnswers = !showAnswers },
                                modifier = if (wide) Modifier else Modifier.weight(1f),
                                contentPadding = PaddingValues(horizontal = 12.dp)) {
                                Title(if (showAnswers) "Visa frågan" else "Allas svar", 16)
                            }
                            StageButton(if (room.index == room.total - 1) "Visa resultat" else "Nästa fråga",
                                revealReady(room.index) && !game.busy) { game.advance(room) }
                        } else {
                            val prompt = when {
                                !room.playing -> ""
                                room.choice != null -> "Värdens svar är låst  ·  "
                                page.pendingChoice != null -> if (game.busy) "Skickar …  ·  " else "Tryck på samma svar igen  ·  "
                                else -> "Värden kan också svara  ·  "
                            }
                            FitText("$prompt${room.answered} av ${room.players.size} har svarat", Modifier.fillMaxSize(), 21)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TimerTag(deadline: Long, limit: Long) {
    val left = remainingTime(deadline, limit)
    Tag("${(left + 999) / 1000} s", Ink, if (left < 5000) Coral else Sun)
}

@Composable
private fun StageButton(text: String, enabled: Boolean, action: () -> Unit) {
    Button(onClick = action, enabled = enabled, modifier = Modifier.heightIn(min = 46.dp),
        colors = ButtonDefaults.buttonColors(containerColor = Sun, disabledContainerColor = Lilac)) {
        Title(text, 18)
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun FitText(
    text: String, modifier: Modifier = Modifier, maxSize: Int = 32,
    color: Color = Color.White, align: TextAlign = TextAlign.Center,
) {
    Box(modifier, contentAlignment = Alignment.Center) {
        BasicText(text, Modifier.fillMaxWidth(), style = TextStyle(fontFamily = Nunito, fontWeight = FontWeight.Black,
            lineHeight = 1.12.em, color = color, textAlign = align, letterSpacing = (-.022).em),
            autoSize = TextAutoSize.StepBased(12.sp, maxSize.sp, 1.sp))
    }
}

@Composable
private fun Party(room: Room, guest: String, wide: Boolean) {
    val guests = room.players.take(6).joinToString("  •  ") { it.name } +
        if (room.players.size > 6) "   +${room.players.size - 6}" else ""
    val welcome: @Composable (Modifier) -> Unit = { modifier ->
        Column(modifier.padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp)) {
            BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                val side = minOf(maxWidth, maxHeight, 248.dp)
                Box(Modifier.size(side * .85f).background(Sun, CircleShape))
                Owl(side.value.toInt())
                Twinkle(28, Mint, Modifier.offset(x = side * -.56f, y = side * -.27f))
                Twinkle(20, Sun, Modifier.offset(x = side * .56f, y = side * .21f))
            }
            FitText(if (guests.isEmpty()) "Samla gänget!" else "${room.players.size} i soffan",
                Modifier.fillMaxWidth().heightIn(max = 70.dp), if (wide) 40 else 32)
            FitText(guests.ifEmpty { "Svara i mobilen" },
                Modifier.heightIn(max = 62.dp), 21, Sun)
            FitText(room.voting?.let { "${room.questionCount} · ${it.badges}" } ?: room.questionCount,
                Modifier.heightIn(max = 55.dp), 18, Mint)
        }
    }
    val invite: @Composable (Modifier) -> Unit = { modifier ->
        Column(modifier.background(Cream, RoundedCornerShape(26.dp)).padding(8.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp)) {
            FitText("Skanna för att spela", Modifier.fillMaxWidth().heightIn(max = 42.dp), 28, Ink)
            BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                Qr(guest, minOf(maxWidth, maxHeight))
            }
            FitText(room.code, Modifier.fillMaxWidth().heightIn(max = 42.dp), 30, Grape)
        }
    }
    if (wide) {
        Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            welcome(Modifier.weight(1.15f).fillMaxHeight())
            invite(Modifier.weight(1f).fillMaxHeight())
        }
    } else {
        Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            welcome(Modifier.weight(.85f).fillMaxWidth())
            invite(Modifier.weight(1.15f).fillMaxWidth())
        }
    }
}

@Composable
private fun ColumnScope.StageQuestion(game: Game, page: Screen.Host, q: Question, big: Boolean) {
    val room = page.room
    val left = page.deadline?.let { remainingTime(it, q.timeLimitMs) } ?: 0L
    if (page.deadline != null) Bar(left.toFloat() / q.timeLimitMs, if (left < 5000L) Coral else Mint)
    else Bar(1f, Mint)
    FitText(q.question, Modifier.weight(1.2f).fillMaxWidth(), if (big) 56 else 38)
    repeat(2) { row ->
        Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            repeat(2) { col ->
                val index = row * 2 + col
                val correct = room.phase == "reveal" && room.correctChoice == index
                val fill = when {
                    correct -> Mint
                    room.phase == "reveal" -> Lilac
                    else -> Cream
                }
                // Do not leak the host's pick or verdict to a mirrored TV, even via touch ripples.
                val source = remember { MutableInteractionSource() }
                val tap = if (room.canAnswer && left > 0L && !game.busy)
                    Modifier.clickable(source, indication = null, role = Role.Button) { game.answerRoom(room, index) }
                else Modifier
                Row(Modifier.weight(1f).fillMaxHeight().background(fill, RoundedCornerShape(18.dp)).then(tap)
                    .padding(horizontal = 10.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(Modifier.size(if (big) 50.dp else 31.dp)
                        .background(if (correct) Ink else palette[index], CircleShape), contentAlignment = Alignment.Center) {
                        Title(if (correct) "✓" else ('A' + index).toString(), if (big) 27 else 18,
                            if (correct) Mint else Ink)
                    }
                    val names = room.namesFor(index)
                    val size = if (big) 40 else 26
                    if (names.isEmpty()) {
                        FitText(q.options[index], Modifier.weight(1f).fillMaxHeight(), size, Ink, TextAlign.Start)
                    } else {
                        Column(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.Center) {
                            FitText(q.options[index], Modifier.weight(1f, fill = false), size, Ink, TextAlign.Start)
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
    val style = TextStyle(fontFamily = Nunito, fontWeight = FontWeight.Bold, color = Ink,
        fontSize = if (big) 17.sp else 13.sp, lineHeight = 1.15.em)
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
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Symbol(Emblem.Crown, 40, Sun)
        FitText(when {
            winner == null -> "Inga spelare kvar"
            room.players.getOrNull(1)?.score == winner.score -> "Delad seger!"
            else -> "${winner.name} vann!"
        },
            Modifier.weight(1f).heightIn(max = 76.dp), 46, Sun)
        Symbol(Emblem.Crown, 40, Sun)
    }
    LazyColumn(Modifier.weight(1f).widthIn(max = 680.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(7.dp)) {
        itemsIndexed(room.players) { _, player ->
            Row(Modifier.fillMaxWidth().background(if (player.score == winner?.score) Sun else Cream, RoundedCornerShape(18.dp))
                .padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Title((room.players.indexOfFirst { it.score == player.score } + 1).toString(), 20, Grape)
                FitText(player.name, Modifier.weight(1f), 23, Ink, TextAlign.Start)
                Title("${player.score} / ${room.total}", 20, Ink)
            }
        }
    }
}
