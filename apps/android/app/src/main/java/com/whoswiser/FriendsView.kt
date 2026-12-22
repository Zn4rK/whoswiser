package com.whoswiser

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private const val rules = "https://whoswiser.com/regler"

@Composable
internal fun SocialBadge(count: Int, description: String) {
    Box(Modifier.clearAndSetSemantics { contentDescription = "$count $description" }
        .background(Accent, CircleShape).defaultMinSize(28.dp, 28.dp).padding(horizontal = Space.tight),
        contentAlignment = Alignment.Center) {
        Title(if (count > 99) "99+" else count.toString(), 14, Color.White)
    }
}

internal fun timestamp(millis: Long, includeTime: Boolean = false): String {
    val at = Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault())
    val pattern = when {
        at.toLocalDate() == LocalDate.now() -> "HH:mm"
        includeTime -> "d MMM · HH:mm"
        else -> "d MMM"
    }
    return at.format(DateTimeFormatter.ofPattern(pattern, gameLocale))
}

@Composable
internal fun SocialScreen(game: Game, social: Social, page: Screen, listState: LazyListState) {
    val board = social.board
    val room = social.chat?.takeIf { it.id == (page as? Screen.Chat)?.id }
    val friend = room?.let { board?.friend(it.id) }
    Column(Modifier.widthIn(max = Space.pageLimit).fillMaxSize().arrive()
        .padding(horizontal = pageInset(), vertical = Space.item),
        verticalArrangement = Arrangement.spacedBy(if (page is Screen.Chat) Space.item else Space.section)) {
        if (page is Screen.Chat && friend != null) {
            ChatHeader(game, social, friend)
        } else {
            TabHeading(txt(R.string.friends))
        }
        val error = social.syncError
        val notice = social.notice
        if (error != null || social.offline || notice != null) {
            Row(Modifier.fillMaxWidth().surfaceFace(if (notice != null) Mist else Butter, RoundedCornerShape(ShapeSize.action.dp))
                .padding(start = Space.group, end = Space.micro), verticalAlignment = Alignment.CenterVertically) {
                Copy(notice ?: error ?: txt(R.string.friends_reconnecting), Ink, size = 14,
                    modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite })
                if (notice != null) {
                    IconButton(onClick = social::dismiss) { Icon(Icons.Rounded.Close, txt(R.string.close)) }
                } else {
                    TextButton(onClick = social::retry) { Text(txt(R.string.refresh)) }
                }
            }
        }
        when {
            board == null -> if (error == null) Tile { Copy(txt(R.string.friends_loading)) }
            board.suspended -> Column(Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(Space.section)) {
                Tile { Copy(socialError(ApiError("social_suspended"))) }
                CommunityRules(social, needsConsent = false)
            }
            room != null && friend != null -> ChatView(game, social, room, friend)
            page is Screen.Chat -> LaunchedEffect(Unit) { game.friends() }
            else -> FriendList(game, social, board, listState)
        }
    }
}

