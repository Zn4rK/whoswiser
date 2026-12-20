package com.whoswiser

import android.os.Build
import androidx.compose.animation.animateColorAsState
import android.os.SystemClock
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.*
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

@Composable
fun Play(game: Game, page: Screen.Play) {
    val q = page.question
    val answer = page.answer
    val haptic = LocalHapticFeedback.current
    val intro = rememberIntro(page.start, page.pick)
    var elapsed by remember(page.start) { mutableLongStateOf(SystemClock.elapsedRealtime() - page.start) }
    LaunchedEffect(page.start, page.locked) {
        while (!page.locked) {
            elapsed = SystemClock.elapsedRealtime() - page.start
            if (elapsed >= q.timeLimitMs) {
                game.answer(page, null)
                break
            }
            delay(if (elapsed < 0) -elapsed else minOf(65L, q.timeLimitMs - elapsed))
        }
    }
    QuestionHeader(q.index + 1, q.total, game::back, "Stäng frågan") {
        when {
            answer != null -> Verdict(when {
                answer.correct -> "Rätt!"
                answer.timedOut -> "Tiden är ute"
                else -> "Fel svar"
            }, if (answer.correct) Mint else Coral)
            page.locked -> Verdict(if (game.busy) "Skickar …" else "Paus", Sun)
            else -> Box(Modifier.graphicsLayer { alpha = intro.value.reveal() }) {
                Countdown(q.timeLimitMs) { q.timeLimitMs - elapsed.coerceAtLeast(0) }
            }
        }
    }

    // Tile gives a light tap when a choice is locked. The final effect fires only once,
    // even if statistics arrive later or the player rotates the screen.
    var felt by rememberSaveable(page.start) { mutableStateOf(false) }
    if (answer != null && !felt) LaunchedEffect(answer.questionId) {
        felt = true
        haptic.performHapticFeedback(when {
            Build.VERSION.SDK_INT < 30 -> if (answer.correct) HapticFeedbackType.VirtualKey else HapticFeedbackType.LongPress
            answer.correct -> HapticFeedbackType.Confirm
            else -> HapticFeedbackType.Reject
        })
    }

    // The title, question and choices keep the same layout through the verdict.
    val waiting by remember(page.start) { derivedStateOf { elapsed < 0 } }
    val conceal = if (waiting) Modifier.clearAndSetSemantics { } else Modifier
    Column(Modifier.fillMaxWidth().questionPaper(q.category, intro).padding(Space.panel),
        verticalArrangement = Arrangement.spacedBy(Space.item)) {
        MovingTopic(q, intro, originTop = 100.dp, pick = page.pick)
        Title(q.question, questionSize(q.question), modifier = Modifier.fillMaxWidth().then(conceal).reveal(intro),
            style = QuizType.question)
    }
    Column(conceal, verticalArrangement = Arrangement.spacedBy(Space.item)) {
        q.options.forEachIndexed { index, text ->
            val selected = page.choice == index
            val right = answer?.correctChoice == index
            val color = when {
                right -> Mint
                selected -> if (answer == null) Sun else Coral
                else -> Color.White
            }
            val mark = when {
                right -> AnswerMark.Right
                selected && answer != null -> AnswerMark.Wrong
                selected -> AnswerMark.Locked
                else -> AnswerMark.None
            }
            Box(Modifier.reveal(intro, index)) {
                Option(index, text, color, mark, celebrate = selected && right,
                    action = if (waiting || page.locked) null else ({ game.answer(page, index) }))
            }
        }
    }
    if (answer != null) {
        val label = when {
            !answer.done -> "Nästa fråga"
            page.route.startsWith("duels/") -> "Till duellen"
            else -> "Visa resultat"
        }
        CTA(if (game.busy) "Hämtar …" else label, enabled = !game.busy) { game.next(page) }
        if (!answer.timedOut) Copy("Din svarstid · ${seconds(answer.elapsedMs)}", size = 14)
        answer.opponent?.let { other ->
            val name = page.opponent ?: "Motståndaren"
            Copy(other.choice?.let { "$name valde ${'A' + it} · ${q.options[it]}" } ?: "$name hann inte svara.", size = 14)
        }
        answer.explanation?.let {
            Tile(Modifier.arrive(), color = Lilac, radius = ShapeSize.action, padding = Space.group) {
                Copy(it, Ink)
            }
        }
        answer.stats?.let { stats ->
            val level = when (stats.difficulty) { "easy" -> "Lätt"; "hard" -> "Svår"; else -> "Medel" }
            val share = stats.correctShare?.let { "${shareOf(it)} svarade rätt" } ?: "För få svar för statistik"
            Copy("$level  ·  $share", size = 14)
        }
        val links = LocalUriHandler.current
        answer.source?.let { source ->
            if (source.url.startsWith("https://")) TextButton(onClick = { links.openUri(source.url) }) {
                Text("Källa · ${source.title}")
            }
        }
        var reporting by remember { mutableStateOf(false) }
        TextButton(onClick = { reporting = true }, enabled = !page.reported) {
            Text(if (page.reported) "Rapporterad" else "Rapportera fråga")
        }
        if (reporting) ReportDialog({ reporting = false }) { reason, note ->
            reporting = false
            game.report(page, reason, note)
        }
    } else if (page.locked && !game.busy) {
        CTA("Skicka svaret igen") { game.answer(page, page.choice) }
    }
}

