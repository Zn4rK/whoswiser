package com.whoswiser

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt

@Composable
internal fun Results(game: Game, result: PoolResult) {
    LaunchedEffect(result.setId) { game.refreshProgress() }
    val best = game.progress?.best?.setId == result.setId
    val misses = remember(result) { result.missed }
    var missedOnly by rememberSaveable { mutableStateOf(false) }
    // Keep the original question index as both the number and the key when filtering.
    val indices = remember(result, missedOnly) {
        if (missedOnly) misses else result.questions.indices.toList()
    }
    // Scrolling back to the top must not count up from zero again.
    val score = countedScore(result.score)
    Column(Modifier.widthIn(max = Space.pageLimit).fillMaxSize()) {
        LazyColumn(Modifier.fillMaxWidth().weight(1f),
            contentPadding = PaddingValues(horizontal = pageInset(), vertical = Space.screen),
            verticalArrangement = Arrangement.spacedBy(Space.item)) {
            item {
                Header(if (result.daily) txt(R.string.daily_challenge) else txt(R.string.results), game::back) {
                    if (best) PersonalBest()
                }
            }
            item {
                RoundHero(result, score)
                if (result.daily) Copy(txt(R.string.tomorrow),
                    modifier = Modifier.padding(top = Space.item))
            }
            item {
                Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                    Title(txt(R.string.review), 22, modifier = Modifier.weight(1f).semantics { heading() })
                    if (misses.isNotEmpty()) MistakeFilter(misses.size, missedOnly) { missedOnly = !missedOnly }
                }
            }
            items(indices, key = { it }) { index ->
                ReviewCard(index + 1, result.questions[index], result, Modifier.animateItem())
            }
            if (result.players > 1) item { RoundComparison(result) }
            item {
                TextButton(onClick = game::home, modifier = Modifier.fillMaxWidth(), enabled = !game.busy) {
                    HomeIcon(HomeSymbol.Play, 20, Accent)
                    Spacer(Modifier.width(Space.tight))
                    Title(txt(R.string.go_home), 17, Accent, style = QuizType.action)
                }
            }
        }
        RoundActions(game, result)
    }
}

@Composable
private fun PersonalBest() {
    Row(Modifier.background(SelectedTab, CircleShape)
        .padding(horizontal = Space.item, vertical = Space.tight),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.micro)) {
        Canvas(Modifier.size(18.dp)) {
            val center = Offset(size.width / 2f, size.height * .37f)
            val width = size.width * .09f
            drawCircle(Accent, size.width * .30f, center, style = Stroke(width))
            for (side in listOf(-1, 1)) {
                drawLine(Accent, center + Offset(side * size.width * .15f, size.height * .26f),
                    center + Offset(side * size.width * .19f, size.height * .53f), width, StrokeCap.Round)
                drawLine(Accent, center + Offset(side * size.width * .19f, size.height * .53f),
                    center + Offset(0f, size.height * .43f), width, StrokeCap.Round)
            }
        }
        Title(txt(R.string.personal_best), 15, Accent, style = QuizType.label)
    }
}

@Composable
private fun RoundHero(result: PoolResult, score: Int) {
    val subject = topicName(result.category ?: MIXED)
    val compact = compactWidth()
    val won = result.rank == 1 && result.players > 1 || result.score == result.questions.size
    val size = if (compact) 68 else 90
    Row(Modifier.fillMaxWidth().featurePanel(trailingArt = size.dp).padding(Space.panel),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            Title(if (result.daily) subject else txt(R.string.topic_round, subject, result.number), 16, style = QuizType.label)
            Row(Modifier.clearAndSetSemantics {
                contentDescription = txt(R.string.score_of, result.score, result.questions.size)
            }, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                Title("$score", if (compact) 40 else 48, style = QuizType.score,
                    modifier = Modifier.alignByBaseline())
                Title(txt(R.string.of_correct, result.questions.size), if (compact) 20 else 23,
                    modifier = Modifier.alignByBaseline())
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.micro)) {
                HomeIcon(HomeSymbol.Timer, 17)
                val time = seconds(result.timeMs)
                Title(if (result.players > 1) txt(R.string.rank_time, time, result.rank, result.players) else time,
                    15, style = QuizType.label)
            }
        }
        if (won) Celebration { Owl(size.dp, mood = "cheer") } else Prize(size)
    }
}

