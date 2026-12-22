package com.whoswiser

import android.animation.ValueAnimator
import android.os.Build
import android.os.SystemClock
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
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
    QuestionHeader(q.index + 1, q.total, game::back, txt(R.string.close_question)) {
        when {
            answer?.timedOut == true -> Verdict(txt(R.string.times_up), Butter)
            answer != null -> Box(Modifier.onGloballyPositioned(points::verdict)) {
                PersonalVerdict(answer.correct, streak = receipt?.count ?: 0)
            }
            page.locked && page.choice == null -> Verdict(txt(R.string.times_up), Butter)
            page.locked -> Verdict(if (game.busy) txt(R.string.answer_selected) else txt(R.string.paused), Mist)
            else -> Box(Modifier.graphicsLayer { alpha = intro.value.reveal() }) {
                Countdown(q.timeLimitMs) { q.timeLimitMs - elapsed.coerceAtLeast(0) }
            }
        }
    }

    // The button gives a light tap when a choice is locked. The final effect fires only once,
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

    // Keep feedback attached to the original question even when stats arrive later.
    val waiting by remember(page.start) { derivedStateOf { elapsed < 0 } }
    val conceal = if (waiting) Modifier.clearAndSetSemantics { } else Modifier
    Column(Modifier.fillMaxWidth().questionPanel(intro, compact).padding(if (compact) Space.group else Space.panel),
        verticalArrangement = Arrangement.spacedBy(gap)) {
        MovingTopic(q, intro, originTop = 100.dp, pick = page.pick)
        Title(q.question, if (compact) 22 else questionSize(q.question), modifier = Modifier.fillMaxWidth().then(conceal).reveal(intro),
            style = QuizType.question)
        QuestionFeedback(answer?.feedback(), gap)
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
            val opponentPicked = answer?.opponent?.choice == index
            val dim = answer != null && !selected && !right && !opponentPicked
            val emphasis = animateFloatAsState(if (dim) .7f else 1f, tween(100), label = "Answer emphasis")
            val spoken = if (opponentPicked) Modifier.semantics(mergeDescendants = true) {
                stateDescription = txt(R.string.opponent_choice, page.opponent ?: txt(R.string.the_opponent))
            } else Modifier
            Box(Modifier.reveal(intro, index).graphicsLayer { alpha = emphasis.value }.then(spoken)) {
                Option(index, text, mark, celebrate = selected && right, slim = compact,
                    points = points.takeIf { selected && right },
                    trailing = {
                        // Reserve the same width before reveal so multiline answers stay put.
                        if (page.opponent != null) {
                            if (opponentPicked) Avatar(page.opponent, size = 30)
                            else Spacer(Modifier.size(30.dp))
                        }
                    },
                    action = if (waiting || page.locked) null else ({ game.answer(page, index) }))
            }
        }
    }
    if (answer != null) {
        val opponent = answer.opponent?.let { other ->
            val name = page.opponent ?: txt(R.string.the_opponent)
            other.choice?.let { txt(R.string.opponent_answer, name, 'A' + it, q.options[it]) } ?: txt(R.string.opponent_missed, name)
        }
        val stats = answer.stats
        val share = stats?.let { data ->
            data.correctShare?.let { txt(R.string.correct_share, shareOf(it)) } ?: txt(R.string.no_stats)
        }
        AnswerFacts(answer.source, difficultyLabel(stats?.difficulty), share, opponent)
    } else if (page.locked && !game.busy) {
        CTA(txt(R.string.answer_again)) { game.answer(page, page.choice) }
    }
}