@Composable
private fun ColumnScope.FriendList(game: Game, social: Social, board: Friends, listState: LazyListState) {
    LaunchedEffect(social) { game.refreshProgress() }
    val groups = board.people.groupBy { it.relation }
    val incoming = groups["incoming"].orEmpty()
    val friends = groups["friend"].orEmpty()
    val outgoing = groups["outgoing"].orEmpty()
    val blocked = groups["blocked"].orEmpty()
    var adding by rememberSaveable(board.code) { mutableStateOf(false) }
    var showBlocked by rememberSaveable { mutableStateOf(false) }
    var showRules by rememberSaveable { mutableStateOf(false) }
    LazyColumn(Modifier.weight(1f), state = listState, contentPadding = PaddingValues(bottom = Space.panel),
        verticalArrangement = Arrangement.spacedBy(Space.section)) {
        if (!board.agreed) item("rules") { CommunityRules(social, needsConsent = true) }
        if (board.agreed) item("invite") { FriendCodes(social, board.code, adding, game.reviewing) { adding = it } }
        if (incoming.isNotEmpty()) {
            item("incoming") { Title(txt(R.string.requests), 22) }
            items(incoming, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        }
        if (friends.isNotEmpty()) {
            item("list") { Title(txt(R.string.my_friends), 22, modifier = Modifier.padding(top = Space.tight)) }
            items(friends, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        } else if (!adding && board.agreed && incoming.isEmpty() && outgoing.isEmpty()) {
            item("empty") {
                Column(Modifier.fillMaxWidth().padding(vertical = Space.panel),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Space.item)) {
                    Owl(108.dp, accessory = game.accessory)
                    Title(txt(R.string.who_challenge), 22, centered = true)
                    Copy(txt(R.string.share_codes), centered = true)
                }
            }
        }
        if (outgoing.isNotEmpty()) {
            item("outgoing") { Title(txt(R.string.sent_requests), 22, modifier = Modifier.padding(top = Space.tight)) }
            items(outgoing, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        }
        if (blocked.isNotEmpty()) {
            item("blocked") {
                FriendDisclosure(txt(R.string.blocked, blocked.size), showBlocked, { showBlocked = !showBlocked }) {
                    Icon(Icons.Rounded.Lock, null, Modifier.size(20.dp), tint = Ink)
                }
            }
            if (showBlocked) items(blocked, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        }
        if (board.agreed) {
            item("rules-toggle") {
                FriendDisclosure(txt(R.string.rules_storage), showRules, { showRules = !showRules }) {
                    Icon(Icons.Rounded.Check, null, Modifier.size(20.dp), tint = Ink)
                }
            }
            if (showRules) item("rules-detail") { CommunityRules(social, needsConsent = false) }
        }
    }
}

@Composable
private fun FriendDisclosure(label: String, open: Boolean, toggle: () -> Unit, icon: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().tilePress(toggle).semantics { stateDescription = if (open) txt(R.string.expanded) else txt(R.string.collapsed) },
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
        icon()
        Title(label, 17, modifier = Modifier.weight(1f), style = QuizType.action)
        Icon(if (open) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown, null, tint = Accent)
    }
}

@Composable
private fun CommunityRules(social: Social, needsConsent: Boolean) {
    val uri = LocalUriHandler.current
    if (needsConsent) {
        FeatureRow(Lavender, { GameArt(R.drawable.friends, it) }) {
            Title(txt(R.string.find_friends), 26)
            Copy(txt(R.string.get_code), Ink)
        }
        Spacer(Modifier.height(Space.section))
    }
    Tile {
        Title(txt(R.string.fair_play), 18, Accent)
        Copy(txt(R.string.conduct), Ink)
        Copy(txt(R.string.chat_retention), size = 14)
        TextButton(onClick = { uri.openUri(pageLink(rules)) }) { Text(txt(R.string.read_rules)) }
        if (needsConsent) CTA(if (social.acting) txt(R.string.saving) else txt(R.string.accept_rules), enabled = !social.acting, action = social::agree)
    }
}

@Suppress("DEPRECATION")
@Composable
private fun FriendCodes(social: Social, code: String, adding: Boolean, reviewing: Boolean, setAdding: (Boolean) -> Unit) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val focus = LocalFocusManager.current
    var copied by remember(code) { mutableStateOf(false) }
    val field = remember { FocusRequester() }
    var input by rememberSaveable(code) { mutableStateOf("") }
    var focusOnOpen by remember { mutableStateOf(false) }
    var requested by remember { mutableStateOf(false) }
    LaunchedEffect(copied) { if (copied) { delay(2200); copied = false } }
    LaunchedEffect(social.acting) { if (!social.acting) requested = false }
    val ready = !social.acting && friendCode(input) != null
    val send = {
        if (ready) {
            focus.clearFocus()
            requested = true
            val submitted = input
            social.request(submitted) {
                if (input == submitted) {
                    input = ""
                    setAdding(false)
                }
            }
        }
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.group)) {
        if (!adding) {
            PlayerTicket(txt(R.string.your_friend_code), R.drawable.friends, identity = {
                FitText(code.chunked(4).joinToString("\u00A0"), Modifier.fillMaxWidth().height(40.dp)
                    .clearAndSetSemantics { contentDescription = code }, 30, Ink, TextAlign.Start, QuizType.code)
            }) {
                val roomy = !compactWidth()
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                    Row(Modifier.weight(1f).tilePress({ clipboard.setText(AnnotatedString(code)); copied = true })
                        .background(if (copied) Mint else Color.White, CircleShape)
                        .semantics { liveRegion = LiveRegionMode.Polite }
                        .padding(vertical = Space.tight), verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(Space.tight, Alignment.CenterHorizontally)) {
                        if (roomy) {
                            if (copied) Icon(Icons.Rounded.Check, null, Modifier.size(19.dp), tint = Ink)
                            else HomeIcon(HomeSymbol.Copy, 19)
                        }
                        Title(if (copied) txt(R.string.copied) else txt(R.string.copy), 16, style = QuizType.action, centered = true,
                            modifier = Modifier.clearAndSetSemantics {
                                contentDescription = if (copied) txt(R.string.copied) else txt(R.string.copy_friend_code)
                            })
                    }
                    if (!reviewing) Row(Modifier.weight(1f).tilePress({ context.share(txt(R.string.friend_invite, code)) })
                        .background(Color.White, CircleShape).padding(vertical = Space.tight),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(Space.tight, Alignment.CenterHorizontally)) {
                        if (roomy) Icon(Icons.Rounded.Share, null, Modifier.size(19.dp), tint = Ink)
                        Title(txt(R.string.share), 16, style = QuizType.action,
                            modifier = Modifier.clearAndSetSemantics { contentDescription = txt(R.string.share_friend_code) })
                    }
                }
            }
            if (reviewing) Copy(txt(R.string.demo_codes), size = 14)
            CTA(txt(R.string.add_friend)) {
                setAdding(true)
                focusOnOpen = true
            }
        } else {
            Title(txt(R.string.add_friend), 22, modifier = Modifier.semantics { heading() })
            Row(Modifier.fillMaxWidth().arrive(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                OutlinedTextField(input, { if (it.length <= 20) input = it }, Modifier.weight(1f).focusRequester(field),
                    label = { Text(txt(R.string.friend_code)) }, placeholder = { Text("ABCD 1234") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { send() }),
                    colors = OutlinedTextFieldDefaults.colors(unfocusedContainerColor = Color.White, focusedContainerColor = Color.White),
                    shape = RoundedCornerShape(ShapeSize.field.dp))
                IconButton(onClick = { focus.clearFocus(); setAdding(false) }) {
                    Icon(Icons.Rounded.Close, txt(R.string.close), tint = Ink)
                }
            }
            if (focusOnOpen) LaunchedEffect(Unit) {
                field.requestFocus()
                focusOnOpen = false
            }
            Copy(txt(R.string.code_help), Ink, size = 14)
            CTA(if (requested && social.acting) txt(R.string.sending) else txt(R.string.send_request), enabled = ready, action = send)
        }
    }
}

