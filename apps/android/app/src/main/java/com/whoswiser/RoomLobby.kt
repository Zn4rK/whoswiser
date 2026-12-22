package com.whoswiser

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddCircle
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

@Composable
internal fun Participation(game: Game, room: Room) {
    var editing by rememberSaveable { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            Title(txt(R.string.host_play), 18)
            Copy(room.you ?: txt(R.string.host_only), size = 14)
        }
        if (room.playing) {
            TextButton(enabled = !game.busy, onClick = { editing = true }, contentPadding = PaddingValues(0.dp)) {
                if (compactWidth()) Icon(Icons.Rounded.Edit, txt(R.string.change_name), tint = Accent)
                else Title(txt(R.string.change_name), 16, Accent, style = QuizType.label)
            }
        }
        Switch(checked = room.playing, enabled = !game.busy,
            onCheckedChange = { game.participate(room, it) },
            modifier = Modifier.semantics { contentDescription = txt(R.string.host_play) })
    }
    if (editing && room.playing) {
        var nick by rememberSaveable { mutableStateOf(room.you.orEmpty()) }
        val taken = room.players.any { it.name != room.you && it.name.equals(nick.trim(), ignoreCase = true) }
        AlertDialog(
            onDismissRequest = { if (!game.busy) editing = false },
            title = { Title(txt(R.string.change_name), 24) },
            text = {
                OutlinedTextField(nick, { if (it.length <= 16) nick = it }, singleLine = true,
                    enabled = !game.busy, label = { Text(txt(R.string.room_name)) }, isError = taken,
                    shape = RoundedCornerShape(ShapeSize.field.dp),
                    supportingText = { Text(if (taken) txt(R.string.name_taken) else txt(R.string.name_private)) })
            },
            confirmButton = {
                Button(enabled = !game.busy && !taken && nick.isNotBlank() && nick.trim() != room.you, colors = inkButtonColors(),
                    onClick = { game.participate(room, true, nick) { editing = false } }) { Text(txt(R.string.save)) }
            },
            dismissButton = { TextButton(enabled = !game.busy, onClick = { editing = false }) { Text(txt(R.string.cancel)) } },
        )
    }
}

@Composable
internal fun VoteSummary(game: Game, room: Room, voting: Voting) {
    var editing by rememberSaveable { mutableStateOf(false) }
    Tile(padding = Space.group, radius = ShapeSize.action) {
        val narrow = compactWidth() && room.playing
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.tight)) {
                Title(txt(R.string.vote_count, room.questionCount, voting.voters), 18)
                if (!narrow) LeadingTopics(voting)
            }
            if (room.playing) Button(enabled = !game.busy, onClick = { editing = true },
                colors = ButtonDefaults.buttonColors(containerColor = Mist, contentColor = Accent),
                contentPadding = PaddingValues(horizontal = Space.group)) {
                Title(if (voting.mine == null) txt(R.string.vote) else txt(R.string.edit), 16, Accent, style = QuizType.label)
            }
        }
        if (narrow) LeadingTopics(voting)
    }
    if (editing && room.playing) Ballot(game, room, voting) { editing = false }
}

@Composable
private fun LeadingTopics(voting: Voting) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        TopicIcon(voting.leaders.firstOrNull()?.category ?: MIXED, 24)
        Copy(voting.summary, size = 14)
    }
}

