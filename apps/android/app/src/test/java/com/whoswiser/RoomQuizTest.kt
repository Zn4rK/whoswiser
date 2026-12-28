package com.whoswiser

import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class RoomQuizTest : SwedishTextTest() {
    private val id = "2fcfba62-62c3-4953-91f7-c16b4046eb67"
    private val question = CustomQuestion(" Hur många? ", listOf("Ett", "Två", "Tre", "Fyra"), 0, " ")
    private val quiz = CustomQuiz(" Mitt quiz ", listOf(question))

    @Test fun oneCorrectChoiceAndDistinctNonblankAnswersAreRequired() {
        assertTrue(quiz.valid)
        assertFalse(quiz.copy(title = " ").valid)
        assertFalse(quiz.copy(title = "x".repeat(49)).valid)
        assertFalse(quiz.copy(questions = emptyList()).valid)
        assertTrue(quiz.copy(questions = List(20) { question }).valid)
        assertFalse(quiz.copy(questions = List(21) { question }).valid)
        assertNull(question.copy(choices = listOf("a", "b", "c")).validated())
        assertNull(question.copy(choices = listOf("a", " b ", "B", "d")).validated())
        assertNull(question.copy(choices = listOf("X", "Åre", "A\u030are", "Y")).validated())
        assertNull(question.copy(choices = listOf("X", "New  York", "New York", "Y")).validated())
        assertNull(question.copy(choices = listOf("a", "b", "c", "  ")).validated())
        assertNull(question.copy(choices = listOf("a", "b", "c", "d".repeat(81))).validated())
        assertNull(question.copy(correct = -1).validated())
        assertNull(question.copy(correct = 4).validated())
        assertNull(question.copy(text = "q".repeat(181)).validated())
        assertNull(question.copy(text = "a\nb").validated())
        assertNull(question.copy(explanation = "q".repeat(241)).validated())
    }

    @Test fun createOmitsIdAndEmptyExplanationButAlwaysIncludesIndexZero() {
        assertEquals(wire.parseToJsonElement("""
            {"title":"Mitt quiz","questions":[{"text":"Hur många?","choices":["Ett","Två","Tre","Fyra"],"correct":0}]}
        """), quiz.payload())
        val edited = quiz.copy(id = id, questions = listOf(question.copy(explanation = " Förklaring ")))
        val saved = wire.decodeFromJsonElement<CustomQuiz>(edited.payload())
        assertEquals(id, saved.id)
        assertEquals("Förklaring", saved.questions.single().explanation)
    }

    @Test fun editorPreservesUnsavedEditsOutsideSavedListAndReplacesOnlyTheSelectedQuestion() {
        val original = wire.decodeFromJsonElement<CustomQuiz>(quiz.copy(id = id).payload())
        val library = QuizLibrary()
        library.saved = listOf(original)
        library.edit(original)
        assertFalse(library.dirty)
        library.editQuestion(1)
        library.acceptQuestion()
        assertNotNull(library.pending)
        library.pending = PendingQuestion(1, question.copy(text = "Andra frågan"))
        assertTrue(library.dirty)
        library.acceptQuestion()
        assertEquals(2, library.draft!!.questions.size)
        library.editQuestion(0)
        library.pending = PendingQuestion(0, question.copy(correct = 1))
        library.acceptQuestion()
        assertEquals(1, library.draft!!.questions[0].correct)
        assertEquals("Andra frågan", library.draft!!.questions[1].text)
        assertEquals(0, library.saved!!.single().questions.single().correct)
        library.editQuestion(1)
        library.removeQuestion()
        assertEquals(1, library.draft!!.questions.size)
    }

    @Test fun selectionUsesTheCurrentGameAndNullExplicitlyRestoresVoting() {
        assertEquals(wire.parseToJsonElement("""{"game":7,"quizId":null}"""), quizSelection(7, null))
        assertEquals(wire.parseToJsonElement("""{"game":2,"quizId":"2026"}"""), quizSelection(2, YEAR_QUIZ))
        assertEquals(wire.parseToJsonElement("""{"game":3,"quizId":"$id"}"""), quizSelection(3, id))
        val room = wire.decodeFromString<Room>("""
            {"code":"ABC234","phase":"lobby","index":-1,"total":20,"serverNow":400,"answered":0,
            "question":null,"correctChoice":null,"players":[],"quiz":{"kind":"2026","title":"Året 2026"}}
        """)
        assertTrue(room.quiz!!.year)
        assertNull(room.quiz.id)
        assertEquals("20 frågor", room.questionCount)
        assertNull(room.voting)
    }
}
