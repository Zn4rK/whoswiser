package com.whoswiser

import android.animation.ValueAnimator
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** Brief, non-blocking entrances. Do not animate an in-progress question on activity recreation. */
@Composable
internal fun Modifier.arrive(stagger: Int = 0): Modifier {
    if (!ValueAnimator.areAnimatorsEnabled()) return this
    var played by rememberSaveable { mutableStateOf(false) }
    val entrance = remember { Animatable(if (played) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (!played) {
            played = true
            entrance.animateTo(1f, tween(240, delayMillis = stagger, easing = LinearOutSlowInEasing))
        }
    }
    return graphicsLayer {
        translationY = 13.dp.toPx() * (1f - entrance.value)
        alpha = .6f + .4f * entrance.value
    }
}

/** Motion only on decorative sparkles; the adjacent actions never move. */
@Composable
internal fun Twinkle(size: Int, color: Color, modifier: Modifier = Modifier) {
    val animated = if (ValueAnimator.areAnimatorsEnabled()) {
        val loop = rememberInfiniteTransition(label = "Stjärna")
        val swing by loop.animateFloat(-1f, 1f, infiniteRepeatable(
            tween(1050 + size * 15, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "Glitter")
        Modifier.graphicsLayer {
            rotationZ = swing * 21f
            scaleX = 1f + swing * .15f
            scaleY = scaleX
        }
    } else Modifier
    Symbol(Emblem.Spark, size, color, modifier.then(animated))
}

/** A one-shot pop around the player's correct answer, or a medal at the end of the game. */
@Composable
internal fun Celebration(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    if (!ValueAnimator.areAnimatorsEnabled()) {
        Box(modifier, contentAlignment = Alignment.Center) { content() }
        return
    }
    var played by rememberSaveable { mutableStateOf(false) }
    val burst = remember { Animatable(if (played) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (!played) {
            played = true
            burst.animateTo(1f, tween(670, easing = LinearEasing))
        }
    }
    Box(modifier, contentAlignment = Alignment.Center) {
        Canvas(Modifier.matchParentSize()) {
            val t = burst.value
            if (t >= 1f) return@Canvas
            val radius = size.minDimension * (.52f + 1.1f * (1f - (1f - t) * (1f - t)))
            repeat(14) { i ->
                val angle = 2 * PI * i / 14
                val point = center + Offset(cos(angle).toFloat() * radius,
                    sin(angle).toFloat() * radius * .75f + t * t * 10.dp.toPx())
                val color = when (i % 4) { 0 -> Grape; 1 -> Sun; 2 -> Coral; else -> Ink }
                rotate(i * 26f + 170f * t, point) {
                    drawLine(color, point, point + Offset(0f, 5.dp.toPx()), 3.dp.toPx(),
                        cap = StrokeCap.Round, alpha = 1f - t * t)
                }
            }
        }
        Box(Modifier.graphicsLayer {
            val t = (burst.value * 2.4f).coerceAtMost(1f)
            scaleX = 1f + .14f * sin(PI * t).toFloat()
            scaleY = scaleX
            rotationZ = -7f * sin(2 * PI * t).toFloat()
        }) { content() }
    }
}

@Composable
internal fun Prize(size: Int, color: Color, modifier: Modifier = Modifier) {
    Celebration(modifier) { Symbol(Emblem.Crown, size, color) }
}

/** Concentric arcs behind the owl leave the text and action area high-contrast. */
internal fun Modifier.violetStage() = drawWithCache {
    val wash = Brush.linearGradient(listOf(Color(0xFF5124CB), Grape, Color(0xFF925CFE)))
    val halo = Offset(size.width * .87f, size.height * .18f)
    onDrawBehind {
        drawRect(wash)
        repeat(3) { drawCircle(Color.White.copy(alpha = .065f), (65 + 25 * it).dp.toPx(), halo) }
    }
}
