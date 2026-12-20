package com.whoswiser

import android.animation.ValueAnimator
import android.os.Build
import android.os.SystemClock
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.graphics.*
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlin.math.PI
import kotlin.math.sin

@Composable
internal fun Play(game: Game, page: Screen.Play, points: PointAnchors, receipt: AnswerRuns.Receipt?) {
    val q = page.question
    val answer = page.answer
    val haptic = LocalHapticFeedback.current
    val soundContext = androidx.compose.ui.platform.LocalContext.current.applicationContext
    val intro = rememberIntro(page.start, page.pick)
    val compact = LocalConfiguration.current.screenHeightDp < 730 || LocalDensity.current.fontScale > 1.15f
    val gap = if (compact) Space.tight else Space.item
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
            answer?.timedOut == true -> Verdict("Tiden är ute", Butter)
            answer != null -> Box(Modifier.onGloballyPositioned(points::verdict)) {
                PersonalVerdict(answer.correct, streak = receipt?.count ?: 0)
            }
            page.locked -> Verdict(if (game.busy) "Skickar …" else "Paus", Sun)
            else -> Box(Modifier.graphicsLayer { alpha = intro.value.reveal() }) {
                Countdown(q.timeLimitMs) { q.timeLimitMs - elapsed.coerceAtLeast(0) }
            }
        }
    }

    // Tile gives a light tap when a choice is locked. The final effect fires only once,
    // even if statistics arrive later or the player rotates the screen.
    var felt by rememberSaveable(page.start) { mutableStateOf(false) }
    if (answer != null) LaunchedEffect(answer.questionId) {
        if (felt) return@LaunchedEffect
        felt = true
        haptic.performHapticFeedback(when {
            Build.VERSION.SDK_INT < 30 -> if (answer.correct) HapticFeedbackType.VirtualKey else HapticFeedbackType.LongPress
            answer.correct -> HapticFeedbackType.Confirm
            else -> HapticFeedbackType.Reject
        })
        if (!answer.timedOut) playVerdict(soundContext, answer.correct, (game.answerRuns[page.route]?.count ?: 0) >= 3)
    }

    // The title, question and choices keep the same layout through the verdict.
    val waiting by remember(page.start) { derivedStateOf { elapsed < 0 } }
    val conceal = if (waiting) Modifier.clearAndSetSemantics { } else Modifier
    Column(Modifier.fillMaxWidth().questionPanel(intro, compact).padding(if (compact) Space.group else Space.panel),
        verticalArrangement = Arrangement.spacedBy(gap)) {
        MovingTopic(q, intro, originTop = 100.dp, pick = page.pick)
        Title(q.question, questionSize(q.question), modifier = Modifier.fillMaxWidth().then(conceal).reveal(intro),
            style = QuizType.question)
    }
    Column(conceal, verticalArrangement = Arrangement.spacedBy(gap)) {
        q.options.forEachIndexed { index, text ->
            val selected = page.choice == index
            val right = answer?.correctChoice == index
            val mark = when {
                right -> AnswerMark.Right
                selected && answer != null -> AnswerMark.Wrong
                selected -> AnswerMark.Locked
                else -> AnswerMark.None
            }
            Box(Modifier.reveal(intro, index)) {
                Option(index, text, mark, celebrate = selected && right, slim = compact,
                    points = points.takeIf { selected && right },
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
        val opponent = answer.opponent?.let { other ->
            val name = page.opponent ?: "Motståndaren"
            other.choice?.let { "$name valde ${'A' + it} · ${q.options[it]}" } ?: "$name hann inte svara."
        }
        val stats = answer.stats
        val share = stats?.let { data ->
            data.correctShare?.let { "${shareOf(it)} svarade rätt" } ?: "För få svar för statistik"
        }
        AnswerFacts(
            answer.explanation, answer.source, difficultyLabel(stats?.difficulty), share,
            time = if (answer.timedOut) null else "Din svarstid · ${seconds(answer.elapsedMs)}",
            opponent = opponent,
        )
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

/** A personal reaction only. The owl shares the verdict's slot, never the answer grid. */
@Composable
internal fun PersonalVerdict(correct: Boolean, showPoint: Boolean = false, streak: Int = 0) {
    val label = if (!correct) "Fel svar" else if (showPoint) "Rätt! +1 poäng" else "Rätt!"
    val tint = if (correct) CorrectTint else ErrorTint
    // Keep room for the centred question counter on narrow phones and at large text sizes.
    if (!showPoint && compactWidth()) {
        Verdict(label, tint)
        return
    }
    Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, contentAlignment = Alignment.CenterStart) {
        Title(label, 15, verdictText(tint), style = QuizType.action, modifier = Modifier
            .padding(start = Space.group).background(tint, CircleShape)
            .padding(start = 30.dp, end = Space.item, top = Space.tight, bottom = Space.tight))
        Owl(42.dp, reaction = if (correct) AnswerMark.Right else AnswerMark.Wrong,
            mood = if (correct && streak >= 3) "cheer" else null)
    }
}

/** Three gold glints stay on the rim of the selected badge, clear of the option text. */
@Composable
private fun AnswerGlints(diameter: Int) {
    if (!ValueAnimator.areAnimatorsEnabled()) return
    var played by rememberSaveable { mutableStateOf(false) }
    val burst = remember { Animatable(if (played) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (!played) {
            played = true
            burst.animateTo(1f, tween(460, easing = LinearEasing))
        }
    }
    Box(Modifier.size(diameter.dp), contentAlignment = Alignment.Center) {
        repeat(3) { i ->
            Symbol(Emblem.Spark, if (i == 1) 13 else 10, Color(0xFFF9AC19), Modifier.graphicsLayer {
                val t = ((burst.value - i * .08f) / .84f).coerceIn(0f, 1f)
                val distance = diameter.dp.toPx() * (.67f - .3f * (1f - t) * (1f - t))
                translationX = distance * when (i) { 0 -> -.87f; 1 -> -.22f; else -> .76f }
                translationY = distance * when (i) { 0 -> -.5f; 1 -> -.98f; else -> -.65f }
                scaleX = sin(PI * t).toFloat()
                scaleY = scaleX
                rotationZ = 32f * t - 16f
            })
        }
    }
}

@Composable
internal fun Option(
    index: Int, text: String, mark: AnswerMark, voters: List<AnswerVoter> = emptyList(),
    celebrate: Boolean = false, compact: Boolean = false, reserveNames: Boolean = false, slim: Boolean = false,
    points: PointAnchors? = null, action: (() -> Unit)? = null,
) {
    val inset = if (compact || reserveNames || slim) Space.tight else Space.item
    Box(Modifier.fillMaxWidth().tilePress(action)
        .answerFace(mark, RoundedCornerShape(ShapeSize.action.dp)).padding(inset)) {
        // A single row of names fits without shifting the other answers down on reveal.
        Row(Modifier.heightIn(min = if (reserveNames) 50.dp else if (compact) 32.dp else 40.dp),
            horizontalArrangement = Arrangement.spacedBy(if (compact) Space.tight else Space.item),
            verticalAlignment = Alignment.CenterVertically) {
            val diameter = if (compact) 30 else 36
            Box(if (points != null) Modifier.onGloballyPositioned(points::answer) else Modifier) {
                AnswerBadge(index, mark, diameter)
                if (celebrate) AnswerGlints(diameter)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                if (compact) FitText(text, Modifier.fillMaxWidth().heightIn(max = 48.dp),
                    maxSize = 18, align = androidx.compose.ui.text.style.TextAlign.Start, style = QuizType.choice)
                else Title(text, style = QuizType.choice)
                if (voters.isNotEmpty()) VoterPills(voters, onColor = mark != AnswerMark.None)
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
