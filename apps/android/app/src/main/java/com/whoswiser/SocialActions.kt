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
        .then(if (iconOnly) Modifier.semantics { contentDescription = "Utmana" } else Modifier)
        .padding(horizontal = if (iconOnly) 10.dp else Space.item, vertical = Space.tight),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
        GameArt(R.drawable.duel, 28, press = press)
        if (!iconOnly) {
            Spacer(Modifier.width(Space.tight))
            Title("Utmana", 16, style = QuizType.action)
        }
    }
    if (confirming) AlertDialog(
        onDismissRequest = { confirming = false },
        title = { Title("Utmana ${person.name}?", 23) },
        text = { Copy("En ny duell skapas och inbjudan skickas i er chatt.") },
        confirmButton = {
            Button(onClick = {
                confirming = false
                if (social.chat == null) game.chat(person.id)
                social.chat?.takeIf { it.id == person.id }?.let { social.send(it, null) }
            }, enabled = enabled, colors = inkButtonColors()) { Text("Skicka utmaning") }
        },
        dismissButton = { TextButton(onClick = { confirming = false }) { Text("Avbryt") } },
    )
}

@Composable
internal fun PlayerMenu(social: Social, person: Person, message: ChatMessage? = null) {
    var expanded by remember(person.id, message?.id) { mutableStateOf(false) }
    var selected by remember(person.id, message?.id) { mutableStateOf<String?>(null) }
    Box {
        IconButton(onClick = { expanded = true }, enabled = !social.acting) {
            Icon(Icons.Rounded.MoreVert, if (message == null) "Fler val för ${person.name}" else "Fler val för meddelande", tint = Ink)
        }
        DropdownMenu(expanded, onDismissRequest = { expanded = false }) {
            DropdownMenuItem(text = { Text("Anmäl") }, onClick = { expanded = false; selected = "report" })
            if (person.relation != "blocked") {
                DropdownMenuItem(text = { Text("Blockera") }, onClick = { expanded = false; selected = "block" })
            }
            if (message == null && person.relation == "friend") {
                DropdownMenuItem(text = { Text("Ta bort vän") }, onClick = { expanded = false; selected = "remove" })
            }
        }
    }
    when (val choice = selected) {
        null -> Unit
        "report" -> ReportDialog(social, person, message) { selected = null }
        else -> {
            val block = choice == "block"
            AlertDialog(onDismissRequest = { selected = null },
                title = { Title(if (block) "Blockera ${person.name}?" else "Ta bort ${person.name} som vän?", 23) },
                text = {
                    Copy(if (block) "Ni kan inte längre kontakta varandra via Vänner. Er chatt raderas för er båda."
                    else "Er chatt raderas för er båda. Ni måste bli vänner igen för att kunna chatta.")
                },
                confirmButton = {
                    Button(onClick = { selected = null; social.change(person, choice) }, enabled = !social.acting) {
                        Text(if (block) "Blockera" else "Ta bort")
                    }
                },
                dismissButton = { TextButton(onClick = { selected = null }) { Text("Avbryt") } })
        }
    }
}

private val reasons = mapOf(
    "harassment" to "Trakasserier eller hot",
    "spam" to "Spam",
    "inappropriate" to "Olämpligt innehåll",
    "other" to "Annat",
)

@Composable
private fun ReportDialog(social: Social, person: Person, message: ChatMessage?, close: () -> Unit) {
    var reason by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = close,
        title = { Title(if (message == null) "Anmäl ${person.name}" else "Anmäl meddelande", 23) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Copy("Välj en anledning. Anmält innehåll kan sparas för granskning.", size = 15)
                reasons.forEach { (key, label) ->
                    val checked = reason == key
                    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp)
                        .selectable(checked, role = Role.RadioButton, onClick = { reason = key }),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                        RadioButton(checked, onClick = null)
                        Text(label)
                    }
                }
            }
        },
        confirmButton = {
            Button(onClick = { reason?.let { social.report(person, message, it) }; close() },
                enabled = reason != null && !social.acting) { Text("Skicka anmälan") }
        },
        dismissButton = { TextButton(onClick = close) { Text("Avbryt") } },
    )
}