@Composable
private fun MistakeFilter(count: Int, active: Boolean, toggle: () -> Unit) {
    val tint = if (active) Color.White else Accent
    Row(Modifier.tilePress(toggle)
        .semantics {
            selected = active
            onClick(label = if (active) txt(R.string.show_all_answers) else txt(R.string.missed_only), action = null)
        }
        .padding(vertical = Space.micro)
        .background(if (active) Accent else SelectedTab, CircleShape)
        .padding(horizontal = Space.item, vertical = Space.tight),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        if (active) Icon(Icons.Rounded.Check, null, Modifier.size(18.dp), tint)
        else Canvas(Modifier.size(18.dp)) {
            for (i in 0..2) {
                val edge = size.width * (.07f + i * .143f)
                val y = size.height * (.25f + i * .25f)
                drawLine(tint, Offset(edge, y), Offset(size.width - edge, y), 2.dp.toPx(), StrokeCap.Round)
            }
        }
        Title(txt(R.string.missed, count), 16, tint, style = QuizType.label)
    }
}

@Composable
private fun ReviewCard(number: Int, row: ResultRow, result: PoolResult, modifier: Modifier) {
    val category = row.category ?: result.category ?: row.topic ?: MIXED
    val hasDetails = row.hasDetails(result.players)
    var open by rememberSaveable { mutableStateOf(false) }
    val press = remember { IconPress() }
    val details = remember { BringIntoViewRequester() }
    // A card can re-enter composition while scrolling. Only an explicit tap
    // should reveal a note below the fold, never recycling or rotation.
    var reveal by remember { mutableStateOf(false) }
    if (reveal && open) LaunchedEffect(Unit) {
        withFrameNanos { }
        details.bringIntoView()
        reveal = false
    }
    val toggle = if (!hasDetails) Modifier else Modifier
        .semantics { stateDescription = if (open) txt(R.string.details_visible) else txt(R.string.details_hidden) }
        .clickable(role = Role.Button, onClickLabel = if (open) txt(R.string.hide_details) else txt(R.string.show_details)) {
            press.play()
            open = !open
            reveal = open
        }
    Column(modifier.fillMaxWidth().surfaceFace(Color.White, RoundedCornerShape(22.dp))
        .animateContentSize(tween(225))) {
        Column(Modifier.fillMaxWidth().then(toggle).padding(Space.group),
            verticalArrangement = Arrangement.spacedBy(Space.tight)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                TopicIcon(category, 28, press.progress())
                Title("$number · ${topicName(category)}", 15, Muted, style = QuizType.label,
                    modifier = Modifier.weight(1f).clearAndSetSemantics { contentDescription = txt(R.string.question_category, number, topicName(category)) })
                row.time?.let { time ->
                    Row(verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(Space.micro)) {
                        HomeIcon(HomeSymbol.Timer, 16, Muted)
                        Title(time, 15, Muted, style = QuizType.label, modifier = Modifier.clearAndSetSemantics {
                            contentDescription = txt(R.string.response_time, time)
                        })
                    }
                }
                if (hasDetails) {
                    val angle by animateFloatAsState(if (open) 180f else 0f, tween(200), label = "Detaljer")
                    Icon(Icons.Rounded.KeyboardArrowDown, null, Modifier.size(20.dp).rotate(angle), Accent)
                }
            }
            Title(row.question, 19, style = QuizType.question)
            row.mistake?.let { ReviewAnswer(it, AnswerMark.Wrong, if (row.yourAnswer == null) it else txt(R.string.your_answer, it)) }
            ReviewAnswer(row.correctAnswer, AnswerMark.Right, txt(R.string.correct_answer, row.correctAnswer))
        }
        if (open) ReviewDetails(row, result.players, Modifier.bringIntoViewRequester(details))
    }
}