@Composable
private fun PlayerCard(game: Game, social: Social, person: Person, agreed: Boolean) {
    val canChat = person.relation == "friend" && agreed
    Tile(padding = Space.group) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f).heightIn(min = 48.dp)
                .then(if (canChat) Modifier.clickable(onClickLabel = txt(R.string.open_chat)) { game.chat(person.id) } else Modifier),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                Avatar(person.name, if (canChat) Lavender else Mist)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                        Text(person.name, Modifier.weight(1f), style = QuizType.heading, color = Ink, fontSize = 19.sp,
                            maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (canChat && person.latest != null && !compactWidth()) Copy(timestamp(person.at), size = 13)
                    }
                    if (canChat && person.latest != null && compactWidth()) Copy(timestamp(person.at), size = 13)
                    if (canChat) Row(verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                        Text(if (person.latestDuel) txt(R.string.duel_invite) else person.latest ?: txt(R.string.write_message), Modifier.weight(1f), color = if (person.unread > 0) Ink else Muted,
                            style = if (person.unread > 0) QuizType.label else QuizType.body,
                            fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (person.unread > 0) SocialBadge(person.unread, txt(R.string.unread))
                    }
                }
            }
            PlayerMenu(social, person)
        }
        if (canChat) game.progress?.rivals?.firstOrNull { it.id == person.id }?.let {
            Copy(it.detail, size = 14)
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.tight, Alignment.End)) {
            when (person.relation) {
                "friend" -> if (canChat) {
                    val roomy = LocalConfiguration.current.screenWidthDp >= 340 * LocalDensity.current.fontScale
                    Row(Modifier.weight(1f).tilePress({ game.chat(person.id) })
                        .surfaceFace(Mist, CircleShape).padding(vertical = Space.tight),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                        if (roomy) {
                            HomeIcon(HomeSymbol.Chat, 20)
                            Spacer(Modifier.width(Space.tight))
                        }
                        Title(txt(R.string.chat), 16, style = QuizType.action)
                    }
                    ChallengeButton(game, social, person, Modifier.weight(if (roomy) 1f else 1.5f))
                }
                "incoming" -> {
                    Button(onClick = { social.change(person, "decline") }, modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.buttonColors(containerColor = Mist, contentColor = Ink),
                        enabled = !social.acting) { Text(txt(R.string.decline)) }
                    if (agreed) Button(onClick = { social.change(person, "accept") }, modifier = Modifier.weight(1f),
                        colors = inkButtonColors(), enabled = !social.acting) { Text(txt(R.string.accept)) }
                }
                "outgoing" -> TextButton(onClick = { social.change(person, "cancel") }, enabled = !social.acting) { Text(txt(R.string.withdraw)) }
                "blocked" -> TextButton(onClick = { social.change(person, "unblock") }, enabled = !social.acting) { Text(txt(R.string.unblock)) }
            }
        }
    }
}
