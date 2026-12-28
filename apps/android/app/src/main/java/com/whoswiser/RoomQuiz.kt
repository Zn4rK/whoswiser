package com.whoswiser

import androidx.compose.runtime.*
import androidx.compose.ui.text.input.TextFieldValue
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*
import java.text.Normalizer

internal const val YEAR_QUIZ = "2026"
internal const val YEAR_QUESTIONS = 50
internal const val DEFAULT_YEAR_COUNT = 20
internal const val MAX_QUIZZES = 12
internal const val MAX_QUESTIONS = 20
internal const val MAX_QUIZ_TITLE = 48
internal const val MAX_QUESTION_TEXT = 180
internal const val MAX_CHOICE = 80
internal const val MAX_EXPLANATION = 240

/** The lobby shares only the title and kind. Only the host can receive a saved id. */
@Serializable data class RoomQuiz(val title: String, val kind: String, val id: String? = null) {
    val year get() = kind == YEAR_QUIZ
}

internal fun quizSelection(game: Int, id: String?, count: Int? = null) = buildJsonObject {
    put("game", game)
    put("quizId", id)
    if (id == YEAR_QUIZ) {
        require(count != null && count in 1..YEAR_QUESTIONS)
        put("count", count)
    }
}

@Serializable internal data class CustomQuestion(
    val text: String, val choices: List<String>, val correct: Int, val explanation: String? = null,
) {
    val duplicates get() = choices.map {
        Normalizer.normalize(it, Normalizer.Form.NFKC).replace(answerSpaces, " ").trim().lowercase()
    }.filter { it.isNotEmpty() }
        .let { it.size != it.distinct().size }
    fun validated(): CustomQuestion? {
        val note = explanation?.trim()?.ifEmpty { null }
        val clean = choices.map { it.trim() }
        if (!text.trim().fits(MAX_QUESTION_TEXT) || correct !in 0..3 || duplicates ||
            clean.size != 4 || clean.any { !it.fits(MAX_CHOICE) } || note?.fits(MAX_EXPLANATION) == false) return null
        return CustomQuestion(text.trim(), clean, correct, note)
    }
}

private val answerSpaces = Regex("[\\s\\p{Z}\\p{Cf}]+")
private fun String.fits(limit: Int) = length in 1..limit && none { it.isISOControl() || it == '\u2028' || it == '\u2029' }

@Serializable internal data class CustomQuiz(
    val title: String, val questions: List<CustomQuestion>, val id: String? = null,
) {
    val valid get() = title.trim().fits(MAX_QUIZ_TITLE) && questions.size in 1..MAX_QUESTIONS &&
        questions.all { it.validated() != null }
    fun payload(): JsonObject {
        require(valid)
        return wire.encodeToJsonElement(copy(title = title.trim(), questions = questions.map { it.validated()!! })).jsonObject
    }
}

internal data class PendingQuestion(val index: Int, val content: CustomQuestion)

/** Preserve unsaved changes in memory across rotation and lobby updates, never in the guest seat store. */
internal class QuizLibrary(room: Room? = null) {
    var yearInput by mutableStateOf(TextFieldValue(
        (room?.takeIf { it.quiz?.year == true }?.total ?: DEFAULT_YEAR_COUNT).toString()
    ))
    val yearCount get() = yearInput.text.toIntOrNull()?.takeIf { it in 1..YEAR_QUESTIONS }
    var saved by mutableStateOf<List<CustomQuiz>?>(null)
    var failed by mutableStateOf(false)
    var draft by mutableStateOf<CustomQuiz?>(null)
    var pending by mutableStateOf<PendingQuestion?>(null)

    private val blankQuiz = CustomQuiz("", emptyList())
    private val blankQuestion = CustomQuestion("", List(4) { "" }, -1)
    val dirty get() = pending?.let { it.content != (draft?.questions?.getOrNull(it.index) ?: blankQuestion) }
        ?: draft?.let { quiz -> quiz != (saved?.find { it.id == quiz.id } ?: blankQuiz) } ?: false

    fun edit(quiz: CustomQuiz = blankQuiz) {
        draft = quiz
        pending = null
    }

    fun editQuestion(index: Int) {
        val questions = draft?.questions ?: return
        if (index in 0..questions.size && index < MAX_QUESTIONS)
            pending = PendingQuestion(index, questions.getOrNull(index) ?: blankQuestion)
    }

    fun acceptQuestion() {
        val quiz = draft ?: return
        val (index, content) = pending ?: return
        val question = content.validated() ?: return
        val list = quiz.questions.toMutableList()
        if (index == list.size) list.add(question) else list[index] = question
        draft = quiz.copy(questions = list)
        pending = null
    }

    fun removeQuestion() {
        val quiz = draft ?: return
        val index = pending?.index ?: return
        draft = quiz.copy(questions = quiz.questions.filterIndexed { i, _ -> i != index })
        pending = null
    }
}
