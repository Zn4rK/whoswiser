package com.whoswiser

import android.animation.ValueAnimator
import android.os.SystemClock
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.text.font.FontWeight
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
    val underline = if (motion) progress(65, 200) else 1f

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

/** Prefer one line if it can grow, then balance two lines. Larger accessibility fonts may need more. */
internal fun topicLines(widths: List<Int>, gap: Int, available: Int): List<IntRange> {
    val total = widths.sum() + gap * (widths.size - 1)
    if (widths.size <= 1 || total * 1.45f <= available) return listOf(widths.indices)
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

/** Measure once at the final text size. Only placement and transforms depend on the clock. */
@Composable
internal fun MovingTopic(
    q: Question, intro: State<TopicIntro>, modifier: Modifier = Modifier,
    originTop: Dp = 116.dp, large: Boolean = false,
) {
    val words = remember(q.topic) { q.topic.trim().split(Regex("\\s+")) }
    val screen = LocalConfiguration.current.screenHeightDp.dp
    val repeated = q.category == q.topic
    Layout(modifier = modifier.fillMaxWidth().clearAndSetSemantics {
        heading()
        contentDescription = if (repeated) q.topic else "${q.category}, ${q.topic}"
    }, content = {
        Row(horizontalArrangement = Arrangement.spacedBy(Space.tight), verticalAlignment = Alignment.CenterVertically) {
            TopicIcon(q.category, if (large) 32 else 26)
            Text(if (repeated) "Kategori" else q.category, fontFamily = Nunito, fontWeight = FontWeight.Bold,
                color = Ink, fontSize = if (large) 19.sp else 15.sp,
                lineHeight = if (large) 23.sp else 19.sp, textAlign = TextAlign.Center)
        }
        words.forEach { word ->
            Text(word, fontFamily = Nunito, fontWeight = FontWeight.ExtraBold,
                fontSize = if (large) 30.sp else 22.sp, lineHeight = if (large) 35.sp else 26.sp,
                color = Ink, textAlign = TextAlign.Center)
        }
        Spacer(Modifier.size(50.dp, 4.dp).background(Sun, CircleShape))
    }) { elements, constraints ->
        val width = constraints.maxWidth
        val loose = androidx.compose.ui.unit.Constraints(maxWidth = width)
        val label = elements.first().measure(loose)
        val rule = elements.last().measure(loose)
        val title = elements.subList(1, elements.lastIndex).map { it.measure(loose) }
        val gap = 5.sp.roundToPx()
        val rows = topicLines(title.map { it.width }, gap, width)
        val widths = rows.map { row -> row.sumOf { title[it].width } + gap * (row.last - row.first) }
        val heights = rows.map { row -> row.maxOf { title[it].height } }
        val labelGap = Space.micro.roundToPx()
        val ruleGap = Space.tight.roundToPx()
        val labelHeight = label.height + labelGap
        val titleHeight = heights.sum() + ruleGap + rule.height
        val labelZoom = minOf(1.45f, width.toFloat() / label.width.coerceAtLeast(1))
        val zoom = minOf(1.8f, width.toFloat() / widths.max().coerceAtLeast(1))
        val bigHeight = labelHeight * labelZoom + titleHeight * zoom
        val travel = (screen.toPx() * .40f - originTop.toPx() - bigHeight / 2f).coerceIn(0f, 180.dp.toPx())
        // The mirrored landscape header is height-constrained. Shrink the same layers as a unit.
        val height = labelHeight + titleHeight
        val settled = minOf(1f, constraints.maxHeight.toFloat() / height.coerceAtLeast(1))

        layout(width, height.coerceIn(constraints.minHeight, constraints.maxHeight)) {
            val frame = intro.value
            val remaining = 1f - frame.settle
            val scale = settled + (zoom - settled) * remaining
            val eyebrowScale = settled + (labelZoom - settled) * remaining
            var top = travel * remaining
            fun Placeable.draw(x: Float, y: Float, factor: Float, opacity: Float, stretch: Float = 1f) {
                placeWithLayer(0, 0) {
                    transformOrigin = TransformOrigin(0f, 0f)
                    translationX = x
                    translationY = y + (1f - opacity) * 8.dp.toPx()
                    alpha = opacity
                    scaleX = factor * stretch
                    scaleY = factor
                }
            }

            label.draw((width - label.width * eyebrowScale) / 2, top, eyebrowScale, frame.eyebrow)
            top += labelHeight * eyebrowScale
            rows.forEachIndexed { index, row ->
                var x = (width - widths[index] * scale) / 2
                for (i in row) {
                    title[i].draw(x, top, scale, frame.word(i))
                    x += (title[i].width + gap) * scale
                }
                top += heights[index] * scale
            }
            rule.draw((width - rule.width * scale * frame.underline) / 2, top + ruleGap * scale,
                scale, frame.underline, frame.underline)
        }
    }
}
