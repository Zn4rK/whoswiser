package com.whoswiser

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

@Composable
internal fun ChallengeButton(
    game: Game, social: Social, person: Person, modifier: Modifier = Modifier, iconOnly: Boolean = false,
) {
    var confirming by remember(person.id) { mutableStateOf(false) }
    val press = remember(person.id) { IconPress() }
    val enabled = !game.busy && !social.acting && social.pending(person.id) == null
    Row(modifier.tilePress({ press.play(); confirming = true }, enabled)
        .surfaceFace(Mint, androidx.compose.foundation.shape.CircleShape)
        .then(if (iconOnly) Modifier.semantics { contentDescription = txt(R.string.challenge) } else Modifier)
        .padding(horizontal = if (iconOnly) 10.dp else Space.item, vertical = Space.tight),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
        GameArt(R.drawable.duel, 28, press = press)
        if (!iconOnly) {
            Spacer(Modifier.width(Space.tight))
            Title(txt(R.string.challenge), 16, style = QuizType.action)
        }
    }
    if (confirming) AlertDialog(
        onDismissRequest = { confirming = false },
        title = { Title(txt(R.string.confirm_challenge, person.name), 23) },
        text = { Copy(txt(R.string.challenge_info)) },
        confirmButton = {
            Button(onClick = {
                confirming = false
                if (social.chat == null) game.chat(person.id)
                social.chat?.takeIf { it.id == person.id }?.let { social.send(it, null) }
            }, enabled = enabled, colors = inkButtonColors()) { Text(txt(R.string.send_challenge)) }
        },
        dismissButton = { TextButton(onClick = { confirming = false }) { Text(txt(R.string.cancel)) } },
    )
}

@Composable
internal fun PlayerMenu(social: Social, person: Person, message: ChatMessage? = null) {
    var expanded by remember(person.id, message?.id) { mutableStateOf(false) }
    var selected by remember(person.id, message?.id) { mutableStateOf<String?>(null) }
    Box {
        IconButton(onClick = { expanded = true }, enabled = !social.acting) {
            Icon(Icons.Rounded.MoreVert, if (message == null) txt(R.string.player_options, person.name) else txt(R.string.message_options), tint = Ink)
        }
        DropdownMenu(expanded, onDismissRequest = { expanded = false }) {
            DropdownMenuItem(text = { Text(txt(R.string.report)) }, onClick = { expanded = false; selected = "report" })
            if (person.relation != "blocked") {
                DropdownMenuItem(text = { Text(txt(R.string.block)) }, onClick = { expanded = false; selected = "block" })
            }
            if (message == null && person.relation == "friend") {
                DropdownMenuItem(text = { Text(txt(R.string.remove_friend)) }, onClick = { expanded = false; selected = "remove" })
            }
        }
    }
    when (val choice = selected) {
        null -> Unit
        "report" -> ReportDialog(social, person, message) { selected = null }
        else -> {
            val block = choice == "block"
            AlertDialog(onDismissRequest = { selected = null },
                title = { Title(if (block) txt(R.string.confirm_block, person.name) else txt(R.string.confirm_unfriend, person.name), 23) },
                text = {
                    Copy(if (block) txt(R.string.block_warning)
                    else txt(R.string.unfriend_warning))
                },
                confirmButton = {
                    Button(onClick = { selected = null; social.change(person, choice) }, enabled = !social.acting) {
                        Text(if (block) txt(R.string.block) else txt(R.string.remove))
                    }
                },
                dismissButton = { TextButton(onClick = { selected = null }) { Text(txt(R.string.cancel)) } })
        }
    }
}

private val reasons = mapOf(
    "harassment" to R.string.harassment,
    "spam" to R.string.spam,
    "inappropriate" to R.string.inappropriate,
    "other" to R.string.other,
)

@Composable
private fun ReportDialog(social: Social, person: Person, message: ChatMessage?, close: () -> Unit) {
    var reason by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = close,
        title = { Title(if (message == null) txt(R.string.report_player, person.name) else txt(R.string.report_message), 23) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Copy(txt(R.string.choose_reason), size = 15)
                reasons.forEach { (key, label) ->
                    val checked = reason == key
                    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        .selectable(checked, role = Role.RadioButton, onClick = { reason = key }),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                        RadioButton(checked, onClick = null)
                        Text(txt(label))
                    }
                }
            }
        },
        confirmButton = {
            Button(onClick = { reason?.let { social.report(person, message, it) }; close() },
                enabled = reason != null && !social.acting) { Text(txt(R.string.submit_report)) }
        },
        dismissButton = { TextButton(onClick = close) { Text(txt(R.string.cancel)) } },
    )
}
