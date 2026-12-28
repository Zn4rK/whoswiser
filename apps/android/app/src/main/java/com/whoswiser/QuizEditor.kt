package com.whoswiser

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddCircle
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp

@Composable
internal fun EditQuiz(library: QuizLibrary, quiz: CustomQuiz, enabled: Boolean) {
    Copy(txt(R.string.quiz_privacy), size = 15)
    QuizField(quiz.title, txt(R.string.quiz_title), MAX_QUIZ_TITLE, enabled = enabled, done = true) {
        library.draft = quiz.copy(title = it)
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Title(txt(R.string.quiz_questions), 19, modifier = Modifier.weight(1f).semantics { heading() })
        Tag("${quiz.questions.size} / $MAX_QUESTIONS")
    }
    quiz.questions.forEachIndexed { index, question ->
        Tile(enabled = enabled, action = { library.editQuestion(index) }, padding = Space.item, radius = ShapeSize.action) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                Tag((index + 1).toString())
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                    Title(question.text, 17)
                    Copy(txt(R.string.correct_answer, question.choices[question.correct]), Good, size = 15)
                }
                Icon(Icons.Rounded.Edit, txt(R.string.edit), tint = Accent, modifier = Modifier.size(20.dp))
            }
        }
    }
    if (quiz.questions.size < MAX_QUESTIONS) {
        Tile(color = Mist, action = { library.editQuestion(quiz.questions.size) }, enabled = enabled,
            padding = Space.item, radius = ShapeSize.action) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                Icon(Icons.Rounded.AddCircle, null, tint = Accent)
                Title(txt(R.string.add_question), 17, Accent, style = QuizType.action)
            }
        }
    }
}

@Composable
internal fun EditQuestion(question: CustomQuestion, change: (CustomQuestion) -> Unit) {
    QuizField(question.text, txt(R.string.quiz_question), MAX_QUESTION_TEXT, lines = 3) {
        change(question.copy(text = it))
    }
    Copy(txt(R.string.mark_correct), size = 15)
    Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(Space.tight)) {
        question.choices.forEachIndexed { index, answer ->
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.micro)) {
                val label = txt(R.string.quiz_choice, 'A' + index)
                RadioButton(selected = question.correct == index,
                    onClick = { change(question.copy(correct = index)) },
                    colors = RadioButtonDefaults.colors(selectedColor = Accent),
                    modifier = Modifier.semantics { contentDescription = txt(R.string.correct_answer, label) })
                QuizField(answer, label, MAX_CHOICE, lines = 2) { value ->
                    change(question.copy(choices = question.choices.toMutableList().apply { set(index, value) }))
                }
            }
        }
    }
    if (question.duplicates) Copy(txt(R.string.quiz_duplicates), ErrorText, size = 15)
    QuizField(question.explanation.orEmpty(), txt(R.string.quiz_explanation), MAX_EXPLANATION, lines = 4, done = true) {
        change(question.copy(explanation = it.ifEmpty { null }))
    }
}

@Composable
private fun QuizField(
    text: String, label: String, limit: Int, lines: Int = 1, enabled: Boolean = true,
    done: Boolean = false, onChange: (String) -> Unit,
) {
    OutlinedTextField(text, { input ->
        // Soft wrap for long prompts. The wire format uses one line of plain text per field.
        onChange(input.replace(Regex("[\\p{Cc}\\p{Zl}\\p{Zp}]+"), " "))
    }, Modifier.fillMaxWidth(), enabled = enabled, singleLine = lines == 1, maxLines = lines,
        shape = RoundedCornerShape(ShapeSize.field.dp), label = { Text(label) },
        isError = text.trim().length > limit,
        supportingText = if (text.length < limit - 10) null else ({
            Text("${text.length} / $limit")
        }),
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences,
            imeAction = if (done) ImeAction.Done else ImeAction.Next))
}
