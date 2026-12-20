package com.whoswiser

import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import org.junit.Assert.*
import org.junit.Test

class TypographyTest {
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

    @Test fun readingAndGameplayUseDistinctLightWeights() {
        assertEquals(FontWeight.Normal, QuizType.body.fontWeight)
        assertEquals(FontWeight.Normal, QuizType.metadata.fontWeight)
        assertEquals(FontWeight(450), QuizType.choice.fontWeight)
        assertEquals(FontWeight.Medium, QuizType.label.fontWeight)
        assertEquals(FontWeight(550), QuizType.question.fontWeight)
        assertEquals(FontWeight.SemiBold, QuizType.topic.fontWeight)
        assertEquals(17.sp, QuizType.topic.fontSize)
        assertEquals(FontWeight.SemiBold, QuizType.heading.fontWeight)
        assertEquals(FontWeight.SemiBold, QuizType.action.fontWeight)
        assertEquals(QuizType.action, gameTypography.labelLarge)
        assertEquals(20.sp, QuizType.topBar.fontSize)
        assertEquals(18.sp, QuizType.choice.fontSize)
        assertEquals(24, questionSize("Vilken stad ligger längst norrut?"))
        assertEquals(22, questionSize("En lång fråga ".repeat(7)))
    }

    @Test fun onlyGreetingUsesHeaviestWeightAndScoreboardKeepsAlignedDigits() {
        assertEquals(FontWeight.ExtraBold, QuizType.welcome.fontWeight)
        assertEquals(QuizType.body.fontFamily, QuizType.topic.fontFamily)
        for (role in listOf(QuizType.number, QuizType.score)) {
            assertEquals(QuizType.welcome.fontFamily, role.fontFamily)
            assertEquals(FontWeight.Bold, role.fontWeight)
        }
        assertEquals("tnum", QuizType.number.fontFeatureSettings)
        assertEquals("tnum", QuizType.total.fontFeatureSettings)
    }
}
