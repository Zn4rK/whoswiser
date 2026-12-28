package com.whoswiser

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

@Composable
internal fun RoomQuizTile(room: Room, host: Game? = null) {
    val quiz = room.quiz
    Tile(color = if (quiz?.year == true) Butter else Mist,
        action = host?.let { it::openQuizzes }, enabled = host?.busy != true,
        radius = ShapeSize.action, padding = Space.item) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            TopicIcon(when {
                quiz == null -> MIXED
                quiz.year -> "Vardag och traditioner"
                else -> "Litteratur"
            }, 42)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title(quiz?.title ?: txt(R.string.choose_quiz), 19)
                Copy(when {
                    quiz == null -> txt(R.string.choose_quiz_hint)
                    host == null -> room.questionCount
                    else -> room.questionCount + " · " + txt(R.string.change_quiz)
                }, size = 15)
            }
            if (host != null) RowIndicator()
        }
    }
}

private enum class ConfirmQuiz { Discard, RemoveQuestion, Delete }

@Composable
internal fun QuizLibraryView(game: Game, library: QuizLibrary, room: Room?) {
    val draft = library.draft
    val pending = library.pending
    var confirm by remember(library) { mutableStateOf<ConfirmQuiz?>(null) }
    fun back() {
        when {
            game.busy -> return
            pending != null -> library.pending = null
            draft != null -> library.draft = null
            else -> game.closeQuizzes()
        }
    }
    val leave = {
        if (!game.busy && library.dirty) confirm = ConfirmQuiz.Discard else back()
    }
    Dialog(onDismissRequest = leave,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Column(Modifier.widthIn(max = Space.pageLimit).fillMaxWidth().safeDrawingPadding().imePadding()
            .padding(vertical = Space.tight).surfaceFace(CanvasColor, RoundedCornerShape(ShapeSize.panel.dp))
            .padding(horizontal = pageInset(), vertical = Space.item),
            verticalArrangement = Arrangement.spacedBy(Space.item)) {
            Header(when {
                pending != null -> txt(R.string.edit_question_number, pending.index + 1)
                draft != null -> txt(if (draft.id == null) R.string.new_quiz else R.string.edit_quiz)
                room != null -> txt(R.string.choose_quiz)
                else -> txt(R.string.my_quizzes)
            }, leave) {
                val removal = when {
                    pending != null -> ConfirmQuiz.RemoveQuestion.takeIf { pending.index in draft!!.questions.indices }
                    draft?.id != null -> ConfirmQuiz.Delete
                    else -> null
                }
                if (removal != null) IconButton(enabled = !game.busy, onClick = { confirm = removal }) {
                    Icon(Icons.Rounded.Delete, txt(if (pending != null) R.string.remove_question else R.string.delete_quiz),
                        tint = ErrorText)
                }
            }
            val listScroll = rememberScrollState()
            val quizScroll = rememberScrollState()
            val questionScroll = rememberScrollState()
            Column(Modifier.weight(1f, fill = false).verticalScroll(when {
                pending != null -> questionScroll
                draft != null -> quizScroll
                else -> listScroll
            }), verticalArrangement = Arrangement.spacedBy(Space.item)) {
                when {
                    pending != null -> EditQuestion(pending.content) { library.pending = pending.copy(content = it) }
                    draft != null -> EditQuiz(library, draft, !game.busy)
                    else -> QuizList(game, library, room)
                }
            }
            if (pending != null) {
                val existing = pending.index in draft!!.questions.indices
                CTA(txt(if (existing) R.string.update_question else R.string.add_question),
                    enabled = pending.content.validated() != null, action = library::acceptQuestion)
            } else if (draft != null) CTA(txt(when {
                game.busy -> R.string.saving
                room == null -> R.string.save_quiz
                else -> R.string.save_choose_quiz
            }), enabled = !game.busy && draft.valid) { game.saveQuiz(room) }
        }
        confirm?.let { action ->
            AlertDialog(onDismissRequest = { confirm = null }, title = {
                Title(when (action) {
                    ConfirmQuiz.Discard -> txt(R.string.discard_quiz_changes)
                    ConfirmQuiz.RemoveQuestion -> txt(R.string.remove_question_prompt)
                    ConfirmQuiz.Delete -> txt(R.string.confirm_delete, draft?.title)
                }, 23)
            }, text = if (action == ConfirmQuiz.Delete) ({
                Copy(txt(if (room?.quiz?.id != null && room.quiz.id == draft?.id)
                    R.string.delete_selected_quiz_hint else R.string.delete_quiz_hint))
            }) else null,
                dismissButton = { TextButton(onClick = { confirm = null }) { Text(txt(R.string.cancel)) } },
                confirmButton = {
                    Button(colors = ButtonDefaults.buttonColors(containerColor = ErrorText), onClick = {
                        confirm = null
                        when (action) {
                            ConfirmQuiz.Discard -> back()
                            ConfirmQuiz.RemoveQuestion -> library.removeQuestion()
                            ConfirmQuiz.Delete -> game.deleteQuiz(room)
                        }
                    }) { Text(txt(when (action) {
                        ConfirmQuiz.Discard -> R.string.discard_changes
                        ConfirmQuiz.RemoveQuestion -> R.string.remove
                        ConfirmQuiz.Delete -> R.string.action_delete
                    })) }
                })
        }
    }
}

