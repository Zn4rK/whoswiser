package com.whoswiser

import android.animation.ValueAnimator
import android.os.SystemClock
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.isSpecified
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** The drawing layer lives outside the scroll view. The badge and verdict keep their normal layout. */
internal class PointAnchors {
    var from by mutableStateOf(Offset.Unspecified)
    var to by mutableStateOf(Offset.Unspecified)

    fun answer(node: LayoutCoordinates) { from = node.positionInRoot() + Offset(node.size.width / 2f, node.size.height / 2f) }
    fun verdict(node: LayoutCoordinates) { to = node.positionInRoot() + Offset(node.size.width / 2f, node.size.height / 2f) }
}

@Composable
internal fun BoxScope.PointFlight(anchors: PointAnchors, receipt: AnswerRuns.Receipt?) {
    val at = receipt?.awardedAt ?: return
    if (!ValueAnimator.areAnimatorsEnabled()) return
    val streak = receipt.count >= 3
    val duration = if (streak) 800 else 620
    val motion = remember(at) { Animatable(((SystemClock.elapsedRealtime() - at).toFloat() / duration).coerceIn(0f, 1f)) }
    var finished by remember(at) { mutableStateOf(motion.value >= 1f) }
    if (finished) return
    LaunchedEffect(at) {
        motion.animateTo(1f, tween((duration * (1f - motion.value)).toInt(), easing = LinearEasing))
        finished = true
    }
    var origin by remember { mutableStateOf(Offset.Zero) }
    Box(Modifier.matchParentSize().onGloballyPositioned { origin = it.positionInRoot() }
        .clearAndSetSemantics {}) {
        Box(Modifier.fillMaxSize().graphicsLayer {
            val a = anchors.from
            val b = anchors.to
            if (!a.isSpecified || !b.isSpecified) {
                alpha = 0f
            } else {
                val t = (motion.value * duration / 590f).coerceIn(0f, 1f)
                val u = t * t * (3f - 2f * t)
                val x = a.x - origin.x + (b.x - a.x) * u + 36.dp.toPx() * sin(PI * t).toFloat()
                val y = a.y - origin.y + (b.y - a.y) * u
                val inset = (if (streak) 42.dp else 24.dp).toPx()
                alpha = 1f
                translationX = x.coerceIn(inset, size.width.coerceAtLeast(2 * inset) - inset) - size.width / 2f
                translationY = y.coerceIn(inset, size.height.coerceAtLeast(2 * inset) - inset) - size.height / 2f
            }
        }, contentAlignment = Alignment.Center) {
            Box(Modifier.size(36.dp).graphicsLayer {
                val t = (motion.value * duration / 590f).coerceIn(0f, 1f)
                val scale = sin(PI * t).toFloat().coerceAtLeast(0f)
                alpha = (scale * 3f).coerceAtMost(1f)
                scaleX = 0.6f + scale * 0.5f
                scaleY = scaleX
                rotationZ = -12f * (1f - t)
            }.background(Sun, CircleShape), contentAlignment = Alignment.Center) {
                FitText("+1", Modifier.size(30.dp), 19, style = QuizType.score)
            }
            if (streak) repeat(7) { i ->
                Symbol(Emblem.Spark, if (i % 2 == 0) 12 else 9, if (i % 2 == 0) Sun else Accent,
                    Modifier.graphicsLayer {
                        val t = ((motion.value - .60f) / .40f).coerceIn(0f, 1f)
                        val distance = 35.dp.toPx() * (1f - (1f - t) * (1f - t))
                        val angle = 2 * PI * i / 7
                        translationX = distance * cos(angle).toFloat()
                        translationY = distance * sin(angle).toFloat()
                        scaleX = sin(PI * t).toFloat()
                        scaleY = scaleX
                        rotationZ = 48f * t
                    })
            }
        }
    }
}
