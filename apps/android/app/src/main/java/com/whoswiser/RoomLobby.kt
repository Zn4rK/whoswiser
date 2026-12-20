package com.whoswiser

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

@Composable
internal fun Participation(game: Game, room: Room) {
    var editing by rememberSaveable { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Title("Jag spelar också", 18)
            if (room.playing) {
                TextButton(enabled = !game.busy, onClick = { editing = true }, contentPadding = PaddingValues(0.dp)) {
                    Copy(room.you.orEmpty(), Ink, size = 15, modifier = Modifier.weight(1f, fill = false))
                    Spacer(Modifier.width(Space.item))
                    Text("Byt namn")
                }
            } else Copy("Du leder bara quizet", size = 14)
        }
        Switch(checked = room.playing, enabled = !game.busy,
            onCheckedChange = { game.participate(room, it) },
            modifier = Modifier.semantics { contentDescription = "Jag spelar också" })
    }
    if (editing && room.playing) {
        var nick by rememberSaveable { mutableStateOf(room.you.orEmpty()) }
        val taken = room.players.any { it.name != room.you && it.name.equals(nick.trim(), ignoreCase = true) }
        AlertDialog(
            onDismissRequest = { if (!game.busy) editing = false },
            title = { Title("Byt namn", 24) },
            text = {
                OutlinedTextField(nick, { if (it.length <= 16) nick = it }, singleLine = true,
                    enabled = !game.busy, label = { Text("Namn i rummet") }, isError = taken,
                    shape = RoundedCornerShape(ShapeSize.field.dp),
                    supportingText = { Text(if (taken) "Namnet är upptaget." else "Ditt profilnamn ändras inte.") })
            },
            confirmButton = {
                Button(enabled = !game.busy && !taken && nick.isNotBlank() && nick.trim() != room.you, colors = inkButtonColors(),
                    onClick = { game.participate(room, true, nick) { editing = false } }) { Text("Spara") }
            },
            dismissButton = { TextButton(enabled = !game.busy, onClick = { editing = false }) { Text("Avbryt") } },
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
                Title("${room.questionCount} · ${voting.voters} har röstat", 18)
                if (!narrow) LeadingTopics(voting)
            }
            if (room.playing) Button(enabled = !game.busy, onClick = { editing = true },
                colors = ButtonDefaults.buttonColors(containerColor = Pink, contentColor = Ink),
                contentPadding = PaddingValues(horizontal = Space.group)) {
                Title(if (voting.mine == null) "Rösta" else "Ändra", 16, style = QuizType.action)
            }
        }
        if (narrow) LeadingTopics(voting)
    }
    if (editing && room.playing) Ballot(game, room, voting) { editing = false }
}

@Composable
private fun LeadingTopics(voting: Voting) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        TopicIcon(voting.leaders.firstOrNull()?.category ?: MIXED, 26)
        Copy(voting.summary, size = 15)
    }
}

/** Keep the local draft intact while votes from other phones arrive. */
@Composable
private fun Ballot(game: Game, room: Room, voting: Voting, close: () -> Unit) {
    val initial = voting.mine
    var topics by rememberSaveable { mutableStateOf(initial?.categories.orEmpty()) }
    var lastPicked by remember { mutableStateOf<String?>(null) }
    var preset by rememberSaveable { mutableStateOf(initial?.count?.takeIf { it in voting.counts }) }
    var custom by rememberSaveable { mutableStateOf(initial?.count?.takeUnless { it in voting.counts }?.toString().orEmpty()) }
    val count = custom.toIntOrNull() ?: preset
    val valid = voting.validCount(custom)
    val empty = topics.isEmpty() && count == null
    Dialog(onDismissRequest = { if (!game.busy) close() }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        val focus = LocalFocusManager.current
        Column(Modifier.widthIn(max = 540.dp).fillMaxWidth().safeDrawingPadding().imePadding().padding(Space.group)
            .surfaceFace(CanvasColor, RoundedCornerShape(ShapeSize.panel.dp))
            .padding(if (LocalDensity.current.fontScale > 1.15f) Space.item else Space.panel),
            verticalArrangement = Arrangement.spacedBy(Space.tight)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                GameArt(R.drawable.sofa, 40)
                Title("Din röst", 25, modifier = Modifier.weight(1f).padding(start = Space.tight))
                TextButton(enabled = !game.busy, onClick = {
                    topics = emptyList()
                    preset = null
                    custom = ""
                    focus.clearFocus()
                }) { Text("Rensa") }
            }
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(Space.item)) {
                Copy("Välj antal frågor, ämnen eller båda. Flest röster vinner.", size = 15)
                Title("Antal frågor", 19, modifier = Modifier.padding(top = Space.tight))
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
                                preset = if (active) null else value
                            }) { Title(value.toString(), 18, centered = true, modifier = Modifier.fillMaxWidth()) }
                    }
                }
                OutlinedTextField(custom, {
                    custom = it
                    preset = null
                }, Modifier.fillMaxWidth(), enabled = !game.busy, singleLine = true,
                    shape = RoundedCornerShape(ShapeSize.field.dp),
                    label = { Text("Eget antal (1–${voting.maxCount})") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), isError = !valid)
                if (!valid) Copy("Välj ett heltal mellan 1 och ${voting.maxCount}.", Color(0xFFB32C38), size = 14)
                Row(Modifier.fillMaxWidth().padding(top = Space.tight), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    Title("Ämnen", 19, modifier = Modifier.weight(1f))
                    Copy(if (MIXED in topics) MIXED else "${topics.size} av 3 valda", Accent, size = 15)
                }
                Copy("Blandat ger frågor från alla ämnen.", size = 14)
                val ordered = remember(voting.categories) {
                    voting.categories.sortedWith(compareBy<String> { it != MIXED }
                        .then(java.text.Collator.getInstance(java.util.Locale.forLanguageTag("sv-SE"))))
                }
                // Keep the 24 topic labels readable on narrow displays.
                val columns = if (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp < 490 ||
                    LocalDensity.current.fontScale > 1.15f) 1 else 2
                ordered.chunked(columns).forEach { pair ->
                    Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                        pair.forEach { topic ->
                            val active = topic in topics
                            Tile(modifier = Modifier.weight(1f).semantics { selected = active },
                                color = if (active) Pink else Color.White, padding = Space.item, radius = ShapeSize.field,
                                enabled = !game.busy && (active || topic == MIXED || topics.size < 3),
                                action = {
                                    focus.clearFocus()
                                    topics = topics.toggleCategory(topic)
                                    lastPicked = topic.takeIf { it in topics }
                                }) {
                                Row(Modifier.fillMaxHeight().heightIn(min = 36.dp), verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                                    if (active && topic == lastPicked) SelectedTopic(topic) else TopicIcon(topic)
                                    Title(topic, 16, modifier = Modifier.weight(1f), style = QuizType.category)
                                    if (active) Icon(Icons.Rounded.Check, null, Modifier.size(20.dp), tint = Ink)
                                }
                            }
                        }
                        if (pair.size < columns) Spacer(Modifier.weight(1f))
                    }
                }
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween) {
                TextButton(enabled = !game.busy, onClick = close) { Text("Avbryt") }
                Button(enabled = valid && !game.busy && (!empty || initial != null), colors = inkButtonColors(),
                    onClick = { game.vote(room, RoomVote(topics, count), close) }) {
                    Text(if (empty && initial != null) "Ta bort röst" else "Spara röst")
                }
            }
        }
    }
}
