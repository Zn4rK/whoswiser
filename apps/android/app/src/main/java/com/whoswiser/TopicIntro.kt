package com.whoswiser

import android.animation.ValueAnimator
import android.os.SystemClock
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

/** The server owns the start instant. A late frame or a resumed question skips straight to its position. */
internal data class TopicIntro(val elapsed: Long, val motion: Boolean) {
    private val ms = (650L + elapsed).coerceIn(0L, 650L).toInt()
    private fun progress(start: Int, end: Int): Float {
        val remaining = 1f - ((ms - start).toFloat() / (end - start)).coerceIn(0f, 1f)
        return 1f - remaining * remaining * remaining
    }

    // The title leaves its large resting position at zero velocity. A pure
    // ease-out would put the biggest jump right after the pause.
    private val t = ((ms - 235) / 325f).coerceIn(0f, 1f)
    val settle = if (motion) 1f - (1f - t) * (1f - t) * (1f - t) * (1f + 3f * t) else 1f
    val eyebrow = if (motion) progress(0, 130) else 1f

    fun word(index: Int): Float {
        val delay = index.coerceAtMost(3) * 20
        return if (motion) progress(delay, 180) else 1f
    }

    fun reveal(option: Int = -1): Float = when {
        !motion -> if (elapsed < 0) 0f else 1f
        option < 0 -> progress(475, 610)
        else -> progress(505 + option * 12, 650)
    }
}

@Composable
internal fun rememberIntro(start: Long): State<TopicIntro> {
    val motion = ValueAnimator.areAnimatorsEnabled()
    fun frame() = TopicIntro(SystemClock.elapsedRealtime() - start, motion)
    val state = remember(start, motion) { mutableStateOf(frame()) }
    LaunchedEffect(state) {
        while (state.value.elapsed < 0) {
            // First composition may already have consumed part of the pre-roll.
            if (motion) withFrameNanos { } else delay(start - SystemClock.elapsedRealtime())
            state.value = frame()
        }
    }
    return state
}

internal fun Modifier.reveal(intro: State<TopicIntro>, option: Int = -1): Modifier = graphicsLayer {
    val visible = intro.value.reveal(option)
    alpha = visible
    translationY = 12.dp.toPx() * (1f - visible)
}

/** Keep phrases on one line when possible, then balance two lines. Larger accessibility fonts may need more. */
internal fun topicLines(widths: List<Int>, gap: Int, available: Int): List<IntRange> {
    val total = widths.sum() + gap * (widths.size - 1)
    if (widths.size <= 1 || total <= available) return listOf(widths.indices)
    var left = -gap
    var best = available + 1
    var cut = 0
    for (i in 0 until widths.lastIndex) {
        left += gap + widths[i]
        val longest = maxOf(left, total - left - gap)
        if (longest < best) {
            cut = i + 1
            best = longest
        }
    }
    if (cut > 0) return listOf(0 until cut, cut..widths.lastIndex)
    val lines = mutableListOf<IntRange>()
    var start = 0
    var row = 0
    for ((index, width) in widths.withIndex()) {
        if (index > start && row + gap + width > available) {
            lines += start until index
            start = index
            row = 0
        }
        row += width + if (index == start) 0 else gap
    }
    return lines + listOf(start..widths.lastIndex)
}

internal fun distinctTopic(category: String, topic: String): String? =
    topic.trim().takeIf { it.isNotEmpty() && !it.equals(category.trim(), ignoreCase = true) }

internal data class TopicLayout(
    val width: Int, val height: Int, val categoryY: Int, val topicX: Int, val topicY: Int,
    val chevronX: Int, val chevronY: Int,
)

/** Stack the complete topic under the category when the combined row won't fit.
 * The chevron moves into the icon column, leaving the two text columns aligned. */
internal fun arrangeTopic(
    available: Int, categoryWidth: Int, categoryHeight: Int,
    topicWidth: Int, topicHeight: Int, firstLineHeight: Int,
    icon: Int, gap: Int, chevron: Int,
): TopicLayout {
    if (topicHeight == 0) return TopicLayout(categoryWidth, categoryHeight, 0, 0, 0, 0, 0)
    val inlineX = categoryWidth + gap * 2 + chevron
    if (inlineX + topicWidth <= available && topicHeight == firstLineHeight) {
        val height = maxOf(categoryHeight, topicHeight)
        return TopicLayout(inlineX + topicWidth, height, (height - categoryHeight) / 2,
            inlineX, (height - topicHeight) / 2, categoryWidth + gap, (height - chevron) / 2)
    }
    val start = icon + gap
    val top = categoryHeight + gap / 2
    return TopicLayout(maxOf(categoryWidth, start + topicWidth), top + topicHeight, 0,
        start, top, (icon - chevron) / 2, top + (firstLineHeight - chevron) / 2)
}

