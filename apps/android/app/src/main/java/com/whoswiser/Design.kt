package com.whoswiser

import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import android.animation.ValueAnimator
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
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
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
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

val Cream = Color(0xFFFFF9EF)
val Ink = Color(0xFF211941)
val Grape = Color(0xFF6842ED)
val Sun = Color(0xFFFFCF4A)
val Mint = Color(0xFF52E2B4)
val Coral = Color(0xFFFF756B)
val Lilac = Color(0xFFEDE7FF)
val Muted = Color(0xFF6D6582)
val Edge = Color(0xFFE6DFD7)
val Good = Color(0xFF007758)
val palette = listOf(Sun, Mint, Coral, Lilac)

@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun Wordmark(modifier: Modifier = Modifier, large: Boolean = false) {
    val name = stringResource(R.string.app_name)
    val title = buildAnnotatedString {
        append(name)
        if (name.endsWith('?')) addStyle(SpanStyle(color = Grape), name.lastIndex, name.length)
    }
    BasicText(title, modifier, style = TextStyle(fontFamily = Nunito, fontWeight = FontWeight.Black,
        color = Ink, lineHeight = 1.16.em, letterSpacing = (-.05).em,
        textAlign = if (large) TextAlign.Center else TextAlign.Start),
        maxLines = 1, autoSize = TextAutoSize.StepBased(16.sp, if (large) 52.sp else 31.sp, 1.sp))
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
    Text(value, Modifier.background(background, CircleShape).padding(horizontal = 12.dp, vertical = 6.dp),
        color = color, fontSize = 13.sp, fontFamily = Nunito, fontWeight = FontWeight.ExtraBold, lineHeight = 17.sp)
}

/** A tactile button or card with a solid lower bevel, including a short physical press. */
@Composable
fun Tile(
    modifier: Modifier = Modifier, color: Color = Color.White, action: (() -> Unit)? = null,
    enabled: Boolean = true, radius: Int = 24, padding: Int = 18, content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(radius.dp)
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val depth by animateFloatAsState(if (pressed) 3.5f else 0f, tween(80), label = "tryck")
    val shade = if (color == Color.White) Edge else lerp(color, Ink, .32f)
    val haptic = LocalHapticFeedback.current
    Box(modifier.fillMaxWidth().alpha(if (enabled) 1f else .56f)) {
        Spacer(Modifier.matchParentSize().padding(top = 5.dp).background(shade, shape))
        Column(Modifier.fillMaxWidth().padding(bottom = 5.dp).offset(y = depth.dp)
            .clip(shape).background(color)
            .then(if (color == Color.White) Modifier.border(1.dp, Edge, shape) else Modifier)
            .then(if (action != null) Modifier.clickable(source, null, enabled, role = Role.Button) {
                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                action()
            } else Modifier)
            .padding(padding.dp), verticalArrangement = Arrangement.spacedBy(6.dp), content = content)
    }
}

@Composable
fun CTA(label: String, color: Color = Grape, enabled: Boolean = true, action: () -> Unit) {
    val textColor = if (color == Grape || color == Ink) Color.White else Ink
    Tile(color = color, action = action, enabled = enabled, radius = 19, padding = 15) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
            Title(label, 19, textColor, centered = true, modifier = Modifier.weight(1f, fill = false))
            Spacer(Modifier.width(10.dp))
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = textColor)
        }
    }
}

@Composable
fun Header(label: String, back: () -> Unit, end: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = back, modifier = Modifier.background(Lilac, CircleShape)) {
            Icon(Icons.AutoMirrored.Rounded.ArrowBack, "Tillbaka", tint = Ink)
        }
        Title(label, 24, modifier = Modifier.weight(1f))
        end()
    }
}

@Composable
fun Avatar(name: String, color: Color = Sun) {
    Box(Modifier.size(48.dp).background(color, CircleShape), contentAlignment = Alignment.Center) {
        Title(name.take(1).uppercase(), 22)
    }
}

@Composable
fun Bar(value: Float, color: Color = Grape) {
    Box(Modifier.fillMaxWidth().height(9.dp).clip(CircleShape).background(Lilac)) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(value.coerceIn(0f, 1f)).background(color, CircleShape))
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

enum class Emblem { Spark, Bolt, Crown, TV }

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
                Emblem.Crown -> {
                    p.moveTo(3f, 11f); p.lineTo(12f, 19f); p.lineTo(20f, 6f)
                    p.lineTo(28f, 19f); p.lineTo(37f, 11f); p.lineTo(33f, 29f); p.lineTo(7f, 29f)
                    drawLine(color, Offset(9f, 34f), Offset(31f, 34f), 3f, StrokeCap.Round)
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
