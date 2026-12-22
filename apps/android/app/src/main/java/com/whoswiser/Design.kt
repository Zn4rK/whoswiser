package com.whoswiser

import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import android.animation.ValueAnimator
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*

val Ink = Color(0xFF291837)
val CanvasColor = Color(0xFFFFFAF5)
internal val GameBackground = Brush.verticalGradient(listOf(
    Color(0xFFFFE9D9), CanvasColor, Color(0xFFF5E9F1)
))
val Accent = Color(0xFF7634A6)
val Sun = Color(0xFFFFDA68)
val Mint = Color(0xFFB6E5DC)
val Coral = Color(0xFFFFB6AD)
val Mist = Color(0xFFF3EAF9)
val Muted = Color(0xFF68556D)
val Edge = Color(0xFFF0E7E5)
internal val TintedEdge = Color(0x22291837)
internal val EdgeWidth = 1.dp
// Keep verdicts distinct from mint game tiles, vote selections and player colours.
val Good = Color(0xFF36551A)
val CorrectTint = Color(0xFFE2F1CB)
val ErrorTint = Color(0xFFFBDBD6)
val ErrorText = Color(0xFF922443)
val Butter = Color(0xFFFFF0BD)
val Apricot = Color(0xFFFFD276)
val SelectedTab = Color(0xFFF1E3FF)
val Pink = Color(0xFFF9C9CF)
val Lavender = Color(0xFFDDC5FB)
private val lobbyColors = listOf(Mint, Lavender, Pink, Sun, Apricot)

// Iterate UTF-16 code units so the same player keeps their colour across clients.
internal fun lobbyColor(name: String): Color =
    lobbyColors[name.fold(0) { index, unit -> (index * 3 + unit.code) % lobbyColors.size }]

/** Match screen gutters to section spacing. Tighten only inside related groups. */
internal object Space {
    val pageLimit = 540.dp
    val screen = 20.dp
    val section = 16.dp
    val panel = 20.dp
    val group = 16.dp
    val item = 12.dp
    val tight = 8.dp
    val micro = 4.dp
}

internal object ShapeSize {
    const val panel = 26
    const val action = 18
    const val field = 16
}

/** A single keyline for cards and controls. Tinted faces retain their own hue at the edge. */
internal fun faceBorder(color: Color) = BorderStroke(
    EdgeWidth, if (color == Color.White || color == CanvasColor || color == Mist) Edge else TintedEdge,
)

internal fun Modifier.surfaceFace(color: Color, shape: Shape, stroke: BorderStroke = faceBorder(color)): Modifier =
    drawWithCache {
        val outline = shape.createOutline(size, layoutDirection, this)
        onDrawBehind {
            translate(top = 1.dp.toPx()) {
                drawOutline(outline, Color(0xFFEADBE0))
            }
        }
    }.clip(shape).background(color).border(stroke, shape)

@Composable
internal fun GameArt(
    art: Int, size: Int, modifier: Modifier = Modifier,
    delayMs: Long = if (art == R.drawable.trophy) 150L else 500L,
    press: IconPress? = null,
) {
    val model = when (art) {
        R.drawable.duel -> R.raw.duel_bin
        R.drawable.sofa -> R.raw.sofa_bin
        R.drawable.trophy -> R.raw.trophy_bin
        R.drawable.friends -> R.raw.friends_bin
        R.drawable.code -> R.raw.code_bin
        else -> null
    }
    val bounds = modifier.size(size.dp)
    when {
        model == null -> Image(painterResource(art), null, bounds)
        size < 50 || press != null || !ValueAnimator.areAnimatorsEnabled() ->
            PieceIcon(art, model, bounds, press?.progress())
        else -> RigArt(art, model, RigAnimation(pieceDelayMs = delayMs), bounds)
    }
}

/** Allow labels and user-entered names more room at larger font sizes. */
@Composable
internal fun compactWidth() = LocalConfiguration.current.screenWidthDp < 360 * LocalDensity.current.fontScale.coerceAtLeast(1f)

@Composable
internal fun pageInset() = if (compactWidth()) Space.group else Space.screen

@Composable
internal fun featureArtSize() = if (compactWidth()) 52 else 76

@Composable
internal fun RowIndicator() {
    Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, Modifier.size(20.dp), tint = Ink)
}

