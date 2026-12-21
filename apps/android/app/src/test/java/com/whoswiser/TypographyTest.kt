package com.whoswiser

import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.junit.Assert.*
import org.junit.Test

class TypographyTest {
    @Test fun homeReservesRoomForEachShortcutAboveTheTabs() {
        val daily = HomeLayout(720.dp, hasTurn = false, hasResume = false)
        val resume = HomeLayout(720.dp, hasTurn = false, hasResume = true)
        val both = HomeLayout(840.dp, hasTurn = true, hasResume = true)
        assertEquals(76f + daily.gap.value, (daily.modesHeight - resume.modesHeight).value, 0.1f)
        // Wordmark, player header, three shortcuts and six gaps plus the two mode rows.
        val used = both.brand * (177f / 1010f) + 48.dp + 76.dp * 3 + both.gap * 6 + both.inset * 2 + both.modesHeight
        assertEquals(840f, used.value, 0.1f)
        assertEquals(348.dp, HomeLayout(380.dp, hasTurn = false, hasResume = false).modesHeight)
        assertEquals(498.dp, HomeLayout(1100.dp, hasTurn = false, hasResume = false).modesHeight)
    }

    @Test fun sharedVariableFamilyCoversAllRolesAndMaterialDefaults() {
        val family = requireNotNull(QuizType.body.fontFamily)
        assertNotEquals(FontFamily.SansSerif, family)
        val material = with(gameTypography) {
            listOf(displayLarge, displayMedium, displaySmall, headlineLarge, headlineMedium, headlineSmall,
                titleLarge, titleMedium, titleSmall, bodyLarge, bodyMedium, bodySmall, labelLarge, labelMedium, labelSmall)
        }
        for (role in material + listOf(QuizType.category, QuizType.choice, QuizType.question, QuizType.code)) {
            assertEquals(family, role.fontFamily)
        }
    }

    @Test fun readingAndGameplayShareReadingWeights() {
        assertEquals(FontWeight.Normal, QuizType.body.fontWeight)
        assertEquals(FontWeight.Normal, QuizType.metadata.fontWeight)
        assertEquals(FontWeight.Medium, QuizType.choice.fontWeight)
        assertEquals(FontWeight.Medium, QuizType.label.fontWeight)
        assertEquals(FontWeight(625), QuizType.question.fontWeight)
        assertEquals(FontWeight.SemiBold, QuizType.topic.fontWeight)
        assertEquals(17.sp, QuizType.topic.fontSize)
        assertEquals(FontWeight.Bold, QuizType.heading.fontWeight)
        assertEquals(FontWeight.SemiBold, QuizType.action.fontWeight)
        assertEquals(QuizType.action, gameTypography.labelLarge)
        assertEquals(20.sp, QuizType.topBar.fontSize)
        assertEquals(18.sp, QuizType.choice.fontSize)
        assertEquals(24, questionSize("Vilken stad ligger längst norrut?"))
        assertEquals(22, questionSize("En lång fråga ".repeat(7)))
    }

    @Test fun headingsShareAWeightAndScoreboardKeepsAlignedDigits() {
        assertEquals(FontWeight.Bold, QuizType.welcome.fontWeight)
        assertEquals(QuizType.body.fontFamily, QuizType.topic.fontFamily)
        for (role in listOf(QuizType.number, QuizType.score)) {
            assertEquals(QuizType.welcome.fontFamily, role.fontFamily)
            assertEquals(FontWeight.Bold, role.fontWeight)
        }
        assertEquals("tnum", QuizType.number.fontFeatureSettings)
        assertEquals("tnum", QuizType.total.fontFeatureSettings)
    }
}
