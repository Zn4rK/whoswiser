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
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*

@OptIn(ExperimentalTextApi::class)
internal val Nunito = FontFamily(listOf(500, 600, 700, 800, 900).map { weight ->
    Font(R.font.nunito, FontWeight(weight),
        variationSettings = FontVariation.Settings(FontVariation.weight(weight)))
})

private fun gameStyle(size: Int, line: Int, weight: FontWeight) = TextStyle(
    fontFamily = Nunito, fontWeight = weight, fontSize = size.sp, lineHeight = line.sp,
)

// Inputs, labels, actions and dialogs use the same family as the game.
internal val gameTypography = Typography(
    titleLarge = gameStyle(24, 30, FontWeight.ExtraBold),
    titleMedium = gameStyle(18, 24, FontWeight.Bold),
    titleSmall = gameStyle(16, 22, FontWeight.Bold),
    bodyLarge = gameStyle(16, 24, FontWeight.Medium),
    bodyMedium = gameStyle(15, 22, FontWeight.Medium),
    bodySmall = gameStyle(14, 20, FontWeight.Medium),
    labelLarge = gameStyle(15, 20, FontWeight.Bold),
    labelMedium = gameStyle(14, 20, FontWeight.SemiBold),
    labelSmall = gameStyle(13, 18, FontWeight.SemiBold),
)

val Ink = Color(0xFF251948)
val Grape = Color(0xFF6340DF)
val Sun = Color(0xFFFFD566)
val Mint = Color(0xFF7AE9C2)
val Coral = Color(0xFFFFAB9E)
val Lilac = Color(0xFFEFEBFF)
val Muted = Color(0xFF5E527D)
val Edge = Color(0xFFE8E4F4)
val Good = Color(0xFF096045)
val SkyFloor = Color(0xFFF7F6FD)
val Apricot = Color(0xFFFFEAB3)
val Lagoon = Color(0xFFABF1E1)
val palette = listOf(Sun, Mint, Coral, Color(0xFFD5C2FF))

/** Match screen gutters to section spacing. Tighten only inside related groups. */
internal object Space {
    val screen = 24.dp
    val section = 24.dp
    val panel = 20.dp
    val group = 16.dp
    val item = 12.dp
    val tight = 8.dp
    val micro = 4.dp
}

internal object ShapeSize {
    const val panel = 24
    const val action = 20
    const val field = 16
}

/** Color carries the hierarchy. Give white cards a single soft outline. */
internal fun Modifier.surfaceFace(color: Color, shape: Shape): Modifier =
    clip(shape).background(color).then(if (color == Color.White) Modifier.border(1.dp, Edge, shape) else Modifier)

@Composable
internal fun GameArt(art: Int, size: Int, modifier: Modifier = Modifier) {
    Image(painterResource(art), null, modifier.size(size.dp))
}

@Composable
internal fun Wordmark(modifier: Modifier = Modifier, large: Boolean = false) {
    val alignment = if (large) Alignment.Center else Alignment.CenterStart
    Box(modifier, contentAlignment = alignment) {
        Image(
            painterResource(R.drawable.wordmark),
            contentDescription = stringResource(R.string.app_name),
            modifier = Modifier.widthIn(max = if (large) 395.dp else 226.dp).fillMaxWidth().aspectRatio(988f / 178f),
        )
    }
}

@Composable
fun Title(value: String, size: Int = 30, color: Color = Ink, centered: Boolean = false, modifier: Modifier = Modifier) {
    val weight = when {
        size >= 34 -> FontWeight.Black
        size >= 21 -> FontWeight.ExtraBold
        else -> FontWeight.Bold
    }
    Text(value, modifier, color, size.sp, fontFamily = Nunito, fontWeight = weight,
        lineHeight = (size * if (size >= 30) 1.15 else 1.25).sp, letterSpacing = if (size >= 21) (-.02).em else 0.sp,
        textAlign = if (centered) TextAlign.Center else TextAlign.Start)
}

@Composable
fun Copy(value: String, color: Color = Muted, centered: Boolean = false, size: Int = 16, modifier: Modifier = Modifier) {
    Text(value, modifier, color, size.sp, fontFamily = Nunito, fontWeight = FontWeight.Medium, lineHeight = (size * 1.45).sp,
        textAlign = if (centered) TextAlign.Center else TextAlign.Start)
}

@Composable
fun Tag(value: String, color: Color = Grape, background: Color = Lilac) {
    Text(value, Modifier.background(background, CircleShape).padding(horizontal = Space.item, vertical = Space.tight),
        color = color, fontSize = 14.sp, fontFamily = Nunito, fontWeight = FontWeight.Bold, lineHeight = 18.sp)
}