/** Secondary screens keep one illustration beside a left-aligned title. */
@Composable
internal fun FeatureRow(
    color: Color, art: @Composable (Int) -> Unit, leadingAvatar: Boolean = false,
    modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit,
) {
    val size = if (leadingAvatar && !compactWidth()) 60 else featureArtSize()
    Row(modifier.fillMaxWidth().featurePanel(color, trailingArt = if (leadingAvatar) null else size.dp).padding(Space.panel),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
        if (leadingAvatar) art(size)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro), content = content)
        if (!leadingAvatar) art(size)
    }
}

@Composable
internal fun inkButtonColors() = ButtonDefaults.buttonColors(containerColor = Ink, contentColor = Color.White)

@Composable
internal fun Wordmark(modifier: Modifier = Modifier, large: Boolean = false) {
    val alignment = if (large) Alignment.Center else Alignment.CenterStart
    Box(modifier, contentAlignment = alignment) {
        Image(
            painterResource(R.drawable.wordmark),
            contentDescription = stringResource(R.string.app_name),
            modifier = Modifier.widthIn(max = if (large) 320.dp else 226.dp).fillMaxWidth().aspectRatio(1010f / 177f),
        )
    }
}

@Composable
fun Title(
    value: String, size: Int? = null, color: Color = Ink, centered: Boolean = false, modifier: Modifier = Modifier,
    style: TextStyle = QuizType.heading,
) {
    Text(value, modifier, color, size?.sp ?: style.fontSize, style = style,
        textAlign = if (centered) TextAlign.Center else TextAlign.Start)
}

@Composable
fun Copy(value: String, color: Color = Muted, centered: Boolean = false, size: Int = 16, modifier: Modifier = Modifier) {
    Text(value, modifier, color, size.sp, style = QuizType.body,
        textAlign = if (centered) TextAlign.Center else TextAlign.Start)
}

@Composable
fun Tag(value: String, color: Color = Accent, background: Color = Mist) {
    Text(value, Modifier.background(background, CircleShape).padding(horizontal = Space.item, vertical = Space.tight),
        color = color, style = gameTypography.labelMedium)
}

/** Animate a press without changing layout or shrinking the touch target. */
@Composable
internal fun Modifier.tilePress(action: (() -> Unit)?, enabled: Boolean = true, role: Role = Role.Button): Modifier {
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val haptic = LocalHapticFeedback.current
    val scale by animateFloatAsState(
        targetValue = if (pressed && ValueAnimator.areAnimatorsEnabled()) .955f else 1f,
        animationSpec = if (pressed) tween(65) else spring(dampingRatio = .58f, stiffness = 580f), label = "Tryck",
    )
    val touch = if (action == null) Modifier else Modifier.heightIn(min = 48.dp)
        .clickable(source, null, enabled, role = role) {
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            action()
        }
    return then(touch).graphicsLayer {
        scaleX = scale
        scaleY = scale
        alpha = if (enabled) 1f else .62f
    }
}

@Composable
fun Tile(
    modifier: Modifier = Modifier, color: Color = Color.White, action: (() -> Unit)? = null,
    enabled: Boolean = true, radius: Int = ShapeSize.panel, padding: Dp = Space.panel,
    horizontalPadding: Dp = padding, stroke: BorderStroke = faceBorder(color), content: @Composable ColumnScope.() -> Unit,
) {
    Column(modifier.fillMaxWidth().tilePress(action, enabled)
        .surfaceFace(color, RoundedCornerShape(radius.dp), stroke).padding(horizontal = horizontalPadding, vertical = padding),
        verticalArrangement = Arrangement.spacedBy(Space.item), content = content)
}

@Composable
fun CTA(label: String, enabled: Boolean = true, action: () -> Unit) {
    Row(Modifier.fillMaxWidth().tilePress(action, enabled).background(Ink, CircleShape)
        .padding(horizontal = if (compactWidth()) Space.item else Space.panel, vertical = Space.group),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
        Title(label, 17, Color.White, centered = true, modifier = Modifier.weight(1f, fill = false), style = QuizType.action)
        Spacer(Modifier.width(Space.item))
        Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = Color.White, modifier = Modifier.size(22.dp))
    }
}

@Composable
fun Header(label: String, back: () -> Unit, end: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.item), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = back, modifier = Modifier.surfaceFace(Color.White, CircleShape)) {
            Icon(Icons.AutoMirrored.Rounded.ArrowBack, txt(R.string.back), tint = Ink)
        }
        Title(label, modifier = Modifier.weight(1f).semantics { heading() }, style = QuizType.topBar)
        end()
    }
}

