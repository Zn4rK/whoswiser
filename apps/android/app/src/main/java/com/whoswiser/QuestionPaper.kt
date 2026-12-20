package com.whoswiser

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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

/** Draw behind the moving title without clipping its larger starting position. */
internal fun Modifier.questionPaper(category: String, intro: State<TopicIntro>, compact: Boolean = false): Modifier =
    drawWithCache {
        val tint = topicPaper(category)
        // Centre the stroke inside the available bounds, like a normal tile.
        val line = EdgeWidth.toPx()
        val w = (size.width - line).coerceAtLeast(0f)
        val h = (size.height - line).coerceAtLeast(0f)
        val radius = minOf((if (compact) ShapeSize.field else ShapeSize.panel).dp.toPx(), h / 3, w / 4)
        val fold = radius * 1.15f
        val sheet = Path().apply {
            moveTo(radius, 0f)
            lineTo(w - fold, 0f)
            lineTo(w, fold)
            lineTo(w, h - radius)
            quadraticTo(w, h, w - radius, h)
            lineTo(radius, h)
            quadraticTo(0f, h, 0f, h - radius)
            lineTo(0f, radius)
            quadraticTo(0f, 0f, radius, 0f)
            close()
        }
        val corner = Path().apply {
            moveTo(w - fold, 0f)
            lineTo(w - fold, fold * .62f)
            quadraticTo(w - fold, fold, w - fold * .62f, fold)
            lineTo(w, fold)
            close()
        }
        val outline = Stroke(line, join = StrokeJoin.Round)
        onDrawBehind {
            val opacity = intro.value.reveal()
            translate(line / 2f, line / 2f) {
                drawPath(sheet, tint, alpha = opacity)
                drawPath(corner, Ink, alpha = .105f * opacity)
                drawPath(sheet, TintedEdge, alpha = opacity, style = outline)
            }
        }
    }

@Composable
private fun CardStack() {
    Canvas(Modifier.size(27.dp)) {
        val unit = size.width / 28f
        scale(unit, unit, Offset.Zero) {
            val middle = Offset(14f, 14f)
            val dimensions = Size(16f, 21f)
            val corner = CornerRadius(4f)
            rotate(-17f, middle) {
                drawRoundRect(Grape, Offset(3f, 3f), dimensions, corner)
            }
            rotate(9f, middle) {
                drawRoundRect(Ivory, Offset(9f, 4f), dimensions, corner, style = Stroke(3f))
                drawRoundRect(Grape, Offset(9f, 4f), dimensions, corner)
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

internal fun questionLabel(current: Int, total: Int) = "Fråga $current av $total"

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
    Box(Modifier.size(48.dp).clearAndSetSemantics { contentDescription = "$seconds sekunder kvar" },
        contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val width = 4.dp.toPx()
            val inset = width / 2f
            val radius = size.minDimension / 2f - inset
            val left = remaining()
            val fraction = (left.toFloat() / limit.coerceAtLeast(1L)).coerceIn(0f, 1f)
            drawCircle(Color.White)
            drawCircle(Edge, radius, style = Stroke(width))
            drawArc(if (left <= 5_000L) Color(0xFFB62D48) else Grape, -90f, fraction * 360f, false,
                Offset(inset, inset), Size(radius * 2f, radius * 2f), style = Stroke(width, cap = StrokeCap.Round))
        }
        FitText(seconds.toString(), Modifier.size(32.dp), 19, style = QuizType.number)
    }
}

@Composable
internal fun Verdict(text: String, color: Color) {
    FitText(text, Modifier.widthIn(max = 90.dp).height(42.dp)
        .surfaceFace(color, RoundedCornerShape(ShapeSize.action.dp)).padding(horizontal = Space.tight, vertical = Space.micro), 16)
}