/** Animate a press without changing layout or shrinking the touch target. */
@Composable
fun Tile(
    modifier: Modifier = Modifier, color: Color = Color.White, action: (() -> Unit)? = null,
    enabled: Boolean = true, radius: Int = ShapeSize.panel, padding: Dp = Space.panel, content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(radius.dp)
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val haptic = LocalHapticFeedback.current
    val scale by animateFloatAsState(
        targetValue = if (pressed && ValueAnimator.areAnimatorsEnabled()) .98f else 1f,
        animationSpec = tween(if (pressed) 75 else 155, easing = FastOutSlowInEasing), label = "Tryck",
    )
    val touch = if (action == null) Modifier else Modifier.heightIn(min = 48.dp)
        .clickable(source, null, enabled, role = Role.Button) {
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            action()
        }
    Column(modifier.fillMaxWidth().then(touch).graphicsLayer {
        scaleX = scale
        scaleY = scale
        alpha = if (enabled) 1f else .62f
    }.surfaceFace(color, shape).padding(padding),
        verticalArrangement = Arrangement.spacedBy(Space.item), content = content)
}

@Composable
internal fun LoadingMark() {
    CircularProgressIndicator(Modifier.size(22.dp), color = Ink, strokeWidth = 2.dp)
}

@Composable
fun CTA(label: String, color: Color = Grape, enabled: Boolean = true, action: () -> Unit) {
    val textColor = if (color == Grape || color == Ink) Color.White else Ink
    Tile(color = color, action = action, enabled = enabled, radius = ShapeSize.action, padding = Space.group) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
            Title(label, 18, textColor, centered = true, modifier = Modifier.weight(1f, fill = false))
            Spacer(Modifier.width(Space.item))
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = textColor,
                modifier = Modifier.size(22.dp))
        }
    }
}

@Composable
fun Header(label: String, back: () -> Unit, end: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.item), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = back, modifier = Modifier.surfaceFace(Color.White, CircleShape)) {
            Icon(Icons.AutoMirrored.Rounded.ArrowBack, "Tillbaka", tint = Ink)
        }
        Title(label, 24, modifier = Modifier.weight(1f))
        end()
    }
}

@Composable
fun Avatar(name: String, color: Color = Sun) {
    Box(Modifier.size(40.dp).surfaceFace(color, CircleShape), contentAlignment = Alignment.Center) {
        Title(name.take(1).uppercase(), 21)
    }
}

@Composable
internal fun AnswerBadge(index: Int, color: Color, mark: AnswerMark, size: Int = 36) {
    Box(Modifier.size(size.dp).surfaceFace(color, CircleShape), contentAlignment = Alignment.Center) {
        when (mark) {
            AnswerMark.Right -> Icon(Icons.Rounded.Check, "Rätt", Modifier.size((size * .65f).dp), tint = Good)
            AnswerMark.Wrong -> Icon(Icons.Rounded.Close, "Fel", Modifier.size((size * .65f).dp), tint = Color(0xFFA02332))
            AnswerMark.Locked -> Box(Modifier.size((size * .33f).dp).background(Ink, CircleShape))
            AnswerMark.None -> Title(('A' + index).toString(), size / 2)
        }
    }
}

@Composable
fun Bar(value: Float, color: Color = Grape) {
    Box(Modifier.fillMaxWidth().height(8.dp).clip(CircleShape).background(Lilac)) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(value.coerceIn(0f, 1f)).background(color, CircleShape))
    }
}

enum class Emblem { Spark, Bolt, TV }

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
                Emblem.Bolt -> {
                    p.moveTo(22f, 2f); p.lineTo(6f, 23f); p.lineTo(18f, 23f)
                    p.lineTo(15f, 38f); p.lineTo(34f, 15f); p.lineTo(21f, 15f)
                }
                Emblem.TV -> {
                    drawRoundRect(color, Offset(3f, 10f), Size(34f, 23f), CornerRadius(5f), Stroke(3.2f))
                    p.moveTo(13f, 3f); p.lineTo(20f, 10f); p.lineTo(27f, 3f)
                    drawPath(p, color, style = Stroke(3.2f, cap = StrokeCap.Round))
                    drawCircle(color, 2.2f, Offset(13f, 20f))
                    drawCircle(color, 2.2f, Offset(27f, 20f))
                    drawArc(color, 15f, 150f, false, Offset(16f, 19f), Size(8f, 7f), style = Stroke(2.5f))
                }
            }
            if (kind != Emblem.TV) {
                p.close()
                drawPath(p, color)
            }
        }
    }
}
