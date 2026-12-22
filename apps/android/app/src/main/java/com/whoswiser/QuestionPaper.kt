package com.whoswiser

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.*

/** Keep the brightest part of the panel behind the illustration. */
private fun rays(size: Size, origin: Offset) = Path().apply {
    val radius = size.maxDimension + (origin - size.center).getDistance()
    fun point(turn: Double) {
        val angle = 2 * PI * turn
        lineTo(origin.x + radius * cos(angle).toFloat(), origin.y + radius * sin(angle).toFloat())
    }
    repeat(16) {
        moveTo(origin.x, origin.y)
        point((it + .25) / 16)
        point((it + .75) / 16)
        close()
    }
}

/** Clip just the painted background so the moving subject can begin outside the panel. */
internal fun Modifier.featurePanel(
    color: Color = Apricot, radius: Dp = ShapeSize.panel.dp, intro: State<TopicIntro>? = null,
    artCenter: Float = .5f, leadingArt: Boolean = false, trailingArt: Dp? = null,
) = drawWithCache {
    val r = minOf(radius.toPx(), size.height / 2f, size.width / 2f)
    val panel = Path().apply { addRoundRect(RoundRect(Rect(Offset.Zero, size), CornerRadius(r))) }
    val source = when {
        trailingArt != null -> Offset(size.width - (Space.panel + trailingArt / 2).toPx(), size.height / 2f)
        leadingArt -> Offset((Space.panel + 36.dp).toPx(), size.height / 2f)
        intro != null -> Offset(size.width * .88f, size.height)
        else -> Offset(size.width * artCenter, size.height / 2f)
    }
    // Only the golden headline and podium use rays. Keep the question paper quiet.
    val beams = if (color == Apricot) rays(size, source) else null
    val gleam = Brush.radialGradient(listOf(Color.White.copy(alpha = .24f), Color.White.copy(alpha = 0f)),
        center = source, radius = size.maxDimension * .73f)
    val (light, deep, relief) = when (color) {
        Lavender -> Triple(Color(0xFFF1E3FF), Color(0xFFD5B3FB), Color(0xFFAD83D6))
        Butter -> Triple(Color(0xFFFFF8E1), Color(0xFFFFEBB4), Color(0xFFEACD85))
        Pink -> Triple(Color(0xFFFFE7DE), Color(0xFFF6C6C1), Color(0xFFDBA6A1))
        Mint -> Triple(Color(0xFFDFF3EE), Color(0xFFADDBD6), Color(0xFF82BCB5))
        else -> Triple(Color(0xFFFFE896), Color(0xFFFFB958), Color(0xFFDF8B37))
    }
    val face = Brush.linearGradient(listOf(light, deep))
    val lip = if (color == Butter) 2.dp.toPx() else 3.dp.toPx()
    val highlight = Stroke(3.dp.toPx())
    onDrawBehind {
        val visible = intro?.value?.reveal() ?: 1f
        if (visible <= 0f) return@onDrawBehind
        translate(top = lip) { drawPath(panel, relief, alpha = visible) }
        drawPath(panel, face, alpha = visible)
        clipPath(panel) {
            if (beams != null) drawPath(beams, gleam, alpha = visible)
            else if (color != Butter) drawPath(panel, gleam, alpha = visible)
            drawPath(panel, Color.White, alpha = .45f * visible, style = highlight)
        }
    }
}

internal fun Modifier.questionPanel(intro: State<TopicIntro>, compact: Boolean = false) =
    featurePanel(color = Butter, radius = (if (compact) ShapeSize.field else ShapeSize.panel).dp, intro = intro)

