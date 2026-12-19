package com.whoswiser

import android.animation.ValueAnimator
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.ui.layout.ContentScale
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
        compositingStrategy = CompositingStrategy.ModulateAlpha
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
internal fun Prize(size: Int, modifier: Modifier = Modifier) {
    Celebration(modifier) { GameArt(R.drawable.trophy, size) }
}

/** Keep the horizon behind the mascot and let the sky soften into the reading surface. */
@Composable
internal fun Sky(height: Dp?, modifier: Modifier = Modifier) {
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val fullBleed = height == null && maxWidth > maxHeight
        val scene = painterResource(R.drawable.sky)
        val skyHeight = height ?: minOf(maxHeight, maxWidth * 1.16f)
        val portrait = maxWidth < skyHeight * 1.45f
        Box(Modifier.fillMaxWidth().height(skyHeight)) {
            // Compress the empty middle on phones. Both floating islands retain their proportions.
            Image(scene, null, Modifier.matchParentSize(), contentScale = ContentScale.Crop,
                alignment = if (portrait) Alignment.CenterStart else Alignment.Center)
            if (portrait) {
                Image(scene, null, Modifier.matchParentSize()
                    .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                    .drawWithCache {
                        val mask = Brush.horizontalGradient(listOf(Color.Transparent, Color.Black),
                            startX = size.width * .42f, endX = size.width * .58f)
                        onDrawWithContent {
                            drawContent()
                            drawRect(mask, blendMode = BlendMode.DstIn)
                        }
                    }, contentScale = ContentScale.Crop, alignment = Alignment.CenterEnd)
            }
            val wash = if (height != null && height <= 280.dp) Brush.verticalGradient(
                0f to Color.White.copy(alpha = .33f),
                .62f to SkyFloor.copy(alpha = .58f), 1f to SkyFloor
            ) else if (fullBleed) Brush.verticalGradient(
                listOf(Color.White.copy(alpha = .23f), SkyFloor.copy(alpha = .52f))
            ) else Brush.verticalGradient(
                0f to Color.White.copy(alpha = .20f),
                .62f to Color.White.copy(alpha = .08f), .76f to SkyFloor.copy(alpha = .12f), 1f to SkyFloor
            )
            Spacer(Modifier.matchParentSize().background(wash))
        }
    }
}

/** A soft ground shadow stays in place while the owl bobs above it. */
@Composable
internal fun SkyOwl(side: Dp, modifier: Modifier = Modifier) {
    Box(modifier.size(side), contentAlignment = Alignment.Center) {
        Spacer(Modifier.align(Alignment.BottomCenter).fillMaxWidth(.65f).height(side * .07f)
            .graphicsLayer { scaleY = .6f }
            .background(Ink.copy(alpha = .09f), androidx.compose.foundation.shape.CircleShape))
        Owl((side * .93f).value.toInt())
        Twinkle(26, Color(0xFFFFB715), Modifier.align(Alignment.TopStart).offset(side * .04f, side * .14f))
        Twinkle(14, Color.White, Modifier.align(Alignment.TopStart).offset(side * .02f, side * .31f))
        Twinkle(20, Sun, Modifier.align(Alignment.BottomEnd).offset(y = -(side * .21f)))
    }
}
