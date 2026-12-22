package com.whoswiser

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.launch

@Composable
internal fun ChatHeader(game: Game, social: Social, friend: Person) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val showAvatar = maxWidth >= 304.dp
        val compact = maxWidth < (if (friend.name.length <= 6) 325.dp else 400.dp) * LocalDensity.current.fontScale
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
            IconButton(onClick = game::back, modifier = Modifier.surfaceFace(Color.White, CircleShape)) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, txt(R.string.back), tint = Ink)
            }
            if (showAvatar) Avatar(friend.name, size = 38)
            Text(friend.name, Modifier.weight(1f), color = Ink, style = QuizType.topBar,
                maxLines = 2, overflow = TextOverflow.Ellipsis)
            ChallengeButton(game, social, friend, iconOnly = compact)
            PlayerMenu(social, friend)
        }
    }
}

@Composable
internal fun ColumnScope.ChatView(game: Game, social: Social, room: Conversation, friend: Person) {
    val history = room.history
    val owner = LocalLifecycleOwner.current
    val list = rememberLazyListState()
    val scope = rememberCoroutineScope()
    val latest = history?.messages?.lastOrNull()
    val aboveBottom by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
    LaunchedEffect(latest?.id) {
        if (latest != null && (!aboveBottom || latest.sender == social.viewer || list.firstVisibleItemIndex == 1)) {
            list.scrollToItem(0)
        }
    }
    LaunchedEffect(room, owner, social.syncError) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            snapshotFlow {
                val visible = list.layoutInfo.visibleItemsInfo.mapNotNull { it.key as? Long }
                val through = room.history?.messages?.lastOrNull { it.sender == room.id && it.id in visible }?.id
                through to social.board?.friend(room.id)?.unread
            }.collect { (through, unread) ->
                if (through != null && unread != null && unread > 0) social.read(room, through)
            }
        }
    }
    Copy(txt(R.string.chat_privacy), size = 13, centered = true, modifier = Modifier.fillMaxWidth())
    room.problem?.let {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Copy(it, size = 14, modifier = Modifier.weight(1f))
            TextButton(onClick = social::retry) { Text(txt(R.string.retry)) }
        }
    }
    LazyColumn(Modifier.fillMaxWidth().weight(1f), state = list, reverseLayout = true,
        verticalArrangement = Arrangement.spacedBy(Space.item, Alignment.Bottom)) {
        when {
            history == null -> if (room.problem == null) item { Copy(txt(R.string.opening_chat)) }
            history.messages.isEmpty() -> item {
                FeatureRow(Lavender, { GameArt(R.drawable.friends, it) }) {
                    Title(txt(R.string.say_hi, friend.name), 26)
                    Copy(txt(R.string.send_or_challenge), Ink)
                }
            }
            else -> {
                items(history.messages.asReversed(), key = { it.id }) { message ->
                    MessageBubble(game, social, friend, message)
                }
                if (history.more) item {
                    TextButton(onClick = { social.older(room) }, modifier = Modifier.fillMaxWidth(), enabled = !room.loadingOlder) {
                        Text(if (room.loadingOlder) txt(R.string.loading) else txt(R.string.older_messages))
                    }
                }
            }
        }
    }
    if (aboveBottom) {
        FilledTonalButton(onClick = { scope.launch { list.scrollToItem(0) } },
            border = faceBorder(Mist),
            modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text(if (friend.unread > 0) txt(R.string.new_messages) else txt(R.string.latest_messages))
        }
    }
    val pending = social.pending(room.id)
    if (pending?.failure != null) {
        Tile(padding = Space.item, color = Mist) {
            Text(pending.outgoing.text ?: txt(R.string.duel_invite), maxLines = 2, overflow = TextOverflow.Ellipsis)
            Copy(pending.failure, size = 14)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.tight, Alignment.End)) {
                TextButton(onClick = { social.discard(room) }) {
                    Text(if (pending.outgoing.text == null) txt(R.string.cancel) else txt(R.string.edit))
                }
                Button(onClick = { social.retrySend(room) }) { Text(txt(R.string.retry)) }
            }
        }
    } else Composer(room, pending != null) { social.send(room, room.draft) }
}

@Composable
private fun Composer(room: Conversation, sending: Boolean, send: () -> Unit) {
    val draft = room.draft
    val valid = draft.canSend()
    Column(verticalArrangement = Arrangement.spacedBy(Space.micro)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
            OutlinedTextField(draft, { if (!sending) room.draft = it }, Modifier.weight(1f),
                shape = RoundedCornerShape(ShapeSize.panel.dp), maxLines = 5,
                placeholder = { Text(if (sending) txt(R.string.sending) else txt(R.string.message)) },
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                colors = OutlinedTextFieldDefaults.colors(unfocusedContainerColor = Color.White, focusedContainerColor = Color.White),
                isError = draft.isNotBlank() && !valid)
            FilledIconButton(onClick = send, enabled = valid && !sending, modifier = Modifier.size(50.dp),
                colors = IconButtonDefaults.filledIconButtonColors(containerColor = Ink, contentColor = Color.White)) {
                Icon(Icons.AutoMirrored.Rounded.Send, txt(R.string.send))
            }
        }
        if (draft.length > 420 || draft.lines().size >= 5) {
            Copy(txt(R.string.chat_limit, draft.length), size = 13, modifier = Modifier.align(Alignment.End))
        }
    }
}

@Composable
private fun MessageBubble(game: Game, social: Social, friend: Person, message: ChatMessage) {
    val mine = message.sender == social.viewer
    val code = message.duelCode?.takeIf(invitationCode::matches)
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (mine) Arrangement.End else Arrangement.Start,
        verticalAlignment = Alignment.Bottom) {
        if (mine) Spacer(Modifier.width(48.dp))
        Column(Modifier.weight(1f, fill = false), horizontalAlignment = if (mine) Alignment.End else Alignment.Start,
            verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            // Content is always plain text. Only a separate, server-issued code can open the internal duel screen.
            if (code != null) {
                val press = remember(code) { IconPress() }
                Column(Modifier.fillMaxWidth().featurePanel(Mint, radius = 20.dp, artCenter = .85f)
                    .padding(Space.group), verticalArrangement = Arrangement.spacedBy(Space.tight)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                        Title(txt(R.string.duel_invite), 18, modifier = Modifier.weight(1f))
                        GameArt(R.drawable.duel, 44, press = press)
                    }
                    if (mine) {
                        Row(Modifier.tilePress({ press.play(); game.lookup(code) }, !game.busy),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                            Title(txt(R.string.chat_code, code), 16, style = QuizType.action)
                            RowIndicator()
                        }
                    } else {
                        Button(onClick = { press.play(); game.lookup(code) }, enabled = !game.busy, colors = inkButtonColors()) {
                            HomeIcon(HomeSymbol.Arrow, 16, Color.White)
                            Spacer(Modifier.width(Space.tight))
                            Title(txt(R.string.open_duel), 16, Color.White, style = QuizType.action)
                        }
                    }
                }
            } else {
                Copy(message.text, color = if (mine) Color.White else Ink, size = 17,
                    modifier = Modifier.surfaceFace(if (mine) Accent else Color.White, RoundedCornerShape(20.dp))
                        .padding(horizontal = Space.group, vertical = Space.item))
            }
            Copy(timestamp(message.at, includeTime = true), size = 13, modifier = Modifier.padding(horizontal = Space.tight))
        }
        if (!mine) PlayerMenu(social, friend, message)
    }
}
