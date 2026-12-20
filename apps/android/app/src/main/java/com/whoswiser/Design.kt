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
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*

@OptIn(ExperimentalTextApi::class)
internal val Nunito = FontFamily(listOf(500, 700, 800, 900).map { weight ->
    Font(R.font.nunito, FontWeight(weight),
        variationSettings = FontVariation.Settings(FontVariation.weight(weight)))
})

val Cream = Color(0xFFFFFBF4)
val Ink = Color(0xFF251948)
val Grape = Color(0xFF6340DF)
val Sun = Color(0xFFFFCF4A)
val Mint = Color(0xFF56E7BC)
val Coral = Color(0xFFFF9783)
val Lilac = Color(0xFFEDE7FF)
val Muted = Color(0xFF5E527D)
val Edge = Color(0xFFE3DBF7)
val Good = Color(0xFF096045)
val SkyFloor = Color(0xFFF4F0FF)
val Apricot = Color(0xFFFFE498)
val Lagoon = Color(0xFF83EBD8)
val palette = listOf(Sun, Mint, Coral, Color(0xFFC3A2FF))

/** Screen and panel insets share a baseline. Use smaller gaps inside related groups. */
internal object Space {
    val screen = 20.dp
    val section = 20.dp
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

// A short rolled lip catches the light on the face. The foot stays still during a press.
private fun foot(color: Color) = when (color) {
    Color.White -> Color(0xFFD8CFED)
    Grape -> Color(0xFF4425A8)
    Sun -> Color(0xFFDA8F1D)
    Apricot -> Color(0xFFE2AB45)
    Mint, Lagoon -> Color(0xFF35BDA1)
    Coral -> Color(0xFFE26E63)
    else -> lerp(color, Ink, .17f)
}

internal fun Modifier.polishedFace(color: Color, shape: Shape): Modifier = clip(shape).drawWithCache {
    val top = lerp(color, Color.White, if (color == Grape) .08f else .38f)
    val base = if (color == Color.White) Color(0xFFFCFBFF) else color
    val face = Brush.verticalGradient(0f to top, .83f to base, 1f to lerp(base, foot(color), .05f))
    onDrawBehind { drawRect(face) }
}.border(1.5.dp, Brush.verticalGradient(listOf(
    Color.White.copy(alpha = .94f), Color.White.copy(alpha = .25f),
    if (color == Color.White) Edge else foot(color).copy(alpha = .35f)
)), shape)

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
    Text(value, modifier, color, size.sp, fontFamily = Nunito, fontWeight = FontWeight.Black,
        lineHeight = (size * 1.12).sp, letterSpacing = (-size * .035).sp,
        textAlign = if (centered) TextAlign.Center else TextAlign.Start)
}

@Composable
fun Copy(value: String, color: Color = Muted, centered: Boolean = false, size: Int = 16, modifier: Modifier = Modifier) {
    Text(value, modifier, color, size.sp, fontFamily = Nunito, fontWeight = FontWeight.Medium, lineHeight = (size * 1.35).sp,
        textAlign = if (centered) TextAlign.Center else TextAlign.Start)
}

@Composable
fun Tag(value: String, color: Color = Grape, background: Color = Lilac) {
    Text(value, Modifier.background(background, CircleShape).padding(horizontal = Space.item, vertical = Space.tight),
        color = color, fontSize = 13.sp, fontFamily = Nunito, fontWeight = FontWeight.ExtraBold, lineHeight = 17.sp)
}

/** A tactile button or card with a solid lower bevel, including a short physical press. */
@Composable
fun Tile(
    modifier: Modifier = Modifier, color: Color = Color.White, action: (() -> Unit)? = null,
    enabled: Boolean = true, radius: Int = ShapeSize.panel, padding: Dp = Space.panel, content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(radius.dp)
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val depth by animateFloatAsState(if (pressed) 3.5f else 0f, tween(80), label = "tryck")
    val haptic = LocalHapticFeedback.current
    val rise = 5.dp
    Box(modifier.fillMaxWidth().then(if (enabled) Modifier else Modifier.alpha(.66f))) {
        Spacer(Modifier.matchParentSize().padding(top = rise)
            .shadow(3.dp, shape, ambientColor = Ink, spotColor = Grape).background(foot(color), shape))
        Column(Modifier.fillMaxWidth().padding(bottom = rise).offset(y = depth.dp)
            .polishedFace(color, shape)
            .then(if (action != null) Modifier.clickable(source, null, enabled, role = Role.Button) {
                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                action()
            } else Modifier)
            .padding(padding), verticalArrangement = Arrangement.spacedBy(Space.tight), content = content)
    }
}

@Composable
fun CTA(label: String, color: Color = Grape, enabled: Boolean = true, action: () -> Unit) {
    val textColor = if (color == Grape || color == Ink) Color.White else Ink
    Tile(color = color, action = action, enabled = enabled, radius = ShapeSize.action, padding = Space.group) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
            Title(label, 19, textColor, centered = true, modifier = Modifier.weight(1f, fill = false))
            Spacer(Modifier.width(10.dp))
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = textColor,
                modifier = Modifier.size(28.dp).background(Color.White.copy(alpha = .23f), CircleShape).padding(3.dp))
        }
    }
}

@Composable
fun Header(label: String, back: () -> Unit, end: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.item), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = back, modifier = Modifier.shadow(3.dp, CircleShape).polishedFace(Color.White, CircleShape)) {
            Icon(Icons.AutoMirrored.Rounded.ArrowBack, "Tillbaka", tint = Ink)
        }
        Title(label, 24, modifier = Modifier.weight(1f))
        end()
    }
}

@Composable
fun Avatar(name: String, color: Color = Sun) {
    Box(Modifier.size(43.dp).polishedFace(color, CircleShape), contentAlignment = Alignment.Center) {
        Title(name.take(1).uppercase(), 21)
    }
}

@Composable
internal fun LetterBadge(label: String, color: Color, size: Int = 36) {
    Box(Modifier.size(size.dp).background(foot(color), CircleShape).padding(bottom = 2.dp)
        .polishedFace(color, CircleShape), contentAlignment = Alignment.Center) {
        Title(label, size / 2, Ink)
    }
}

@Composable
fun Bar(value: Float, color: Color = Grape) {
    Box(Modifier.fillMaxWidth().height(12.dp).clip(CircleShape)
        .background(Lilac).border(1.dp, Color.White, CircleShape).padding(2.dp)) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(value.coerceIn(0f, 1f))
            .background(Brush.horizontalGradient(listOf(lerp(color, Color.White, .27f), color)), CircleShape))
    }
}

@Composable
fun Owl(size: Int, modifier: Modifier = Modifier) {
    if (!ValueAnimator.areAnimatorsEnabled()) {
        Image(painterResource(R.drawable.owl), null, modifier.size(size.dp))
        return
    }
    val motion = rememberInfiniteTransition(label = "Uggla")
    val bob by motion.animateFloat(-3f, 4f, infiniteRepeatable(tween(1600, easing = FastOutSlowInEasing),
        RepeatMode.Reverse), label = "Sväva")
    Image(painterResource(R.drawable.owl), null, modifier.size(size.dp)
        .graphicsLayer { translationY = bob.dp.toPx(); rotationZ = bob * .65f })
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