/** A personal reaction only. The owl shares the verdict's slot, never the answer grid. */
@Composable
internal fun PersonalVerdict(correct: Boolean, showPoint: Boolean = false, streak: Int = 0) {
    val label = when {
        !correct -> txt(if (showPoint) R.string.wrong else R.string.incorrect)
        showPoint -> txt(R.string.correct_point)
        else -> txt(R.string.right)
    }
    val tint = if (correct) CorrectTint else ErrorTint
    // Keep room for the centred question counter on narrow phones and at large text sizes.
    if (!showPoint && compactWidth()) {
        Verdict(label, tint)
        return
    }
    Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, contentAlignment = Alignment.CenterStart) {
        val pill = Modifier.padding(start = Space.group).background(tint, CircleShape)
            .padding(start = 30.dp, end = Space.item, top = Space.tight, bottom = Space.tight)
        if (showPoint) Title(label, 15, verdictText(tint), style = QuizType.action, modifier = pill)
        else FitText(label, Modifier.widthIn(max = 132.dp).height(38.dp).then(pill),
            15, verdictText(tint), style = QuizType.action)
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

/** Scrollable parents defer PressInteraction. Observe contact immediately, leaving
 * cancellation, accessibility and the decision to submit entirely to clickable. */
@Composable
private fun Modifier.answerButton(mark: AnswerMark, action: (() -> Unit)?): Modifier {
    val motion = ValueAnimator.areAnimatorsEnabled()
    val release = remember { Animatable(1f) }
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    var held by remember { mutableStateOf(false) }
    val touch = if (action == null) Modifier else Modifier
        .pointerInput(Unit) {
            awaitEachGesture {
                awaitFirstDown(requireUnconsumed = false)
                held = true
                try { waitForUpOrCancellation() } finally { held = false }
            }
        }
        .clickable(remember { MutableInteractionSource() }, indication = null, role = Role.Button) {
            // Even a tap shorter than one frame gets a visible release. Never gate the request on it.
            if (motion) scope.launch(start = CoroutineStart.UNDISPATCHED) {
                release.snapTo(.97f)
                release.animateTo(1f, spring(dampingRatio = .62f, stiffness = 710f))
            }
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            action()
        }
    val selection = if (mark == AnswerMark.Locked) Modifier.semantics(mergeDescendants = true) {
        selected = true
    } else Modifier
    return heightIn(min = 48.dp).then(touch).then(selection).graphicsLayer {
        scaleX = if (!motion) 1f else if (held) .97f else release.value
        scaleY = scaleX
        alpha = if (!motion && held) .85f else 1f
    }
}

@Composable
internal fun Option(
    index: Int, text: String, mark: AnswerMark, voters: List<AnswerVoter> = emptyList(),
    celebrate: Boolean = false, compact: Boolean = false, reserveNames: Boolean = false, slim: Boolean = false,
    points: PointAnchors? = null, trailing: @Composable () -> Unit = {}, action: (() -> Unit)? = null,
) {
    val inset = if (compact || reserveNames || slim) Space.tight else Space.item
    Box(Modifier.fillMaxWidth().answerButton(mark, action)
        .answerFace(mark, RoundedCornerShape(ShapeSize.action.dp)).padding(inset)) {
        // A single row of names fits without shifting the other answers down on reveal.
        Row(Modifier.heightIn(min = if (reserveNames) 50.dp else if (compact) 32.dp else 40.dp),
            horizontalArrangement = Arrangement.spacedBy(if (compact) Space.tight else Space.item),
            verticalAlignment = Alignment.CenterVertically) {
            val diameter = if (compact) 30 else if (slim) 32 else 36
            Box(if (points != null) Modifier.onGloballyPositioned(points::answer) else Modifier) {
                AnswerBadge(index, mark, diameter)
                if (celebrate) AnswerGlints(diameter)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                if (compact) FitText(text, Modifier.fillMaxWidth().heightIn(max = 48.dp),
                    maxSize = 18, align = androidx.compose.ui.text.style.TextAlign.Start, style = QuizType.choice)
                else Title(text, if (slim) 17 else 18, style = QuizType.choice)
                if (voters.isNotEmpty()) VoterPills(voters, onColor = mark != AnswerMark.None)
            }
            trailing()
        }
    }
}
