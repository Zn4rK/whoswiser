package com.whoswiser

import android.animation.ValueAnimator
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.HorizontalDivider
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

internal data class Feedback(val elapsedMs: Long?, val explanation: String?) {
    val time = elapsedMs?.takeIf { it >= 0 }?.let { txt(R.string.answer_time, seconds(it)) }
    val note = explanation?.trim()?.takeIf(String::isNotEmpty)
}

internal fun Answer.feedback() = Feedback(elapsedMs.takeUnless { timedOut }, explanation)

/** Pending taps never unlock facts. Even with a host snapshot, a shared display
 * gets only the public explanation after reveal and no personal clock. */
internal fun Room.feedback(shared: Boolean): Feedback? {
    if (map != null && phase != "reveal") return null
    val mine = !shared && playing && choice != null
    if (phase != "reveal" && !(phase == "question" && mine && yourAnswerCorrect != null)) return null
    return Feedback(yourElapsedMs.takeIf { mine }, details?.explanation)
}

/** Make space for the explanation as the verdict lands, without clipping the topic entrance. */
@Composable
internal fun ColumnScope.QuestionFeedback(feedback: Feedback?, gap: Dp) {
    AnimatedVisibility(
        visible = feedback?.time != null || feedback?.note != null,
        enter = if (ValueAnimator.areAnimatorsEnabled()) expandVertically(tween(160), expandFrom = Alignment.Top)
            else EnterTransition.None,
        exit = ExitTransition.None,
    ) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(gap)) {
            HorizontalDivider(color = Ink.copy(alpha = .14f))
            feedback?.time?.let { time ->
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    HomeIcon(HomeSymbol.Timer, 19, Accent)
                    Title(time, 15, Accent, style = QuizType.action)
                }
            }
            feedback?.note?.let { Copy(it, Ink, size = 16) }
        }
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
                    TopicIcon("teknik-och-uppfinningar", 24)
                    if (level != null) Text(level, Modifier.background(Mist, CircleShape)
                        .padding(horizontal = Space.item, vertical = Space.micro), color = Accent, style = QuizType.label)
                    if (summary != null && !stacked) Text(summary, Modifier.weight(1f), color = Muted, style = QuizType.label)
                }
                if (stacked) Text(summary, color = Muted, style = QuizType.label)
            }
        }
        if (note != null) Copy(note, Ink, size = 17)
        if (opponent != null) Copy(opponent, size = 15)
        if (link != null) {
            if (hasStats || note != null || opponent != null) HorizontalDivider(color = Edge)
            val links = LocalUriHandler.current
            TextButton(onClick = { links.openUri(link.url) }, contentPadding = PaddingValues(0.dp)) {
                Text(if (link.title.isBlank()) txt(R.string.open_source) else txt(R.string.source_title, link.title),
                    color = Accent, style = QuizType.label, textDecoration = TextDecoration.Underline)
            }
        }
    }
}
