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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*

/** Stationery printed at the very edges. The central reading column stays plain. */
@Composable
internal fun PaperEdges() {
    Canvas(Modifier.fillMaxSize()) {
        val scale = minOf(1f, size.height / 590.dp.toPx()) * 1.dp.toPx()
        val inset = ((size.width - 540.dp.toPx()) / 4f).coerceIn(0f, 64.dp.toPx())
        fun stamp(x: Float, y: Float, angle: Float, draw: DrawScope.() -> Unit) {
            withTransform({
                translate(x, y)
                rotate(angle, Offset.Zero)
                scale(scale, scale, Offset.Zero)
            }, draw)
        }
        stamp(inset + 4.dp.toPx(), size.height * .215f, -21f) {
            val ink = Color(0xFFD8CCFF)
            val question = Path().apply {
                moveTo(-15f, -9f)
                cubicTo(-14f, -29f, 17f, -27f, 16f, -9f)
                cubicTo(15f, 2f, 3f, 1f, 3f, 11f)
            }
            drawPath(question, ink, style = Stroke(10f, cap = StrokeCap.Round))
            drawPath(question, Ivory, style = Stroke(5f, cap = StrokeCap.Round))
            drawCircle(ink, 4f, Offset(3f, 24f), style = Stroke(2.5f))
        }
        stamp(size.width - inset - 3.dp.toPx(), size.height * .365f, 14f) {
            drawPath(Path().apply {
                moveTo(0f, -31f)
                lineTo(7f, -7f)
                lineTo(26f, 0f)
                lineTo(7f, 7f)
                lineTo(0f, 31f)
                lineTo(-7f, 7f)
                lineTo(-26f, 0f)
                lineTo(-7f, -7f)
                close()
            }, Color(0xFFFFDF91))
        }
        stamp(inset - 6.dp.toPx(), size.height * .695f, 17f) {
            drawRoundRect(Color(0xFFDACFFF), Offset(-21f, -23f), Size(41f, 53f), CornerRadius(8f))
            drawRoundRect(Ivory, Offset(-27f, -17f), Size(41f, 53f), CornerRadius(8f))
        }
        stamp(size.width - inset, size.height * .855f, -12f) {
            drawPath(Path().apply {
                moveTo(9f, -27f)
                lineTo(-17f, -15f)
                lineTo(-2f, 2f)
                lineTo(-18f, 23f)
            }, Color(0xFFB5EDDA), style = Stroke(9f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}

/** Draw behind the moving title without clipping its larger starting position. */
internal fun Modifier.questionPaper(category: String, intro: State<TopicIntro>, compact: Boolean = false): Modifier =
    drawWithCache {
        val tint = topicPaper(category)
        val w = size.width
        val h = size.height
        val radius = minOf((if (compact) 18.dp else 26.dp).toPx(), h / 3, w / 4)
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
        val outline = Stroke(1.dp.toPx(), join = StrokeJoin.Round)
        onDrawBehind {
            val opacity = intro.value.reveal()
            drawPath(sheet, tint, alpha = opacity)
            drawPath(corner, Ink, alpha = .105f * opacity)
            drawPath(sheet, Ink, alpha = .075f * opacity, style = outline)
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
        Text(current.toString(), Modifier.alignByBaseline(), fontSize = size(26), color = Ink, fontFamily = Nunito,
            fontWeight = FontWeight.Black)
        Text("/", Modifier.alignByBaseline(), fontSize = size(18), color = Muted, fontFamily = Nunito,
            fontWeight = FontWeight.Bold)
        Text(total.toString(), Modifier.alignByBaseline(), fontSize = size(18), color = Muted, fontFamily = Nunito,
            fontWeight = FontWeight.Bold)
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
        FitText(seconds.toString(), Modifier.size(32.dp), 19)
    }
}

@Composable
internal fun Verdict(text: String, color: Color) {
    FitText(text, Modifier.widthIn(max = 90.dp).height(42.dp)
        .surfaceFace(color, RoundedCornerShape(18.dp)).padding(horizontal = Space.tight, vertical = Space.micro), 16)
}