@Composable
fun Avatar(name: String, color: Color = Lavender, size: Int = 40) {
    Box(Modifier.size(size.dp).background(color, CircleShape).clearAndSetSemantics { }, contentAlignment = Alignment.Center) {
        Title(name.take(1).uppercase(), size / 2, style = QuizType.label)
    }
}

private data class AnswerStyle(val face: Brush, val stroke: Color, val lip: Color, val badge: Color)
private val picked = AnswerStyle(
    Brush.horizontalGradient(listOf(Color(0xFFFAF5FF), Color(0xFFEBD9FC))),
    Color(0xFFB788D8), Color(0xFFA06AC9), Accent,
)
private val hit = AnswerStyle(
    Brush.horizontalGradient(listOf(Color(0xFFF3FAE4), Color(0xFFD9EEB9))),
    Color(0xFFAECF87), Color(0xFF91B46B), Color(0xFF416D1E),
)
private val miss = AnswerStyle(
    Brush.horizontalGradient(listOf(Color(0xFFFFF0EA), Color(0xFFFAD1CD))),
    Color(0xFFECB7B3), Color(0xFFD99296), Color(0xFFAB3052),
)

internal fun Modifier.answerFace(mark: AnswerMark, shape: Shape): Modifier {
    val style = when (mark) {
        AnswerMark.Right -> hit
        AnswerMark.Wrong -> miss
        AnswerMark.None -> return surfaceFace(Color.White, shape)
        AnswerMark.Locked -> picked
    }
    return drawWithCache {
        val outline = shape.createOutline(size, layoutDirection, this)
        onDrawBehind {
            translate(top = 1.dp.toPx()) { drawOutline(outline, style.lip) }
            drawOutline(outline, style.face)
        }
    }.clip(shape).border(EdgeWidth, style.stroke, shape)
}

@Composable
internal fun AnswerBadge(index: Int, mark: AnswerMark, size: Int = 36, animate: Boolean = true) {
    val color = when (mark) {
        AnswerMark.None -> Mist
        AnswerMark.Locked -> picked.badge
        AnswerMark.Right -> hit.badge
        AnswerMark.Wrong -> miss.badge
    }
    Box(Modifier.size(size.dp).then(if (animate) Modifier.answerMotion(mark) else Modifier).background(color, CircleShape), contentAlignment = Alignment.Center) {
        when (mark) {
            AnswerMark.Right -> Icon(Icons.Rounded.Check, txt(R.string.correct), Modifier.size((size * .65f).dp), tint = Color.White)
            AnswerMark.Wrong -> Icon(Icons.Rounded.Close, txt(R.string.incorrect), Modifier.size((size * .65f).dp), tint = Color.White)
            AnswerMark.Locked, AnswerMark.None -> Title(('A' + index).toString(), size / 2,
                if (mark == AnswerMark.Locked) Color.White else Ink, style = QuizType.label)
        }
    }
}

@Composable
fun Bar(value: Float, color: Color = Accent) {
    Box(Modifier.fillMaxWidth().height(8.dp).clip(CircleShape).background(Mist)) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(value.coerceIn(0f, 1f)).background(color, CircleShape))
    }
}

enum class Emblem { Spark, TV }

@Composable
fun Symbol(kind: Emblem, size: Int, color: Color, modifier: Modifier = Modifier) {
    Canvas(modifier.size(size.dp)) {
        val unit = this.size.width / 40f
        scale(unit, unit, Offset.Zero) {
            val p = Path()
            when (kind) {
                Emblem.Spark -> {
                    p.moveTo(20f, 0f)
                    p.quadraticTo(22f, 18f, 40f, 20f)
                    p.quadraticTo(22f, 22f, 20f, 40f)
                    p.quadraticTo(18f, 22f, 0f, 20f)
                    p.quadraticTo(18f, 18f, 20f, 0f)
                }
                Emblem.TV -> {
                    drawRoundRect(color, Offset(3f, 10f), Size(34f, 23f), CornerRadius(5f), Stroke(2.2f))
                    p.moveTo(13f, 3f); p.lineTo(20f, 10f); p.lineTo(27f, 3f)
                    drawPath(p, color, style = Stroke(2.2f, cap = StrokeCap.Round))
                    drawCircle(color, 2.2f, Offset(13f, 20f))
                    drawCircle(color, 2.2f, Offset(27f, 20f))
                    drawArc(color, 15f, 150f, false, Offset(16f, 19f), Size(8f, 7f), style = Stroke(2.2f))
                }
            }
            if (kind != Emblem.TV) {
                p.close()
                drawPath(p, color)
            }
        }
    }
}
