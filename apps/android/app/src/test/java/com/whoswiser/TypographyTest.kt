package com.whoswiser

import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import org.junit.Assert.*
import org.junit.Test

class TypographyTest {
    @Test fun gameplayAndReadingUseSystemTextAtTwoWeights() {
        for (role in listOf(QuizType.body, QuizType.choice, QuizType.metadata)) {
            assertEquals(FontFamily.SansSerif, role.fontFamily)
            assertEquals(FontWeight.Normal, role.fontWeight)
        }
        for (role in listOf(QuizType.label, QuizType.heading, QuizType.topBar, QuizType.question, QuizType.category)) {
            assertEquals(FontFamily.SansSerif, role.fontFamily)
            assertEquals(FontWeight.Medium, role.fontWeight)
        }
        assertEquals(20.sp, QuizType.topBar.fontSize)
        assertEquals(18.sp, QuizType.choice.fontSize)
        assertEquals(24, questionSize("Vilken stad ligger längst norrut?"))
        assertEquals(22, questionSize("En lång fråga ".repeat(7)))
    }

    @Test fun onlyGreetingUsesHeaviestWeightAndScoreboardKeepsAlignedDigits() {
        assertEquals(FontWeight.ExtraBold, QuizType.welcome.fontWeight)
        assertNotEquals(QuizType.body.fontFamily, QuizType.topic.fontFamily)
        for (role in listOf(QuizType.topic, QuizType.number, QuizType.score)) {
            assertEquals(QuizType.welcome.fontFamily, role.fontFamily)
            assertEquals(FontWeight.Bold, role.fontWeight)
        }
        assertEquals("tnum", QuizType.number.fontFeatureSettings)
        assertEquals("tnum", QuizType.total.fontFeatureSettings)
    }
}
