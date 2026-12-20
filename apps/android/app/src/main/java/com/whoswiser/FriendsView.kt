package com.whoswiser

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.KeyboardCapitalization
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
internal fun SocialScreen(game: Game, social: Social, page: Screen) {
    val board = social.board
    val room = social.chat?.takeIf { it.id == (page as? Screen.Chat)?.id }
    val friend = room?.let { board?.friend(it.id) }
    val uri = LocalUriHandler.current
    Column(Modifier.widthIn(max = 570.dp).fillMaxSize().arrive()
        .padding(horizontal = Space.screen, vertical = Space.item),
        verticalArrangement = Arrangement.spacedBy(Space.item)) {
        if (page is Screen.Chat && friend != null) {
            Header(friend.name, game::back) { PlayerMenu(social, friend) }
        } else {
            Header("Vänner", game::home) {
                TextButton(onClick = { uri.openUri(rules) }) { Text("Regler") }
            }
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
            board.suspended -> Tile { Copy(socialError(ApiError("social_suspended"))) }
            room != null && friend != null -> ChatView(game, social, room, friend)
            page is Screen.Chat -> LaunchedEffect(Unit) { game.friends() }
            else -> FriendList(game, social, board)
        }
    }
}

@Composable
private fun ColumnScope.FriendList(game: Game, social: Social, board: Friends) {
    val groups = board.people.groupBy { it.relation }
    val incoming = groups["incoming"].orEmpty()
    val friends = groups["friend"].orEmpty()
    val outgoing = groups["outgoing"].orEmpty()
    val blocked = groups["blocked"].orEmpty()
    LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(bottom = Space.panel),
        verticalArrangement = Arrangement.spacedBy(Space.item)) {
        if (!board.agreed) item("rules") { Agreement(social) }
        if (incoming.isNotEmpty()) {
            item("incoming") { Title("Vänförfrågningar", 22) }
            items(incoming, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        }
        if (board.agreed) item("invite") { FriendCodes(social, board.code) }
        if (friends.isNotEmpty()) {
            item("list") { Title("Mina vänner", 22, modifier = Modifier.padding(top = Space.tight)) }
            items(friends, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        } else if (board.agreed && incoming.isEmpty() && outgoing.isEmpty()) {
            item("empty") {
                Column(Modifier.fillMaxWidth().padding(vertical = Space.item),
                    verticalArrangement = Arrangement.spacedBy(Space.tight)) {
                    Title("Vem vill du utmana?", 22)
                    Copy("Dela din kod med en kompis. När ni är vänner kan ni chatta och spela dueller.")
                }
            }
        }
        if (outgoing.isNotEmpty()) {
            item("outgoing") { Title("Skickade förfrågningar", 22, modifier = Modifier.padding(top = Space.tight)) }
            items(outgoing, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        }
        if (blocked.isNotEmpty()) {
            item("blocked") { Title("Blockerade", 22, modifier = Modifier.padding(top = Space.tight)) }
            items(blocked, key = { it.id }) { PlayerCard(game, social, it, board.agreed) }
        }
    }
}

@Composable
private fun Agreement(social: Social) {
    val uri = LocalUriHandler.current
    FeatureRow(Lavender, { GameArt(R.drawable.friends, it) }) { Title("Spela med vänner", 25) }
    Spacer(Modifier.height(Space.group))
    Tile {
        Copy("Godkänn spelreglerna för att dela din vänkod, bli hittad av vänner och börja chatta.")
        Copy("Trakasserier, hot, sexuellt innehåll, spam och delning av privata uppgifter är inte tillåtna.", Ink)
        Copy("De senaste 200 meddelandena sparas i högst 90 dagar. Om någon tar bort vänskapen eller blockerar den andra raderas chatten. Anmält innehåll kan sparas för granskning.", size = 14)
        TextButton(onClick = { uri.openUri(rules) }) { Text("Läs alla spelregler") }
        CTA(if (social.acting) "Sparar …" else "Jag godkänner spelreglerna", enabled = !social.acting, action = social::agree)
    }
}

@Suppress("DEPRECATION")
@Composable
private fun FriendCodes(social: Social, code: String) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val focus = LocalFocusManager.current
    var copied by remember(code) { mutableStateOf(false) }
    var input by remember { mutableStateOf("") }
    var requested by remember { mutableStateOf(false) }
    LaunchedEffect(copied) { if (copied) { delay(2200); copied = false } }
    LaunchedEffect(social.acting) { if (!social.acting) requested = false }
    Column(Modifier.fillMaxWidth().featurePanel(Lavender).padding(Space.panel),
        verticalArrangement = Arrangement.spacedBy(Space.item)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            GameArt(R.drawable.friends, 56)
            Column(Modifier.weight(1f)) {
                Title("Din vänkod", 16, style = QuizType.label)
                Text(code.chunked(4).joinToString(" "), color = Ink, style = QuizType.code)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
            Button(onClick = { clipboard.setText(AnnotatedString(code)); copied = true },
                colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Ink),
                modifier = Modifier.weight(1f), contentPadding = PaddingValues(horizontal = Space.tight)) {
                Text(if (copied) "Kopierad" else "Kopiera")
            }
            Button(onClick = { context.share("Lägg till mig i Who’s Wiser! Min vänkod är $code") },
                colors = inkButtonColors(),
                modifier = Modifier.weight(1f), contentPadding = PaddingValues(horizontal = Space.tight)) {
                Icon(Icons.Rounded.Share, null, Modifier.size(18.dp))
                Spacer(Modifier.width(Space.tight))
                Text("Dela kod")
            }
        }
    }
    Spacer(Modifier.height(Space.group))
    Tile(padding = Space.group) {
        OutlinedTextField(input, { if (it.length <= 20) input = it }, Modifier.fillMaxWidth(),
            label = { Text("En väns kod") }, placeholder = { Text("ABCD 1234") }, singleLine = true,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
            shape = RoundedCornerShape(ShapeSize.field.dp))
        CTA(if (requested && social.acting) "Skickar …" else "Skicka vänförfrågan", enabled = !social.acting && friendCode(input) != null) {
            focus.clearFocus()
            requested = true
            val submitted = input
            social.request(submitted) { if (input == submitted) input = "" }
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
                Avatar(person.name, palette[person.id.hashCode().ushr(1) % palette.size])
                Column(Modifier.weight(1f)) {
                    Title(person.name, 18)
                    if (canChat) {
                        Text(person.latest ?: "Säg hej!", color = if (person.unread > 0) Ink else Muted,
                            style = if (person.unread > 0) QuizType.label else QuizType.body,
                            fontSize = 15.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
                if (canChat) Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                    if (person.latest != null) Copy(timestamp(person.at), size = 12)
                    if (person.unread > 0) SocialBadge(person.unread, "olästa meddelanden")
                }
            }
            PlayerMenu(social, person)
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.tight, Alignment.End)) {
            when (person.relation) {
                "friend" -> if (canChat) {
                    TextButton(onClick = { game.chat(person.id) }) { Text("Chatta") }
                    ChallengeButton(game, social, person)
                }
                "incoming" -> {
                    TextButton(onClick = { social.change(person, "decline") }, enabled = !social.acting) { Text("Avböj") }
                    Button(onClick = { social.change(person, "accept") }, colors = inkButtonColors(), enabled = agreed && !social.acting) { Text("Acceptera") }
                }
                "outgoing" -> TextButton(onClick = { social.change(person, "cancel") }, enabled = !social.acting) { Text("Återkalla") }
                "blocked" -> TextButton(onClick = { social.change(person, "unblock") }, enabled = !social.acting) { Text("Häv blockering") }
            }
        }
    }
}
