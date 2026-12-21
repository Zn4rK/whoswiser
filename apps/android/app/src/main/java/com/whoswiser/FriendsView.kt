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
import java.util.Locale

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
    return at.format(DateTimeFormatter.ofPattern(pattern, Locale.forLanguageTag("sv-SE")))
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
            TabHeading("Vänner")
        }
        val error = social.syncError
        val notice = social.notice
        if (error != null || social.offline || notice != null) {
            Row(Modifier.fillMaxWidth().surfaceFace(if (notice != null) Mist else Butter, RoundedCornerShape(ShapeSize.action.dp))
                .padding(start = Space.group, end = Space.micro), verticalAlignment = Alignment.CenterVertically) {
                Copy(notice ?: error ?: "Återansluter till Vänner …", Ink, size = 14,
                    modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite })
                if (notice != null) {
                    IconButton(onClick = social::dismiss) { Icon(Icons.Rounded.Close, "Stäng") }
                } else {
                    TextButton(onClick = social::retry) { Text("Uppdatera") }
                }
            }
        }
        when {
            board == null -> if (error == null) Tile { Copy("Hämtar vänner …") }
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
        if (board.agreed) item("invite") { FriendCodes(social, board.code, adding) { adding = it } }
        if (incoming.isNotEmpty()) {
            item("incoming") { Title("Vänförfrågningar", 22) }
            items(incoming, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        }
        if (friends.isNotEmpty()) {
            item("list") { Title("Mina vänner", 22, modifier = Modifier.padding(top = Space.tight)) }
            items(friends, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        } else if (!adding && board.agreed && incoming.isEmpty() && outgoing.isEmpty()) {
            item("empty") {
                Column(Modifier.fillMaxWidth().padding(vertical = Space.panel),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Space.item)) {
                    Owl(108.dp, accessory = game.accessory)
                    Title("Vem vill du utmana?", 22, centered = true)
                    Copy("Dela din kod med en vän eller lägg till någon med deras kod.", centered = true)
                }
            }
        }
        if (outgoing.isNotEmpty()) {
            item("outgoing") { Title("Skickade förfrågningar", 22, modifier = Modifier.padding(top = Space.tight)) }
            items(outgoing, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        }
        if (blocked.isNotEmpty()) {
            item("blocked") {
                FriendDisclosure("Blockerade (${blocked.size})", showBlocked, { showBlocked = !showBlocked }) {
                    Icon(Icons.Rounded.Lock, null, Modifier.size(20.dp), tint = Ink)
                }
            }
            if (showBlocked) items(blocked, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        }
        if (board.agreed) {
            item("rules-toggle") {
                FriendDisclosure("Regler och sparande", showRules, { showRules = !showRules }) {
                    Icon(Icons.Rounded.Check, null, Modifier.size(20.dp), tint = Ink)
                }
            }
            if (showRules) item("rules-detail") { CommunityRules(social, needsConsent = false) }
        }
    }
}

@Composable
private fun FriendDisclosure(label: String, open: Boolean, toggle: () -> Unit, icon: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().tilePress(toggle).semantics { stateDescription = if (open) "Öppen" else "Stängd" },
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
            Title("Hitta dina vänner", 26)
            Copy("Godkänn reglerna för att få din vänkod.", Ink)
        }
        Spacer(Modifier.height(Space.section))
    }
    Tile {
        Title("Spela schysst", 18, Accent)
        Copy("Trakasserier, hot, sexuellt innehåll och spam är förbjudna. Dela inga privata uppgifter.", Ink)
        Copy("De senaste 200 meddelandena sparas i högst 90 dagar. Om någon tar bort vänskapen eller blockerar den andra raderas chatten. Anmält innehåll kan sparas för granskning.", size = 14)
        TextButton(onClick = { uri.openUri(rules) }) { Text("Läs alla regler") }
        if (needsConsent) CTA(if (social.acting) "Sparar …" else "Jag godkänner reglerna", enabled = !social.acting, action = social::agree)
    }
}