@Composable
private fun TopicChevron(large: Boolean) {
    Canvas(Modifier.size(if (large) 15.dp else 12.dp)) {
        val middle = Offset(size.width * .66f, center.y)
        val width = if (large) 2.dp.toPx() else 1.75.dp.toPx()
        val color = Muted.copy(alpha = .7f)
        drawLine(color, Offset(size.width * .36f, size.height * .2f), middle, width, StrokeCap.Round)
        drawLine(color, middle, Offset(size.width * .36f, size.height * .8f), width, StrokeCap.Round)
    }
}

/** Measure once at the final reading width. The same row grows and travels without reflow. */
@Composable
internal fun MovingTopic(
    q: Question, intro: State<TopicIntro>, modifier: Modifier = Modifier,
    originTop: Dp = 116.dp, large: Boolean = false,
) {
    val topic = distinctTopic(q.category, q.topic)
    val words = remember(topic) { topic?.split(Regex("\\s+")).orEmpty() }
    val screen = LocalConfiguration.current.screenHeightDp.dp
    val icon = if (large) 32 else 26
    Layout(modifier = modifier.fillMaxWidth().clearAndSetSemantics {
        heading()
        contentDescription = if (topic == null) q.category else "${q.category}, $topic"
    }, content = {
        Row(horizontalArrangement = Arrangement.spacedBy(Space.tight), verticalAlignment = Alignment.CenterVertically) {
            TopicIcon(q.category, icon)
            Text(q.category, style = QuizType.category, color = if (topic == null) Ink else Muted,
                fontSize = if (large) 19.sp else 15.sp, textAlign = TextAlign.Start)
        }
        if (topic != null) TopicChevron(large)
        words.forEach { word ->
            Text(word, style = QuizType.topic, fontSize = if (large) 21.sp else 17.sp,
                color = Ink, textAlign = TextAlign.Start)
        }
    }) { elements, constraints ->
        val width = constraints.maxWidth
        // Leave the folded corner clear, even with tighter landscape insets.
        val available = (width - Space.item.roundToPx()).coerceAtLeast(1)
        val gap = Space.tight.roundToPx()
        val iconSize = icon.dp.roundToPx()
        val label = elements.first().measure(androidx.compose.ui.unit.Constraints(maxWidth = available))
        val arrow = elements.getOrNull(1)?.measure(androidx.compose.ui.unit.Constraints())
        val textWidth = (available - iconSize - gap).coerceAtLeast(1)
        val title = elements.drop(2).map { it.measure(androidx.compose.ui.unit.Constraints(maxWidth = textWidth)) }
        val wordGap = (if (large) 5.sp else 4.sp).roundToPx()
        val rows = if (title.isEmpty()) emptyList() else topicLines(title.map { it.width }, wordGap, textWidth)
        val widths = rows.map { row -> row.sumOf { title[it].width } + wordGap * (row.last - row.first) }
        val heights = rows.map { row -> row.maxOf { title[it].height } }
        val line = arrangeTopic(available, label.width, label.height, widths.maxOrNull() ?: 0, heights.sum(),
            heights.firstOrNull() ?: 0, iconSize, gap, arrow?.width ?: 0)
        val settled = minOf(1f, constraints.maxHeight.toFloat() / line.height.coerceAtLeast(1))
        val zoom = minOf(1.85f, (width + 20.dp.toPx()) / line.width.coerceAtLeast(1),
            (screen.toPx() - originTop.toPx()).coerceAtLeast(1f) / line.height.coerceAtLeast(1))
        val travel = (screen.toPx() * .40f - originTop.toPx() - line.height * zoom / 2f).coerceIn(0f, 180.dp.toPx())
        val offset = (width - line.width * zoom) / 2f

        layout(width, line.height.coerceIn(constraints.minHeight, constraints.maxHeight)) {
            val frame = intro.value
            val remaining = 1f - frame.settle
            val scale = settled + (zoom - settled) * remaining
            fun Placeable.draw(x: Int, y: Int, opacity: Float) {
                placeWithLayer(0, 0) {
                    transformOrigin = TransformOrigin(0f, 0f)
                    translationX = offset * remaining + x * scale
                    translationY = travel * remaining + y * scale + (1f - opacity) * 8.dp.toPx()
                    alpha = opacity
                    scaleX = scale
                    scaleY = scale
                }
            }
            label.draw(0, line.categoryY, frame.eyebrow)
            arrow?.draw(line.chevronX, line.chevronY, frame.word(0))
            var top = line.topicY
            rows.forEachIndexed { index, row ->
                var x = line.topicX
                for (i in row) {
                    title[i].draw(x, top, frame.word(i))
                    x += title[i].width + wordGap
                }
                top += heights[index]
            }
        }
    }
}