@Composable
private fun QuizList(game: Game, library: QuizLibrary, room: Room?) {
    if (room != null) {
        ReadyQuiz(txt(R.string.quiz_voting), txt(R.string.quiz_voting_hint), MIXED, Color.White,
            room.quiz == null, !game.busy, onSelect = { game.chooseQuiz(room, null) })
        ReadyQuiz(txt(R.string.quiz_2026), txt(R.string.quiz_2026_hint, YEAR_QUESTIONS), "Vardag och traditioner",
            Butter, room.quiz?.year == true, !game.busy) {
            YearCountPicker(library, !game.busy) { game.chooseQuiz(room, YEAR_QUIZ) }
        }
        Title(txt(R.string.my_quizzes), 21, modifier = Modifier.padding(top = Space.tight).semantics { heading() })
    }
    val quizzes = library.saved
    when {
        game.guest -> {
            Copy(txt(R.string.quiz_account_prompt))
            CTA(txt(R.string.sign_in), enabled = !game.busy, action = game::signInForQuizzes)
        }
        library.failed -> {
            Copy(txt(R.string.quiz_fetch_error), ErrorText)
            CTA(txt(R.string.retry), enabled = !game.busy, action = game::openQuizzes)
        }
        quizzes == null -> Copy(txt(R.string.loading))
        else -> {
            if (room == null) Copy(txt(R.string.my_quizzes_play), size = 15)
            if (quizzes.size < MAX_QUIZZES) {
                Tile(color = Mist, action = { library.edit() }, enabled = !game.busy,
                    radius = ShapeSize.action, padding = Space.item) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                        TopicIcon("Litteratur", 36)
                        Title(txt(R.string.new_quiz), 18, Accent, modifier = Modifier.weight(1f))
                        Icon(Icons.Rounded.AddCircle, null, tint = Accent)
                    }
                }
            } else Copy(txt(R.string.quiz_limit, MAX_QUIZZES), size = 15)
            quizzes.forEach { quiz ->
                val selected = room?.quiz?.id != null && room.quiz.id == quiz.id
                Tile(radius = ShapeSize.action, padding = Space.item) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                        Column(Modifier.weight(1f).semantics { this.selected = selected }
                            .tilePress({
                                if (room == null) library.edit(quiz) else game.chooseQuiz(room, quiz.id)
                            }, !game.busy)) {
                            Title(quiz.title, 18)
                            Copy(questionCountLabel(quiz.questions.size), size = 15)
                        }
                        if (selected) Icon(Icons.Rounded.CheckCircle, txt(R.string.quiz_selected), tint = Accent)
                        IconButton({ library.edit(quiz) }, enabled = !game.busy) {
                            Icon(Icons.Rounded.Edit, txt(R.string.edit_quiz_title, quiz.title), tint = Accent)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReadyQuiz(
    label: String, hint: String, topic: String, color: Color, active: Boolean, enabled: Boolean,
    onSelect: (() -> Unit)? = null, controls: (@Composable ColumnScope.() -> Unit)? = null,
) {
    Tile(Modifier.semantics { selected = active }, color, action = onSelect, enabled = enabled,
        radius = ShapeSize.action, padding = Space.item) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            TopicIcon(topic, 40)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title(label, 18)
                Copy(hint, Ink, size = 15)
            }
            if (active) Icon(Icons.Rounded.CheckCircle, txt(R.string.quiz_selected), tint = Accent)
            else if (onSelect != null) RowIndicator()
        }
        controls?.invoke(this)
    }
}

