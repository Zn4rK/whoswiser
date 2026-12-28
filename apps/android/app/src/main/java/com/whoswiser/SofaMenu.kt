package com.whoswiser

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

@Composable
internal fun ConfirmRoomInvitation(game: Game, code: String) {
    AlertDialog(
        onDismissRequest = game::dismissSofa,
        title = { Title(txt(R.string.room_code, code), 24) },
        text = { Copy(txt(R.string.room_switch)) },
        dismissButton = { TextButton(onClick = game::dismissSofa) { Text(txt(R.string.cancel)) } },
        confirmButton = { Button(onClick = game::home, colors = inkButtonColors()) { Text(txt(R.string.open_invite)) } },
    )
}

@Composable
internal fun SofaMenu(game: Game, invitation: String) {
    var joining by rememberSaveable(invitation) { mutableStateOf(invitation.isNotEmpty()) }
    var issue by rememberSaveable(invitation) { mutableStateOf<Int?>(null) }
    val back = {
        if (!game.busy) {
            if (joining && invitation.isEmpty()) { joining = false; issue = null }
            else game.dismissSofa()
        }
    }
    Dialog(onDismissRequest = back,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Column(
            Modifier.widthIn(max = Space.pageLimit).fillMaxWidth().safeDrawingPadding().imePadding()
                .padding(horizontal = pageInset(), vertical = Space.tight)
                .surfaceFace(CanvasColor, RoundedCornerShape(ShapeSize.panel.dp))
                .verticalScroll(rememberScrollState()).padding(pageInset()),
            verticalArrangement = Arrangement.spacedBy(Space.item),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (joining && invitation.isEmpty()) IconButton(onClick = back, enabled = !game.busy) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, txt(R.string.back))
                }
                Title(txt(if (joining) R.string.join_room else R.string.couch_quiz), 26,
                    modifier = Modifier.weight(1f).semantics { heading() })
                IconButton(onClick = game::dismissSofa, enabled = !game.busy) {
                    Icon(Icons.Rounded.Close, txt(R.string.close))
                }
            }
            if (joining) key(invitation) {
                JoinRoom(game, invitation, issue) { issue = it }
            } else {
                game.lastGuestRoom?.let { code ->
                    val name = game.guestName(code).orEmpty()
                    RoomAction(txt(R.string.room_return, code), txt(R.string.player_you, name),
                        Mist, R.drawable.friends, !game.busy) {
                        issue = null
                        game.joinRoom(code, name) { issue = it }
                    }
                }
                val host = game.lastHostRoom
                RoomAction(txt(if (host == null) R.string.create_room else R.string.resume_host),
                    if (host == null) txt(R.string.host_hint) else txt(R.string.room_code, host),
                    Pink, R.drawable.sofa, !game.busy) { issue = null; game.sofa() }
                RoomAction(txt(R.string.join_room), txt(R.string.join_hint), Mint, R.drawable.code, !game.busy) {
                    issue = null
                    joining = true
                }
                RoomAction(txt(R.string.my_quizzes), txt(if (game.guest) R.string.quiz_sign_in else R.string.my_quizzes_hint),
                    Mist, R.drawable.topic_litteratur, !game.busy, game::openQuizzes)
                if (game.busy) Copy(txt(R.string.opening))
                issue?.let { RoomIssue(it) }
            }
        }
    }
}

@Composable
private fun RoomIssue(issue: Int) {
    Copy(txt(issue), ErrorText, size = 15, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
}

@Composable
private fun RoomAction(label: String, hint: String, color: Color, art: Int, enabled: Boolean, action: () -> Unit) {
    Tile(color = color, action = action, enabled = enabled, radius = ShapeSize.action, padding = Space.item) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            GameArt(art, if (compactWidth()) 40 else 52)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title(label, 20)
                Copy(hint, Ink, size = 15)
            }
            RowIndicator()
        }
    }
}

@Composable
private fun JoinRoom(game: Game, invitation: String, issue: Int?, message: (Int?) -> Unit) {
    var input by rememberSaveable { mutableStateOf(invitation) }
    var nickname by rememberSaveable { mutableStateOf(game.name) }
    val code = pastedRoomCode(input, game.origin)
    val existing = code?.let(game::guestName)
    val host = code != null && game.lastHostRoom == code
    val nick = ProfileName(existing ?: nickname)
    val ready = !game.busy && code != null && (host || nick.issue == null)
    val focus = LocalFocusManager.current
    val submit = {
        if (ready) {
            focus.clearFocus()
            message(null)
            if (host) game.sofa() else game.joinRoom(code, nick.text, message)
        }
    }
    val invalid = code == null && input.length >= 6
    val field = RoundedCornerShape(ShapeSize.field.dp)
    Copy(txt(R.string.room_code_help), size = 15)
    OutlinedTextField(
        input, { value ->
            message(null)
            input = pastedRoomCode(value, game.origin) ?: value.trim().take(128).map {
                if (it in 'a'..'z') it.uppercaseChar() else it
            }.joinToString("")
        }, Modifier.fillMaxWidth(), singleLine = true, enabled = !game.busy,
        label = { Text(txt(R.string.room_code_field)) }, placeholder = { Text("ABC234") },
        shape = field, isError = invalid || issue == R.string.room_missing,
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, autoCorrectEnabled = false,
            imeAction = if (host || existing != null) ImeAction.Done else ImeAction.Next),
        keyboardActions = KeyboardActions(onDone = { submit() }),
    )
    if (invalid) RoomIssue(R.string.room_code_invalid)
    if (host) Copy(txt(R.string.own_room)) else {
        OutlinedTextField(
            existing ?: nickname, { nickname = it; message(null) }, Modifier.fillMaxWidth(),
            enabled = !game.busy, readOnly = existing != null, singleLine = true,
            label = { Text(txt(R.string.room_name)) }, shape = field,
            supportingText = { Text(txt(nick.issue ?: if (existing == null) R.string.name_private else R.string.resume_seat)) },
            isError = nick.issue != null || issue == R.string.name_taken,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words,
                autoCorrectEnabled = false, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { submit() }),
        )
    }
    issue?.let { RoomIssue(it) }
    CTA(when {
        game.busy -> txt(R.string.joining)
        host -> txt(R.string.resume_host)
        existing != null -> txt(R.string.room_return, code)
        else -> txt(R.string.join)
    }, enabled = ready, action = submit)
}
