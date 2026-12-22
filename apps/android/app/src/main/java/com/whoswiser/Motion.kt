package com.whoswiser

import android.animation.ValueAnimator
import android.os.SystemClock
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
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** Local screen mirroring only. The brushes are cached, and only the background
 * reads the clock, so the QR code and question never move or need to recompose. */
@Composable
internal fun Modifier.mirrorLight(): Modifier {
    val screen = background(GameBackground)
    if (!ValueAnimator.areAnimatorsEnabled()) return screen
    val cycle = rememberInfiniteTransition(label = "Tv-bakgrund")
    val time = cycle.animateFloat(0f, (2 * PI).toFloat(),
        infiniteRepeatable(tween(16_000, easing = LinearEasing)), label = "Ljus")
    return screen.drawWithCache {
        val radius = size.minDimension * .72f
        fun glow(color: Color, strength: Float) = Brush.radialGradient(
            0f to color.copy(alpha = strength), .35f to color.copy(alpha = strength * .73f),
            .70f to color.copy(alpha = strength * .22f), 1f to color.copy(alpha = 0f),
            center = Offset.Zero, radius = radius,
        )
        val apricot = glow(Color(0xFFFFCA84), .62f)
        val lilac = glow(Color(0xFFD8B5F0), .55f)
        val cream = glow(Color(0xFFFFFDF6), .84f)
        val vanilla = glow(Color(0xFFFFF7DA), .76f)
        onDrawBehind {
            val x = cos(time.value)
            val y = sin(time.value)
            translate(size.width * (.04f + .06f * x), size.height * (.40f + .38f * y)) {
                drawCircle(apricot, radius, Offset.Zero)
            }
            translate(size.width * (.96f - .06f * y), size.height * (.58f + .38f * x)) {
                drawCircle(lilac, radius, Offset.Zero)
            }
            translate(size.width * (.5f - .48f * x), size.height * .01f) {
                drawCircle(cream, radius, Offset.Zero)
            }
            translate(size.width * (.5f + .48f * y), size.height * .99f) {
                drawCircle(vanilla, radius, Offset.Zero)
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
    val beat = remember(mark) { Animatable(.48f) }
    LaunchedEffect(mark) {
        beat.animateTo(0f, keyframes {
            durationMillis = 255
            1f at 52; -.4f at 126; .12f at 192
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

/** This stamp belongs to a button or group of mutually exclusive choices. A click,
 * including a re-tap, replaces the previous stamp. Selection and restoration don't. */
@Stable
internal class IconPress {
    private var last by mutableStateOf<CategoryPick?>(null)

    fun play(category: String = "") {
        last = CategoryPick(category, SystemClock.elapsedRealtime())
    }

    @Composable
    fun progress(category: String = ""): (() -> Float)? {
        val tap = last?.takeIf { it.category == category } ?: return null
        if (!ValueAnimator.areAnimatorsEnabled()) return null
        val intro = rememberIntro(tap.tappedAt + PICK_GESTURE_MS, tap, preview = true)
        return { intro.value.pose }
    }
}

@Composable
private fun RigPoster(still: Int, bitmap: ImageBitmap?, modifier: Modifier) {
    if (bitmap == null) Image(painterResource(still), null, modifier)
    else Image(bitmap, null, modifier)
}

/** Only the five non-category game pieces need an offscreen render. */
@Composable
internal fun PieceIcon(
    still: Int, model: Int, modifier: Modifier, progress: (() -> Float)? = null,
) = key(model) {
    val resources = LocalContext.current.applicationContext.resources
    var bitmap by remember { mutableStateOf(RigIcons.cached(model)?.asImageBitmap()) }
    if (bitmap == null) LaunchedEffect(model) {
        bitmap = RigIcons.load(resources, model)?.asImageBitmap()
    }
    RigIcon(still, model, modifier, progress, bitmap)
}

/** Topics use their bundled 3D pose from the first frame. Only the pressed row
 * or active question needs a surface, and only for the duration of the motion. */
@Composable
internal fun RigIcon(
    still: Int, model: Int, modifier: Modifier, progress: (() -> Float)?, bitmap: ImageBitmap? = null,
) {
    val moving = progress != null && ValueAnimator.areAnimatorsEnabled() &&
        remember(progress) { derivedStateOf { progress() < 1f } }.value
    if (moving) RigArt(still, model, RigAnimation(), modifier, progress, bitmap)
    else RigPoster(still, bitmap, modifier)
}

/** The poster covers startup or a failed EGL context. The surface never owns the card's tap. */
@Composable
internal fun RigArt(
    still: Int, model: Int, animation: RigAnimation, modifier: Modifier, progress: (() -> Float)? = null,
    bitmap: ImageBitmap? = null,
) = key(model) {
    val owner = LocalLifecycleOwner.current
    var active by remember(owner) { mutableStateOf(false) }
    var visible by remember { mutableStateOf(false) }
    var ready by remember { mutableStateOf(false) }
    LaunchedEffect(owner) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            active = true
            try { kotlinx.coroutines.awaitCancellation() } finally { active = false }
        }
    }
    Box(modifier.onGloballyPositioned { visible = !it.boundsInWindow().isEmpty }) {
        if (!ready) RigPoster(still, bitmap, Modifier.fillMaxSize())
        AndroidView(
            factory = { RigSurface(it, model) { shown -> ready = shown } },
            modifier = Modifier.fillMaxSize(),
            update = {
                it.show(when {
                    !active || !visible -> null
                    progress != null -> animation.copy(progress = progress())
                    else -> animation
                })
            },
        )
    }
}

// Scoped to personal screens so a public presentation has its own neutral mascot.
internal val LocalOwlAccessory = compositionLocalOf<String?> { null }

/** Animate joints in the shared mesh. Costume pieces follow the skull during every gesture. */
@Composable
internal fun Owl(
    side: Dp, modifier: Modifier = Modifier, interactive: Boolean = false, reaction: AnswerMark? = null,
    accessory: String? = LocalOwlAccessory.current, mood: String? = null,
) {
    val enabled = ValueAnimator.areAnimatorsEnabled()
    var spin by remember { mutableStateOf<OwlSpin?>(null) }
    val pose = when {
        !enabled -> 0
        mood == "cheer" -> 4
        mood == "worry" -> 6
        reaction == AnswerMark.Wrong -> 5
        else -> 0
    }
    // Keep consuming taps on the owl while it turns, even inside the Play card.
    val tap = if (interactive) Modifier.clickable(
        interactionSource = remember { MutableInteractionSource() }, indication = null,
        enabled = enabled, role = Role.Button, onClickLabel = txt(R.string.spin),
        onClick = { spin = OwlSpin.request(spin) },
    ).semantics { contentDescription = txt(R.string.owl) } else Modifier
    Box(modifier.size(side).then(tap), contentAlignment = Alignment.Center) {
        RigArt(
            R.drawable.owl, R.raw.owl_bin,
            RigAnimation(clip = pose, spin = spin, hat = accessory, idle = interactive, reduced = !enabled),
            Modifier.fillMaxSize(.93f),
        )
        if (interactive) {
            Symbol(Emblem.Spark, 22, Color(0xFFF88432), Modifier.align(Alignment.TopStart)
                .offset(side * .06f, side * .14f))
            Symbol(Emblem.Spark, 15, Color.White, Modifier.align(Alignment.BottomEnd)
                .offset(x = -(side * .065f), y = -(side * .21f)))
        }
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