private val yearPresets = listOf(5, 10, DEFAULT_YEAR_COUNT, 30, 40, YEAR_QUESTIONS)

@Composable
private fun YearCountPicker(library: QuizLibrary, enabled: Boolean, onSelect: () -> Unit) {
    val focus = LocalFocusManager.current
    val count = library.yearCount
    var editing by remember { mutableStateOf(false) }
    LaunchedEffect(editing) {
        // Select once when entering the field so typing replaces the current count.
        if (editing) library.yearInput = library.yearInput.copy(selection = TextRange(0, library.yearInput.text.length))
    }
    fun pick(value: Int) {
        focus.clearFocus()
        library.yearInput = TextFieldValue(value.toString())
    }

    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        Title(txt(R.string.question_count), 16, style = QuizType.label, modifier = Modifier.weight(1f))
        CountStep("−", txt(R.string.quiz_fewer), enabled && count != null && count > 1) {
            count?.let { pick(it - 1) }
        }
        OutlinedTextField(library.yearInput, { library.yearInput = it },
            Modifier.width(80.dp).onFocusChanged { editing = it.isFocused }
                .semantics { contentDescription = txt(R.string.question_count) },
            enabled = enabled, singleLine = true, isError = count == null && library.yearInput.text.isNotEmpty(),
            shape = RoundedCornerShape(ShapeSize.field.dp),
            colors = OutlinedTextFieldDefaults.colors(unfocusedContainerColor = Color.White, focusedContainerColor = Color.White),
            textStyle = QuizType.topBar.copy(textAlign = TextAlign.Center),
            placeholder = { Text("1–$YEAR_QUESTIONS", Modifier.fillMaxWidth(), textAlign = TextAlign.Center) },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }))
        CountStep("+", txt(R.string.quiz_more), enabled && count != null && count < YEAR_QUESTIONS) {
            count?.let { pick(it + 1) }
        }
    }

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val minimum = 48.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)
        val columns = if (maxWidth >= minimum * 6 + Space.micro * 5) 6 else 3
        Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            yearPresets.chunked(columns).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(Space.micro)) {
                    row.forEach { value ->
                        val active = count == value
                        Tile(Modifier.weight(1f).semantics {
                            selected = active
                            contentDescription = questionCountLabel(value)
                        }, color = if (active) Ink else Color.White, enabled = enabled, action = { pick(value) },
                            padding = Space.item, horizontalPadding = Space.micro, radius = ShapeSize.field) {
                            Title(if (value == YEAR_QUESTIONS) txt(R.string.quiz_all) else value.toString(),
                                17, if (active) Color.White else Ink, centered = true,
                                modifier = Modifier.fillMaxWidth(), style = QuizType.action)
                        }
                    }
                }
            }
        }
    }
    if (count == null) Copy(txt(R.string.count_limit, YEAR_QUESTIONS), ErrorText, size = 14)
    CTA(if (count == null) txt(R.string.choose_quiz) else txt(R.string.quiz_choose_count, questionCountLabel(count)),
        enabled = enabled && count != null) {
        focus.clearFocus()
        onSelect()
    }
}

@Composable
private fun CountStep(symbol: String, label: String, enabled: Boolean, step: () -> Unit) {
    Box(Modifier.size(48.dp).semantics { contentDescription = label }
        .tilePress(step, enabled).surfaceFace(Color.White, CircleShape), contentAlignment = Alignment.Center) {
        Title(symbol, 24)
    }
}
