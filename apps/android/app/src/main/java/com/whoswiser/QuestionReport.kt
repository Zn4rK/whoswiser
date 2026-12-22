package com.whoswiser

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Keep next and report available even while reading a long explanation. */
@Composable
internal fun QuestionActions(game: Game, page: Screen) {
    val bounds = Modifier.widthIn(max = Space.pageLimit).fillMaxWidth()
        .padding(horizontal = pageInset(), vertical = Space.item)
    if (page is Screen.Couch && page.hosting && page.room.phase == "reveal" && page.room.question != null) {
        Box(bounds) { CTA(page.room.advanceLabel(game.advancing), enabled = !game.busy) { game.advance(page.room) } }
        return
    }
    if (page !is Screen.Play) return
    val answer = page.answer ?: return
    val label = when {
        !answer.done -> txt(R.string.next_question)
        page.route.startsWith("duels/") -> txt(R.string.return_duel)
        else -> txt(R.string.see_results)
    }
    var open by rememberSaveable(answer.questionId) { mutableStateOf(false) }
    val reported = page.report != null
    Row(bounds, verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Space.item)) {
        Box(Modifier.weight(1f)) {
            val loading = if (answer.done) txt(R.string.loading) else txt(R.string.loading_question)
            CTA(if (!open && game.busy) loading else label, enabled = !game.busy) { game.next(page) }
        }
        IconButton(onClick = { open = true }, enabled = !reported && !game.busy,
            modifier = Modifier.size(56.dp).background(if (reported) CorrectTint else Mist, CircleShape)
                .semantics { contentDescription = if (reported) txt(R.string.reported) else txt(R.string.report_question) }) {
            if (reported) Icon(Icons.Rounded.Check, null, tint = Good)
            else HomeIcon(HomeSymbol.Flag, 23, Accent)
        }
    }
    if (open) QuestionReport(game, page) { open = false }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun QuestionReport(game: Game, page: Screen.Play, close: () -> Unit) {
    val result = page.report
    val sending = game.busy && result == null
    val blocked by rememberUpdatedState(sending)
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true,
        confirmValueChange = { it != SheetValue.Hidden || !blocked })
    var reason by rememberSaveable { mutableStateOf<String?>(null) }
    var note by rememberSaveable { mutableStateOf("") }
    var attempted by rememberSaveable { mutableStateOf(false) }
    ModalBottomSheet(onDismissRequest = { if (!blocked) close() }, sheetState = sheet, containerColor = CanvasColor,
        shape = RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp), tonalElevation = 0.dp) {
        val focus = LocalFocusManager.current
        val inline = LocalConfiguration.current.screenHeightDp < 480 && WindowInsets.ime.getBottom(LocalDensity.current) > 0
        val tooLong = note.length > REPORT_LIMIT
        @Composable fun Submit() {
            val issue = page.reportIssue?.takeIf { attempted }
            issue?.let {
                Copy(it, ErrorText, size = 15, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
            }
            Button(onClick = {
                focus.clearFocus()
                if (result != null) close()
                else reason?.let { attempted = true; game.report(page, it, note) }
            }, enabled = !sending && (result != null || (reason != null && !tooLong)),
                modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Accent, contentColor = Color.White)) {
                Text(when {
                    result != null -> txt(R.string.done)
                    sending -> txt(R.string.sending)
                    issue != null -> txt(R.string.retry)
                    else -> txt(R.string.send_report)
                }, style = QuizType.action)
                Spacer(Modifier.width(Space.tight))
                Icon(if (result != null) Icons.Rounded.Check else Icons.AutoMirrored.Rounded.Send, null, Modifier.size(19.dp))
            }
        }
        Column(Modifier.fillMaxWidth().imePadding().padding(horizontal = pageInset()).padding(bottom = Space.group),
            verticalArrangement = Arrangement.spacedBy(Space.item)) {
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(Space.group)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                    Box(Modifier.size(44.dp).background(if (result == null) Mist else CorrectTint, CircleShape),
                        contentAlignment = Alignment.Center) {
                        if (result == null) HomeIcon(HomeSymbol.Flag, 24, Accent)
                        else Icon(Icons.Rounded.Check, null, tint = Good)
                    }
                    val title = when (result?.accepted) {
                        null -> txt(R.string.report_question)
                        true -> txt(R.string.thanks)
                        false -> txt(R.string.already_reported)
                    }
                    Title(title, 23, modifier = Modifier.weight(1f).semantics {
                        heading()
                        liveRegion = LiveRegionMode.Polite
                    })
                    IconButton(onClick = close, enabled = !sending, modifier = Modifier.background(Color.White, CircleShape)) {
                        Icon(Icons.Rounded.Close, txt(R.string.close), tint = Ink)
                    }
                }
                if (result != null) {
                    Copy(if (result.accepted) txt(R.string.report_received)
                        else txt(R.string.duplicate_report), Ink)
                } else {
                    Text(page.question.question, style = QuizType.body, color = Muted, maxLines = 3,
                        overflow = TextOverflow.Ellipsis)
                    Column(Modifier.fillMaxWidth().selectableGroup().clip(RoundedCornerShape(22.dp)).background(Color.White)) {
                        questionReasons.entries.forEachIndexed { index, (id, label) ->
                            if (index > 0) HorizontalDivider(Modifier.padding(horizontal = Space.group), color = Edge)
                            val chosen = reason == id
                            Row(Modifier.fillMaxWidth().background(if (chosen) Mist else Color.White)
                                .selectable(selected = chosen, enabled = !sending,
                                role = Role.RadioButton, onClick = { focus.clearFocus(); reason = id })
                                .heightIn(min = 50.dp).padding(horizontal = Space.group, vertical = Space.tight),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                                Title(txt(label), 17, if (chosen) Accent else Ink, style = QuizType.label,
                                    modifier = Modifier.weight(1f))
                                RadioButton(chosen, onClick = null, enabled = !sending)
                            }
                        }
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(Space.tight)) {
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                            Text(buildAnnotatedString {
                                append(txt(R.string.comment_heading))
                                withStyle(SpanStyle(color = Muted, fontSize = 15.sp)) { append(txt(R.string.optional)) }
                            }, Modifier.weight(1f), color = Ink, style = QuizType.label, fontSize = 17.sp)
                            Text("${note.length}/$REPORT_LIMIT", style = QuizType.metadata, color = if (tooLong) ErrorText else Muted)
                        }
                        OutlinedTextField(note, { note = it },
                            Modifier.fillMaxWidth().semantics { contentDescription = txt(R.string.comment) },
                            enabled = !sending, minLines = 2, maxLines = 5, isError = tooLong,
                            shape = RoundedCornerShape(ShapeSize.field.dp),
                            colors = OutlinedTextFieldDefaults.colors(focusedContainerColor = Color.White,
                                unfocusedContainerColor = Color.White, unfocusedBorderColor = Color.Transparent),
                            placeholder = { Text(txt(R.string.comment_example)) },
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences,
                                imeAction = ImeAction.Done),
                            keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }))
                        if (tooLong) Copy(txt(R.string.comment_limit, REPORT_LIMIT), ErrorText, size = 14)
                    }
                }
                if (inline) Submit()
            }
            if (!inline) Submit()
        }
    }
}