@Composable
internal fun Option(
    index: Int, text: String, color: Color, mark: AnswerMark, voters: List<AnswerVoter> = emptyList(),
    celebrate: Boolean = false, compact: Boolean = false, reserveNames: Boolean = false, action: (() -> Unit)? = null,
) {
    // Change the icon immediately. Only the background eases into the verdict.
    val fill by animateColorAsState(color, if (mark == AnswerMark.Locked) snap() else tween(105), label = "Svar")
    Tile(color = fill, action = action, radius = ShapeSize.action, padding = if (compact || reserveNames) Space.tight else Space.item) {
        // A single row of names fits without shifting the other answers down on reveal.
        Row(Modifier.heightIn(min = if (reserveNames) 50.dp else if (compact) 32.dp else 40.dp),
            horizontalArrangement = Arrangement.spacedBy(if (compact) Space.tight else Space.item),
            verticalAlignment = Alignment.CenterVertically) {
            val badge = if (color == Color.White) palette[index] else Color.White
            val diameter = if (compact) 30 else 36
            if (celebrate) Celebration { AnswerBadge(index, badge, mark, diameter) }
            else AnswerBadge(index, badge, mark, diameter)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                if (compact) FitText(text, Modifier.fillMaxWidth().heightIn(max = Space.screen * 2),
                    maxSize = 18, align = androidx.compose.ui.text.style.TextAlign.Start, style = QuizType.choice)
                else Title(text, style = QuizType.choice)
                if (voters.isNotEmpty()) VoterPills(voters, onColor = color != Color.White)
            }
        }
    }
}

@Composable
private fun ReportDialog(close: () -> Unit, send: (String, String) -> Unit) {
    val reasons = mapOf("wrong_answer" to "Fel facit", "multiple_correct" to "Flera rätta svar",
        "outdated" to "Inaktuell", "unclear" to "Otydlig", "typo" to "Skrivfel")
    var selected by remember { mutableStateOf("wrong_answer") }
    var note by remember { mutableStateOf("") }
    AlertDialog(onDismissRequest = close, title = { Title("Rapportera fråga", 22) }, text = {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            reasons.forEach { (key, text) ->
                Row(Modifier.fillMaxWidth().clickable { selected = key }, verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(selected == key, { selected = key })
                    Copy(text, Ink)
                }
            }
            OutlinedTextField(note, { if (it.length <= 280) note = it }, label = { Text("Kommentar (valfritt)") },
                shape = RoundedCornerShape(ShapeSize.field.dp), maxLines = 4)
        }
    }, confirmButton = { TextButton({ send(selected, note) }) { Text("Skicka") } },
        dismissButton = { TextButton(close) { Text("Avbryt") } })
}
