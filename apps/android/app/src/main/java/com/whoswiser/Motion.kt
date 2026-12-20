package com.whoswiser

import android.animation.ValueAnimator
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** Local screen mirroring only. The brushes are cached, and only the background
 * reads the clock, so the QR code and question never move or need to recompose. */
@Composable
internal fun Modifier.mirrorLight(): Modifier {
    if (!ValueAnimator.areAnimatorsEnabled()) return this
    val cycle = rememberInfiniteTransition(label = "Tv-bakgrund")
    val time = cycle.animateFloat(0f, (2 * PI).toFloat(),
        infiniteRepeatable(tween(20_000, easing = LinearEasing)), label = "Ljus")
    return drawWithCache {
        val radius = size.minDimension * .76f
        fun glow(color: Color) = Brush.radialGradient(
            listOf(color.copy(alpha = .85f), color.copy(alpha = 0f)), center = Offset.Zero, radius = radius,
        )
        val lilac = glow(Color(0xFFD5C9FF))
        val mint = glow(Color(0xFFB6EFE5))
        val apricot = glow(Color(0xFFFFE1A8))
        onDrawBehind {
            val x = cos(time.value)
            val y = sin(time.value)
            translate(-radius * .09f, size.height * (.48f + .46f * y)) {
                drawCircle(lilac, radius, Offset.Zero)
            }
            translate(size.width + radius * .06f, size.height * (.49f - .43f * y)) {
                drawCircle(mint, radius, Offset.Zero)
            }
            translate(size.width * (.5f + .40f * x), size.height + radius * .14f) {
                drawCircle(apricot, radius, Offset.Zero)
            }
        }
    }
}

/** Brief, non-blocking entrances. Do not animate an in-progress question on activity recreation. */
@Composable
internal fun Modifier.arrive(stagger: Int = 0): Modifier {
    if (!ValueAnimator.areAnimatorsEnabled()) return this
    var played by rememberSaveable { mutableStateOf(false) }
    val entrance = remember { Animatable(if (played) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (!played) {
            played = true
            entrance.animateTo(1f, tween(210, delayMillis = stagger.coerceAtMost(65), easing = LinearOutSlowInEasing))
        }
    }
    return graphicsLayer {
        compositingStrategy = CompositingStrategy.ModulateAlpha
        translationY = 8.dp.toPx() * (1f - entrance.value)
        alpha = .78f + .22f * entrance.value
    }
}

/** One welcome gesture, shared by the mascot and its stars. Never loop while the player reads. */
@Composable
internal fun Owl(side: Dp, modifier: Modifier = Modifier) {
    var greeted by rememberSaveable { mutableStateOf(false) }
    val wave = remember { Animatable(if (greeted || !ValueAnimator.areAnimatorsEnabled()) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (wave.value == 0f) {
            greeted = true
            wave.animateTo(1f, tween(660, easing = LinearEasing))
        }
    }
    fun Modifier.glint(delay: Float) = graphicsLayer {
        val t = ((wave.value - delay) / .55f).coerceIn(0f, 1f)
        val accent = sin(PI * t).toFloat()
        rotationZ = 18f * accent
        scaleX = 1f + .18f * accent
        scaleY = scaleX
    }
    Box(modifier.size(side), contentAlignment = Alignment.Center) {
        Image(painterResource(R.drawable.owl), null, Modifier.fillMaxSize(.93f).graphicsLayer {
            val t = wave.value
            translationY = -5.dp.toPx() * sin(PI * t).toFloat()
            rotationZ = -3f * sin(2 * PI * t).toFloat()
        })
        Symbol(Emblem.Spark, 22, Color(0xFFFFB715), Modifier.align(Alignment.TopStart)
            .offset(side * .06f, side * .14f).glint(.10f))
        Symbol(Emblem.Spark, 15, Sun, Modifier.align(Alignment.BottomEnd)
            .offset(y = -(side * .21f)).glint(.38f))
    }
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
            burst.animateTo(1f, tween(540, easing = LinearEasing))
        }
    }
    Box(modifier, contentAlignment = Alignment.Center) {
        Canvas(Modifier.matchParentSize()) {
            val t = burst.value
            if (t >= 1f) return@Canvas
            val radius = size.minDimension * (.52f + 1.1f * (1f - (1f - t) * (1f - t)))
            repeat(10) { i ->
                val angle = 2 * PI * i / 10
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
            scaleX = 1f + .09f * sin(PI * t).toFloat()
            scaleY = scaleX
            rotationZ = -4f * sin(2 * PI * t).toFloat()
        }) { content() }
    }
}

@Composable
internal fun Prize(size: Int, modifier: Modifier = Modifier) {
    Celebration(modifier) { GameArt(R.drawable.trophy, size) }
}