@Composable
private fun ReviewAnswer(text: String, mark: AnswerMark, spoken: String) {
    Row(Modifier.clearAndSetSemantics { contentDescription = spoken },
        horizontalArrangement = Arrangement.spacedBy(Space.tight), verticalAlignment = Alignment.CenterVertically) {
        AnswerBadge(0, mark, size = 22, animate = false)
        Title(text, 17, if (mark == AnswerMark.Right) Good else ErrorText, style = QuizType.choice)
    }
}

@Composable
private fun ReviewDetails(row: ResultRow, players: Int, modifier: Modifier) {
    Column(modifier.fillMaxWidth().padding(horizontal = Space.group).padding(bottom = Space.item),
        verticalArrangement = Arrangement.spacedBy(Space.tight)) {
        HorizontalDivider(color = Edge)
        row.note?.let { Copy(it, Ink) }
        if (players > 1) Row(verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
            HomeIcon(HomeSymbol.Friends, 18, Muted)
            Title(txt(R.string.correct_share, shareOf(row.correctShare)), 15, Muted, style = QuizType.label)
        }
        row.link?.let { source ->
            val links = LocalUriHandler.current
            TextButton(onClick = { links.openUri(source.url) }, contentPadding = PaddingValues(0.dp)) {
                Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, Modifier.size(18.dp).rotate(-45f), tint = Accent)
                Spacer(Modifier.width(Space.tight))
                Text(source.title.ifBlank { txt(R.string.open_source) }, color = Accent, style = QuizType.label,
                    textDecoration = TextDecoration.Underline)
            }
        }
    }
}

@Composable
private fun RoundComparison(result: PoolResult) {
    val highest = result.distribution.maxOrNull()?.coerceAtLeast(1) ?: 1
    Tile(padding = Space.group) {
        Title(txt(R.string.all_results), 21, modifier = Modifier.semantics { heading() })
        result.percentile?.let { Copy(txt(R.string.percentile, it.roundToInt()), Ink) }
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.spacedBy(Space.micro)) {
            result.distribution.forEachIndexed { score, count ->
                val mine = score == result.score
                Column(Modifier.weight(1f).clearAndSetSemantics {
                    contentDescription = (if (count == 1) txt(R.string.single_player_result, score) else txt(R.string.distribution, score, count)) + if (mine) txt(R.string.your_result) else ""
                }, horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                    if (count > 0) FitText("$count", Modifier.fillMaxWidth().height(20.dp), 13, if (mine) Accent else Muted)
                    Box(Modifier.fillMaxWidth().height((4f + 70f * count / highest).dp)
                        .background(if (mine) Accent else if (count == 0) Mist else Mint, CircleShape))
                    FitText("$score", Modifier.fillMaxWidth().height(22.dp), 14, if (mine) Accent else Muted)
                }
            }
        }
        Copy(txt(R.string.total_correct), size = 14)
    }
}

@Composable
private fun RoundActions(game: Game, result: PoolResult) {
    val small = compactWidth() || LocalDensity.current.fontScale > 1.15f
    Row(Modifier.fillMaxWidth().background(CanvasColor)
        .padding(horizontal = pageInset(), vertical = Space.tight),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
        Box(Modifier.weight(1f).tilePress(game::browse, !game.busy)
            .surfaceFace(Color.White, CircleShape).heightIn(min = 54.dp), Alignment.Center) {
            Title(txt(R.string.change_topic), 17, centered = true, style = QuizType.action)
        }
        Row(Modifier.weight(if (result.daily) 1.25f else 1f)
            .tilePress({ game.plan(result.category) }, !game.busy)
            .background(Ink, CircleShape).heightIn(min = 54.dp).padding(horizontal = Space.tight),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
            Title(if (result.daily) txt(R.string.go_play_everyone) else txt(R.string.play_again), 17, Color.White, centered = true,
                style = QuizType.action, modifier = Modifier.weight(1f, fill = false))
            if (!small) {
                Spacer(Modifier.width(Space.tight))
                Icon(if (result.daily) Icons.AutoMirrored.Rounded.ArrowForward else Icons.Rounded.Refresh,
                    null, Modifier.size(20.dp), Color.White)
            }
        }
    }
}