@Composable
private fun CardStack() {
    Canvas(Modifier.size(27.dp)) {
        val unit = size.width / 28f
        scale(unit, unit, Offset.Zero) {
            val middle = Offset(14f, 14f)
            val dimensions = Size(16f, 21f)
            val corner = CornerRadius(4f)
            rotate(-17f, middle) {
                drawRoundRect(Accent, Offset(3f, 3f), dimensions, corner)
            }
            rotate(9f, middle) {
                drawRoundRect(CanvasColor, Offset(9f, 4f), dimensions, corner, style = Stroke(3f))
                drawRoundRect(Accent, Offset(9f, 4f), dimensions, corner)
                drawPath(Path().apply {
                    moveTo(17f, 9f)
                    lineTo(18.6f, 13f)
                    lineTo(22f, 14.5f)
                    lineTo(18.6f, 16f)
                    lineTo(17f, 20f)
                    lineTo(15.4f, 16f)
                    lineTo(12f, 14.5f)
                    lineTo(15.4f, 13f)
                    close()
                }, Color.White)
            }
        }
    }
}

internal fun questionLabel(current: Int, total: Int) = txt(R.string.question_number, current, total)

@Composable
private fun QuestionCount(current: Int, total: Int) {
    // Limit only the compact scoreboard. Narration retains the full question label.
    val density = LocalDensity.current
    fun size(sp: Int) = with(density) { minOf(sp.sp.toPx(), sp.dp.toPx() * 1.15f).toSp() }
    Row(Modifier.clearAndSetSemantics { contentDescription = questionLabel(current, total) },
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        CardStack()
        Text(current.toString(), Modifier.alignByBaseline(), fontSize = size(26), color = Ink, style = QuizType.number)
        Text("/", Modifier.alignByBaseline(), fontSize = size(18), color = Muted, style = QuizType.body)
        Text(total.toString(), Modifier.alignByBaseline(), fontSize = size(18), color = Muted, style = QuizType.total)
    }
}

/** Equal space either side of the counter keeps it centred from countdown through verdict. */
@Composable
internal fun QuestionHeader(
    current: Int, total: Int, close: () -> Unit, closeLabel: String,
    leading: @Composable RowScope.() -> Unit = {}, timer: @Composable () -> Unit,
) {
    Row(Modifier.fillMaxWidth().height(48.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = close, modifier = Modifier.surfaceFace(Color.White, CircleShape)) {
                Icon(Icons.Rounded.Close, closeLabel, tint = Ink)
            }
            leading()
        }
        QuestionCount(current, total)
        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) { timer() }
    }
}

internal fun secondsLeft(remaining: Long) = (remaining.coerceAtLeast(0L) + 999L) / 1000L

/** Only the canvas observes every tick. The number changes once per second. */
@Composable
internal fun Countdown(limit: Long, remaining: () -> Long) {
    val seconds by remember(limit, remaining) { derivedStateOf { secondsLeft(remaining().coerceAtMost(limit)) } }
    Box(Modifier.size(48.dp).clearAndSetSemantics { contentDescription = if (seconds == 1L) txt(R.string.second_left) else txt(R.string.seconds_left, seconds) },
        contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val width = 4.dp.toPx()
            val inset = width / 2f
            val radius = size.minDimension / 2f - inset
            val left = remaining()
            val fraction = (left.toFloat() / limit.coerceAtLeast(1L)).coerceIn(0f, 1f)
            drawCircle(Color.White)
            drawCircle(Edge, radius, style = Stroke(width))
            drawArc(if (left <= 5_000L) Color(0xFFB62D48) else Accent, -90f, fraction * 360f, false,
                Offset(inset, inset), Size(radius * 2f, radius * 2f), style = Stroke(width, cap = StrokeCap.Round))
        }
        if (seconds in 1L..5L && android.animation.ValueAnimator.areAnimatorsEnabled()) {
            Owl(35.dp, Modifier.align(Alignment.CenterStart).offset(x = (-35).dp), mood = "worry")
        }
        FitText(seconds.toString(), Modifier.size(32.dp), 19, style = QuizType.number)
    }
}

internal fun verdictText(color: Color) = when (color) {
    CorrectTint -> Good
    ErrorTint -> ErrorText
    else -> Ink
}

@Composable
internal fun Verdict(text: String, color: Color) {
    FitText(text, Modifier.widthIn(max = 90.dp).height(42.dp)
        .surfaceFace(color, RoundedCornerShape(ShapeSize.action.dp)).padding(horizontal = Space.tight, vertical = Space.micro), 16, verdictText(color))
}