@Suppress("DEPRECATION")
@Composable
private fun FriendCodes(social: Social, code: String, adding: Boolean, setAdding: (Boolean) -> Unit) {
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
            PlayerTicket("Din vänkod", R.drawable.friends, identity = {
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
                        Title(if (copied) "Kopierad" else "Kopiera", 16, style = QuizType.action, centered = true,
                            modifier = Modifier.clearAndSetSemantics {
                                contentDescription = if (copied) "Kopierad" else "Kopiera vänkod"
                            })
                    }
                    Row(Modifier.weight(1f).tilePress({ context.share("Lägg till mig i Who’s Wiser! Min vänkod är $code") })
                        .background(Color.White, CircleShape).padding(vertical = Space.tight),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(Space.tight, Alignment.CenterHorizontally)) {
                        if (roomy) Icon(Icons.Rounded.Share, null, Modifier.size(19.dp), tint = Ink)
                        Title("Dela", 16, style = QuizType.action,
                            modifier = Modifier.clearAndSetSemantics { contentDescription = "Dela vänkod" })
                    }
                }
            }
            CTA("Lägg till vän") {
                setAdding(true)
                focusOnOpen = true
            }
        } else {
            Title("Lägg till vän", 22, modifier = Modifier.semantics { heading() })
            Row(Modifier.fillMaxWidth().arrive(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                OutlinedTextField(input, { if (it.length <= 20) input = it }, Modifier.weight(1f).focusRequester(field),
                    label = { Text("En väns kod") }, placeholder = { Text("ABCD 1234") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { send() }),
                    colors = OutlinedTextFieldDefaults.colors(unfocusedContainerColor = Color.White, focusedContainerColor = Color.White),
                    shape = RoundedCornerShape(ShapeSize.field.dp))
                IconButton(onClick = { focus.clearFocus(); setAdding(false) }) {
                    Icon(Icons.Rounded.Close, "Stäng", tint = Ink)
                }
            }
            if (focusOnOpen) LaunchedEffect(Unit) {
                field.requestFocus()
                focusOnOpen = false
            }
            Copy("Koden har åtta bokstäver eller siffror. Din vän behöver också godkänna reglerna.", Ink, size = 14)
            CTA(if (requested && social.acting) "Skickar …" else "Skicka förfrågan", enabled = ready, action = send)
        }
    }
}

@Composable
private fun PlayerCard(game: Game, social: Social, person: Person, agreed: Boolean) {
    val canChat = person.relation == "friend" && agreed
    Tile(padding = Space.group) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f).heightIn(min = 48.dp)
                .then(if (canChat) Modifier.clickable(onClickLabel = "Öppna chatt") { game.chat(person.id) } else Modifier),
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
                        Text(person.latest ?: "Skriv ett meddelande", Modifier.weight(1f), color = if (person.unread > 0) Ink else Muted,
                            style = if (person.unread > 0) QuizType.label else QuizType.body,
                            fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (person.unread > 0) SocialBadge(person.unread, "olästa meddelanden")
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
                        Title("Chatta", 16, style = QuizType.action)
                    }
                    ChallengeButton(game, social, person, Modifier.weight(if (roomy) 1f else 1.5f))
                }
                "incoming" -> {
                    Button(onClick = { social.change(person, "decline") }, modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.buttonColors(containerColor = Mist, contentColor = Ink),
                        enabled = !social.acting) { Text("Avböj") }
                    if (agreed) Button(onClick = { social.change(person, "accept") }, modifier = Modifier.weight(1f),
                        colors = inkButtonColors(), enabled = !social.acting) { Text("Acceptera") }
                }
                "outgoing" -> TextButton(onClick = { social.change(person, "cancel") }, enabled = !social.acting) { Text("Återkalla") }
                "blocked" -> TextButton(onClick = { social.change(person, "unblock") }, enabled = !social.acting) { Text("Avblockera") }
            }
        }
    }
}
