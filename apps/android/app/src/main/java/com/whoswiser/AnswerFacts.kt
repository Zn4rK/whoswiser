package com.whoswiser

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.HorizontalDivider
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp

internal data class Feedback(val elapsedMs: Long?, val explanation: String?) {
    val time = elapsedMs?.takeIf { it >= 0 }?.let { "Din svarstid · ${seconds(it)}" }
    val note = explanation?.trim()?.takeIf(String::isNotEmpty)
}

internal fun Answer.feedback() = Feedback(elapsedMs.takeUnless { timedOut }, explanation)

/** Pending taps never unlock facts. Even with a host snapshot, a shared display
 * gets only the public explanation after reveal and no personal clock. */
internal fun Room.feedback(shared: Boolean): Feedback? {
    val mine = !shared && playing && choice != null
    if (phase != "reveal" && !(phase == "question" && mine && yourAnswerCorrect != null)) return null
    return Feedback(yourElapsedMs.takeIf { mine }, details?.explanation)
}

@Composable
internal fun QuestionFeedback(feedback: Feedback) {
    if (feedback.time == null && feedback.note == null) return
    HorizontalDivider(color = Ink.copy(alpha = .14f))
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.tight)) {
        feedback.time?.let { time ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                HomeIcon(HomeSymbol.Timer, 19, Accent)
                Title(time, 15, Accent, style = QuizType.action)
            }
        }
        feedback.note?.let { Copy(it, Ink, size = 16) }
    }
}

/** Source, difficulty and statistics stay together below the answer choices. */
@Composable
internal fun AnswerFacts(
    source: Source?, level: String?, summary: String?, opponent: String? = null,
    publicExplanation: String? = null,
) {
    val note = publicExplanation
    val link = source?.takeIf { it.url.startsWith("https://") }
    val hasStats = level != null || summary != null
    if (note == null && link == null && !hasStats && opponent == null) return

    Tile(Modifier.arrive(), padding = Space.group, radius = ShapeSize.action) {
        if (hasStats) BoxWithConstraints(Modifier.fillMaxWidth()) {
            val stacked = maxWidth < 266.dp * LocalDensity.current.fontScale && level != null && summary != null
            Column(verticalArrangement = Arrangement.spacedBy(Space.tight)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    FactBulb()
                    if (level != null) Text(level, Modifier.background(Mist, CircleShape)
                        .padding(horizontal = Space.item, vertical = Space.micro), color = Accent, style = QuizType.label)
                    if (summary != null && !stacked) Text(summary, Modifier.weight(1f), color = Ink, style = QuizType.label)
                }
                if (stacked) Text(summary, color = Ink, style = QuizType.label)
            }
        }
        if (note != null) {
            Row(horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                if (!hasStats) FactBulb()
                Copy(note, Ink, size = 17, modifier = Modifier.weight(1f))
            }
            if (link != null) HorizontalDivider(color = Edge)
        }
        if (opponent != null) Copy(opponent, size = 15)
        if (link != null) {
            val links = LocalUriHandler.current
            TextButton(onClick = { links.openUri(link.url) }, contentPadding = PaddingValues(0.dp)) {
                if (!hasStats && note == null) {
                    FactBulb()
                    Spacer(Modifier.width(Space.tight))
                }
                Text(if (link.title.isBlank()) "Öppna källa" else "Källa · ${link.title}",
                    color = Accent, style = QuizType.label, textDecoration = TextDecoration.Underline)
            }
        }
    }
}

@Composable
private fun FactBulb() {
    Canvas(Modifier.size(24.dp)) {
        scale(size.width / 24f, size.height / 24f, Offset.Zero) {
            val gold = Color(0xFFD58A05)
            val glass = Path().apply {
                moveTo(9f, 17f)
                cubicTo(9f, 14f, 5.5f, 14f, 5.5f, 10f)
                cubicTo(5.5f, 1.5f, 18.5f, 1.5f, 18.5f, 10f)
                cubicTo(18.5f, 14f, 15f, 14f, 15f, 17f)
                close()
            }
            drawPath(glass, Sun)
            drawCircle(Color.White, 1.35f, Offset(10f, 8f))
            drawLine(gold, Offset(10f, 11f), Offset(12f, 13f), 1.5f, StrokeCap.Round)
            drawLine(gold, Offset(14f, 11f), Offset(12f, 13f), 1.5f, StrokeCap.Round)
            drawLine(gold, Offset(12f, 13f), Offset(12f, 17f), 1.5f)
            drawLine(Ink, Offset(9.5f, 19f), Offset(14.5f, 19f), 1.8f, StrokeCap.Round)
            drawLine(Ink, Offset(11f, 22f), Offset(13f, 22f), 1.8f, StrokeCap.Round)
            for (side in listOf(-1f, 1f)) {
                drawLine(gold, Offset(12f + 9f * side, 10f), Offset(12f + 11f * side, 10f), 1.6f, StrokeCap.Round)
                drawLine(gold, Offset(12f + 7f * side, 4f), Offset(12f + 8.5f * side, 2.5f), 1.6f, StrokeCap.Round)
            }
        }
    }
}
