package com.whoswiser

import android.animation.ValueAnimator
import android.graphics.BitmapFactory
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

/** Local screen mirroring only. The brushes are cached, and only the background
 * reads the clock, so the QR code and question never move or need to recompose. */
@Composable
internal fun Modifier.mirrorLight(): Modifier {
    val screen = background(Brush.linearGradient(listOf(
        Color(0xFFEEE1FA), Color(0xFFFAF7FC), Color(0xFFF8E8EB),
    )))
    if (!ValueAnimator.areAnimatorsEnabled()) return screen
    val cycle = rememberInfiniteTransition(label = "Tv-bakgrund")
    val time = cycle.animateFloat(0f, (2 * PI).toFloat(),
        infiniteRepeatable(tween(16_000, easing = LinearEasing)), label = "Ljus")
    return screen.drawWithCache {
        val radius = size.minDimension * .76f
        fun glow(color: Color) = Brush.radialGradient(
            listOf(color.copy(alpha = .85f), color.copy(alpha = 0f)), center = Offset.Zero, radius = radius,
        )
        val lilac = glow(Color(0xFFC5A2E7))
        val rose = glow(Color(0xFFF8C7D0))
        val periwinkle = glow(Color(0xFFAEC5FA))
        val cream = glow(Color(0xFFFFFDF7))
        onDrawBehind {
            val x = cos(time.value)
            val y = sin(time.value)
            translate(size.width * (.5f - .42f * x), -radius * .12f) {
                drawCircle(cream, radius, Offset.Zero)
            }
            translate(-radius * .04f, size.height * (.48f + .46f * y)) {
                drawCircle(lilac, radius, Offset.Zero)
            }
            translate(size.width + radius * .06f, size.height * (.49f - .43f * y)) {
                drawCircle(rose, radius, Offset.Zero)
            }
            translate(size.width * (.5f + .40f * x), size.height + radius * .14f) {
                drawCircle(periwinkle, radius, Offset.Zero)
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

/** Animating the badge never moves the answer or its tap area. */
@Composable
internal fun Modifier.answerMotion(mark: AnswerMark): Modifier {
    if (!ValueAnimator.areAnimatorsEnabled() || mark !in listOf(AnswerMark.Right, AnswerMark.Wrong)) return this
    val beat = remember(mark) { Animatable(0f) }
    LaunchedEffect(mark) {
        beat.animateTo(0f, keyframes {
            durationMillis = 350
            1f at 100; -.45f at 190; .18f at 270
        })
    }
    return graphicsLayer {
        val wrong = mark == AnswerMark.Wrong
        val t = beat.value
        scaleX = 1f + (if (wrong) -.04f else .18f) * t
        scaleY = scaleX
        translationX = if (wrong) -2.dp.toPx() * t else 0f
        rotationZ = (if (wrong) 7 else -7) * t
    }
}

@Composable
private fun Frames(still: Int, sheet: ImageBitmap?, frame: Int, modifier: Modifier) {
    if (sheet == null) Image(painterResource(still), null, modifier)
    else Canvas(modifier) {
        val cell = sheet.width / 6
        drawImage(sheet, srcOffset = IntOffset(frame % 6 * cell, frame / 6 * cell),
            srcSize = IntSize(cell, cell), dstSize = IntSize(size.width.roundToInt(), size.height.roundToInt()))
    }
}

@Composable
internal fun Piece(art: Int, clip: Int, stagger: Long, modifier: Modifier) {
    val resources = LocalContext.current.resources
    val owner = LocalLifecycleOwner.current
    var sheet by remember(clip) { mutableStateOf<ImageBitmap?>(null) }
    var frame by remember(clip) { mutableIntStateOf(0) }
    LaunchedEffect(owner, clip) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            delay(stagger)
            while (isActive && ValueAnimator.areAnimatorsEnabled()) {
                try {
                    sheet = withContext(Dispatchers.IO) {
                        BitmapFactory.decodeResource(resources, clip)?.asImageBitmap()?.apply { prepareToDraw() }
                    } ?: break
                    animate(0f, 36f, animationSpec = tween(1500, easing = LinearEasing)) { n, _ ->
                        frame = n.toInt().coerceAtMost(35)
                    }
                } finally {
                    sheet = null
                    frame = 0
                }
                delay(7000)
            }
        }
    }
    Frames(art, sheet, frame, modifier)
}

/** 36 renders in a 6×6 WebP. Keep only the still at rest, including while backgrounded. */
@Composable
internal fun Owl(
    side: Dp, modifier: Modifier = Modifier, interactive: Boolean = false, reaction: AnswerMark? = null,
) {
    val resources = LocalContext.current.resources
    val owner = LocalLifecycleOwner.current
    val enabled = ValueAnimator.areAnimatorsEnabled()
    var greeted by rememberSaveable { mutableStateOf(false) }
    val greeting = if (reaction == AnswerMark.Wrong) R.drawable.owl_peek else R.drawable.owl_wave
    var gesture by remember { mutableStateOf(if (greeted || !enabled) null else greeting) }
    var frames by remember { mutableStateOf<ImageBitmap?>(null) }
    var frame by remember { mutableIntStateOf(0) }
    val requested = gesture
    if (enabled && requested == null && reaction == null) {
        LaunchedEffect(owner) {
            owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
                delay(4500)
                if (gesture == null && ValueAnimator.areAnimatorsEnabled()) gesture = R.drawable.owl_peek
            }
        }
    }
    if (enabled && requested != null) {
        LaunchedEffect(owner, requested) {
            owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
                if (requested != gesture) return@repeatOnLifecycle
                greeted = true
                try {
                    frames = withContext(Dispatchers.IO) {
                        // Keep the 42dp sticker at a quarter of the sheet memory.
                        val options = BitmapFactory.Options().apply { inSampleSize = if (reaction == null) 1 else 2 }
                        BitmapFactory.decodeResource(resources, requested, options)?.asImageBitmap()?.apply { prepareToDraw() }
                    } ?: return@repeatOnLifecycle
                    val duration = if (reaction == null) 2_000 else 1_500
                    animate(0f, 36f, animationSpec = tween(duration, easing = LinearEasing)) { value, _ ->
                        frame = value.toInt().coerceAtMost(35)
                    }
                } finally {
                    frames = null
                    frame = 0
                    if (gesture == requested) gesture = null
                }
            }
        }
    }
    val tap = if (interactive && enabled) Modifier.clickable(
        interactionSource = remember { MutableInteractionSource() }, indication = null,
        role = Role.Button, onClickLabel = "Snurra",
        onClick = { gesture = R.drawable.owl_spin },
    ).semantics { contentDescription = "Ugglan" } else Modifier

    fun Modifier.glint(delay: Float) = graphicsLayer {
        val t = ((frame / 35f - delay) / .55f).coerceIn(0f, 1f)
        val accent = sin(PI * t).toFloat()
        rotationZ = 18f * accent
        scaleX = 1f + .18f * accent
        scaleY = scaleX
    }
    Box(modifier.size(side).then(tap), contentAlignment = Alignment.Center) {
        val area = Modifier.fillMaxSize(if (reaction == null) .93f else 1f)
        Frames(R.drawable.owl, frames, frame, area)
        if (reaction != null) return@Box
        Symbol(Emblem.Spark, 22, Color(0xFFF88432), Modifier.align(Alignment.TopStart)
            .offset(side * .06f, side * .14f).glint(.10f))
        Symbol(Emblem.Spark, 15, Color.White, Modifier.align(Alignment.BottomEnd)
            .offset(x = -(side * .065f), y = -(side * .21f)).glint(.38f))
    }
}

/** A one-shot burst around the trophy at the end of the game. */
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
                val color = when (i % 4) { 0 -> Accent; 1 -> Sun; 2 -> Coral; else -> Ink }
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