/** Keep the local draft intact while votes from other phones arrive. */
@Composable
internal fun Ballot(game: Game, room: Room, voting: Voting, close: () -> Unit) {
    val initial = voting.mine
    var topics by rememberSaveable { mutableStateOf(initial?.categories.orEmpty()) }
    var preset by rememberSaveable { mutableStateOf(initial?.count?.takeIf { it in voting.counts }) }
    var custom by rememberSaveable { mutableStateOf(initial?.count?.takeUnless { it in voting.counts }?.toString().orEmpty()) }
    var editingCount by rememberSaveable { mutableStateOf(custom.isNotEmpty()) }
    val count = custom.toIntOrNull() ?: preset
    val valid = voting.validCount(custom) && (!editingCount || custom.isNotEmpty())
    val empty = topics.isEmpty() && count == null
    Dialog(onDismissRequest = { if (!game.busy) close() },
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        val focus = LocalFocusManager.current
        val gutter = pageInset()
        Column(Modifier.widthIn(max = Space.pageLimit).fillMaxWidth().safeDrawingPadding().imePadding().padding(vertical = Space.tight)
            .surfaceFace(CanvasColor, RoundedCornerShape(ShapeSize.panel.dp))
            .padding(horizontal = gutter, vertical = Space.tight),
            verticalArrangement = Arrangement.spacedBy(Space.tight)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton(enabled = !game.busy, onClick = close) { Text(txt(R.string.cancel)) }
                Title(txt(R.string.your_vote), centered = true, modifier = Modifier.weight(1f).semantics { heading() }, style = QuizType.topBar)
                TextButton(enabled = !game.busy, onClick = {
                    topics = emptyList()
                    preset = null
                    custom = ""
                    editingCount = false
                    focus.clearFocus()
                }) { Text(txt(R.string.clear)) }
            }
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(Space.section)) {
                FeatureRow(Pink, { GameArt(R.drawable.sofa, it) }) {
                    Title(txt(R.string.most_votes), 26)
                    Copy(txt(R.string.vote_intro), Ink)
                }
                Title(txt(R.string.question_count), 22)
                Row(horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    voting.counts.forEach { value ->
                        val active = preset == value
                        Tile(modifier = Modifier.weight(1f).semantics { selected = active },
                            color = if (active) Pink else Color.White, padding = Space.item, horizontalPadding = Space.micro,
                            stroke = if (active) BorderStroke(2.dp, Ink) else faceBorder(Color.White),
                            radius = ShapeSize.field, enabled = !game.busy,
                            action = {
                                focus.clearFocus()
                                custom = ""
                                editingCount = false
                                preset = if (active) null else value
                            }) { Title(value.toString(), 18, centered = true, modifier = Modifier.fillMaxWidth()) }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    val range = "1–${voting.maxCount}"
                    Box(Modifier.weight(1f)) {
                        TextButton(enabled = !game.busy, onClick = {
                            focus.clearFocus()
                            custom = ""
                            preset = null
                            editingCount = !editingCount
                        }) {
                            Icon(if (editingCount) Icons.Rounded.CheckCircle else Icons.Rounded.AddCircle, null, tint = Accent)
                            Spacer(Modifier.width(Space.tight))
                            Title(txt(R.string.custom_count), 16, Accent, style = QuizType.label)
                        }
                    }
                    if (editingCount) {
                        val requester = remember { FocusRequester() }
                        OutlinedTextField(custom, { custom = it }, Modifier.width(112.dp).focusRequester(requester)
                            .semantics { contentDescription = txt(R.string.custom_questions) }, enabled = !game.busy, singleLine = true,
                            shape = RoundedCornerShape(ShapeSize.field.dp), placeholder = { Text(range) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
                            keyboardActions = KeyboardActions(onDone = { focus.clearFocus() }),
                            isError = custom.isNotEmpty() && !valid)
                        LaunchedEffect(Unit) { if (custom.isEmpty()) requester.requestFocus() }
                    } else Copy(range, size = 14)
                }
                if (!valid && custom.isNotEmpty()) Copy(txt(R.string.count_limit, voting.maxCount), Color(0xFFB32C38), size = 14)
                Column(verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                        Title(txt(R.string.topics), 22, modifier = Modifier.weight(1f))
                        Copy(if (MIXED in topics) topicName(MIXED) else txt(R.string.topics_selected, topics.size), Accent, size = 15)
                    }
                    Copy(txt(R.string.mixed_help), size = 14)
                }
                BallotTopics(voting.categories, topics, enabled = !game.busy) { topic ->
                    focus.clearFocus()
                    topics = topics.toggleCategory(topic)
                }
            }
            Button(enabled = valid && !game.busy && (!empty || initial != null), colors = inkButtonColors(),
                modifier = Modifier.fillMaxWidth().heightIn(min = 54.dp),
                onClick = { game.vote(room, RoomVote(topics, count), close) }) {
                Text(if (empty && initial != null) txt(R.string.remove_vote) else txt(R.string.save_vote), style = QuizType.action, fontSize = 17.sp)
                Spacer(Modifier.width(Space.item))
                Icon(Icons.Rounded.Check, null, Modifier.size(22.dp))
            }
        }
    }
}

@Composable
private fun BallotTopics(categories: List<String>, topics: List<String>, enabled: Boolean, onToggle: (String) -> Unit) {
    val press = remember { IconPress() }
    val ordered = remember(categories) {
        categories.sortedWith(compareBy<String> { it != MIXED }
            .then(topicComparator()))
    }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val minimum = 132.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)
        val columns = ((maxWidth + Space.item) / (minimum + Space.item)).toInt().coerceIn(1, 3)
        Column(verticalArrangement = Arrangement.spacedBy(Space.item)) {
            ordered.chunked(columns).forEach { row ->
                Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                    row.forEach { topic ->
                        val active = topic in topics
                        Tile(modifier = Modifier.weight(1f).fillMaxHeight().semantics { selected = active },
                            color = if (active) Pink else Color.White, padding = Space.item, radius = ShapeSize.action,
                            stroke = if (active) BorderStroke(2.dp, Ink) else faceBorder(Color.White),
                            enabled = enabled && (active || topic == MIXED || topics.size < 3),
                            action = {
                                onToggle(topic)
                                press.play(topic)
                            }) {
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween) {
                                TopicIcon(topic, 40, progress = press.progress(topic))
                                if (active) Icon(Icons.Rounded.CheckCircle, null, Modifier.size(20.dp), tint = Accent)
                            }
                            Text(topicName(topic), color = Ink, style = QuizType.category, fontSize = 16.sp, minLines = 2)
                        }
                    }
                    repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}
