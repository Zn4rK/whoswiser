package com.whoswiser

import androidx.compose.material3.Typography
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.*
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

@OptIn(ExperimentalTextApi::class)
private val nunito = FontFamily(listOf(700, 800).map { weight ->
    Font(R.font.nunito, FontWeight(weight),
        variationSettings = FontVariation.Settings(FontVariation.weight(weight)))
})

/** Roles travel between the phone and the mirrored layout. Relative leading scales with fitted text. */
internal object QuizType {
    val body = TextStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Normal,
        fontSize = 16.sp, lineHeight = 1.45.em)
    val metadata = body.copy(fontSize = 14.sp, lineHeight = 1.35.em)
    val label = body.copy(fontSize = 15.sp, fontWeight = FontWeight.Medium, lineHeight = 1.3.em)
    val heading = label.copy(fontSize = 24.sp, lineHeight = 1.25.em, letterSpacing = (-.01).em)
    val topBar = heading.copy(fontSize = 20.sp)
    val category = label.copy(fontSize = 17.sp)
    val question = heading.copy(fontSize = 24.sp, lineHeight = 1.24.em)
    val choice = body.copy(fontSize = 18.sp, lineHeight = 1.28.em)
    val code = label.copy(fontSize = 24.sp, letterSpacing = .035.em, fontFeatureSettings = "tnum")

    // The owl's greeting, moving headline and game numbers are the only illustrated type treatments.
    val welcome = heading.copy(fontFamily = nunito, fontWeight = FontWeight.ExtraBold,
        fontSize = 36.sp, lineHeight = 1.15.em, letterSpacing = (-.02).em)
    val topic = heading.copy(fontFamily = nunito, fontWeight = FontWeight.Bold,
        fontSize = 22.sp, lineHeight = 1.18.em)
    val number = topic.copy(fontSize = 26.sp, fontFeatureSettings = "tnum")
    val score = number.copy(fontSize = 32.sp)
    val total = label.copy(fontSize = 18.sp, fontFeatureSettings = "tnum")
}

internal fun questionSize(text: String) = if (text.length > 78) 22 else 24

internal val gameTypography = Typography(
    headlineSmall = QuizType.heading,
    titleLarge = QuizType.topBar,
    titleMedium = QuizType.label.copy(fontSize = 18.sp),
    titleSmall = QuizType.label.copy(fontSize = 16.sp),
    bodyLarge = QuizType.body,
    bodyMedium = QuizType.body.copy(fontSize = 15.sp),
    bodySmall = QuizType.metadata,
    labelLarge = QuizType.label,
    labelMedium = QuizType.label.copy(fontSize = 14.sp),
    labelSmall = QuizType.label.copy(fontSize = 13.sp),
)
