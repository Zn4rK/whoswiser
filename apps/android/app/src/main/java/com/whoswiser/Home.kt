package com.whoswiser

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.activity.compose.BackHandler
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.dp

@Composable
fun Welcome(game: Game) {
    var guest by rememberSaveable(game.origin) { mutableStateOf(false) }
    val showSignIn = game.sessionReady && !game.hasSession && !game.awaitingName && !game.retryLogin
    LaunchedEffect(game.origin, showSignIn) {
        if (showSignIn) game.loadProviders()
    }
    val enabled = game.providers?.available == true
    val naming = game.awaitingName || guest
    val back = {
        guest = false
        if (game.awaitingName) game.cancelLogin()
    }
    BackHandler(enabled = naming, onBack = back)
    Wordmark(Modifier.fillMaxWidth().padding(top = Space.tight).arrive(), large = true)
    SkyOwl(164.dp, Modifier.arrive(30))
    Tile(Modifier.arrive(65)) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.group),
            horizontalAlignment = Alignment.CenterHorizontally) {
            when {
                game.retryLogin -> RetryLogin(game)
                !game.sessionReady || game.hasSession -> {
                    if (game.busy) Title("Välkommen!", 25, centered = true)
                    else {
                        Title("Välkommen tillbaka!", 25, centered = true)
                        CTA("Anslut igen", Sun) { game.resumeSession() }
                    }
                }
                naming -> {
                    PlayerName(game, account = game.awaitingName)
                    TextButton(onClick = back, enabled = !game.busy) { Text("Tillbaka") }
                }
                else -> {
                    Title(if (game.inviteCode.isNotEmpty()) "Du är utmanad!" else "Spela tillsammans", 26, centered = true)
                    if (game.checkingProviders && game.providers == null) {
                        ProviderOptions(game)
                        CTA("Spela som gäst", Sun, enabled = !game.busy) { guest = true }
                    } else if (enabled) {
                        Copy("Logga in för att spela dueller och spara dina resultat.", centered = true)
                        ProviderOptions(game)
                        CTA("Spela som gäst", Sun, enabled = !game.busy) { guest = true }
                    } else {
                        PlayerName(game, account = false)
                        ProviderOptions(game)
                    }
                }
            }
        }
    }
    if (!game.busy && !game.awaitingName && !game.retryLogin) ServerSettings(game)
}

@Composable
private fun PlayerName(game: Game, account: Boolean) {
    var nick by rememberSaveable(game.origin, account) { mutableStateOf("") }
    val ready = nick.isNotBlank() && !game.busy
    val submit = { if (account) game.completeLogin(nick) else game.register(nick) }
    if (account) {
        Title("Välj spelarnamn", 26)
        Copy("Det är namnet som visas för andra spelare.", centered = true)
    }
    OutlinedTextField(nick, { if (it.length <= 16) nick = it }, Modifier.fillMaxWidth(),
        label = { Text("Spelarnamn") }, shape = RoundedCornerShape(ShapeSize.field.dp), singleLine = true,
        leadingIcon = { Icon(Icons.Rounded.Person, null, tint = Grape) },
        trailingIcon = { Copy("${nick.length}/16", size = 13, modifier = Modifier.padding(end = Space.group)) },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { if (ready) submit() })
    CTA(if (account) "Skapa konto" else "Spela som gäst", Sun, enabled = ready, action = submit)
    if (!account) Copy("Som gäst kan du spela Mot alla och Soffquiz.", centered = true, size = 14)
}

@Composable
fun ServerSettings(game: Game) {
    if (!BuildConfig.DEBUG) return
    var open by remember { mutableStateOf(false) }
    var url by remember { mutableStateOf(game.origin) }
    TextButton(onClick = { url = game.origin; open = true }) {
        Icon(Icons.Rounded.Settings, null, modifier = Modifier.size(16.dp))
        Text("  Byt server")
    }
    if (open) AlertDialog(
        onDismissRequest = { open = false },
        title = { Title("Spelserver", 24) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(Space.item)) {
                Copy("Ange en adress som både tv:n och mobilerna når. Varje server har sin egen profil.")
                OutlinedTextField(url, { url = it }, singleLine = true, label = { Text("Adress utan /api") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
            }
        },
        confirmButton = {
            val value = url.trim().trimEnd('/')
            TextButton(onClick = { open = false; game.switchServer(value) }, enabled = validOrigin(value) && !game.busy) {
                Text("Använd")
            }
        },
        dismissButton = { TextButton(onClick = { open = false }) { Text("Avbryt") } },
    )
}

enum class HomeAction { Profile, Duel, Sofa }

@Composable
fun Home(game: Game) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Wordmark(Modifier.weight(1f).padding(end = Space.item))
        Row(Modifier.surfaceFace(if (game.pendingHome == HomeAction.Profile) Lilac else Color.White, CircleShape)
            .clickable(onClick = game::profile)
            .padding(start = Space.group, end = Space.micro, top = Space.micro, bottom = Space.micro),
            horizontalArrangement = Arrangement.spacedBy(Space.tight), verticalAlignment = Alignment.CenterVertically) {
            Title("Profil", 15)
            Avatar(game.name)
        }
    }
    BoxWithConstraints(Modifier.fillMaxWidth().arrive()) {
        val owl = minOf(182.dp, maxWidth * .47f)
        val scale = androidx.compose.ui.platform.LocalDensity.current.fontScale
        val heading = (maxWidth.value * .106f).toInt().coerceIn(28, 40)
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.tight)) {
                Text("Hej, ${game.name}!", fontFamily = Nunito, fontWeight = FontWeight.Bold,
                    color = Grape, fontSize = 17.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Title(if (game.guest) "Dags för\nquiz!" else "Utmana\nen vän", heading)
            }
            if (scale <= 1.4f) SkyOwl(if (scale > 1.15f) owl * .72f else owl)
        }
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.group)) {
        Tile(Modifier.arrive(20), if (game.pendingHome == HomeAction.Duel) Apricot else Sun, game::create, padding = Space.item) {
            Row(Modifier.fillMaxWidth().padding(horizontal = Space.tight), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                GameArt(R.drawable.duel, 56, Modifier.rotate(-5f))
                Column(Modifier.weight(1f)) {
                    Title("Ny duell", 22)
                    Copy(when {
                        game.guest -> "Kräver konto"
                        game.pendingHome == HomeAction.Duel -> "Skapar duell …"
                        else -> "Spela mot en vän"
                    }, Ink, size = 14)
                }
                DuelAction(game.guest)
            }
        }
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(Space.group)) {
            ModeTile(R.drawable.trophy, "Mot alla", "10 frågor", Apricot, 38, game::browse)
            val opening = game.pendingHome == HomeAction.Sofa
            ModeTile(R.drawable.sofa, "Soffquiz", if (opening) "Öppnar …" else "Spela på tv",
                if (opening) Mint else Lagoon, 55) { game.sofa() }
        }
        Tile(Modifier.arrive(65), action = game::friends, radius = ShapeSize.action, padding = Space.group) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                GameArt(R.drawable.ic_friends, 36)
                Title("Vänner", 18, modifier = Modifier.weight(1f))
                val count = game.social?.board?.badge ?: 0
                if (count > 0) SocialBadge(count, "olästa meddelanden och förfrågningar")
                DuelAction(game.guest)
            }
        }
        Tile(Modifier.arrive(80), action = game::join, radius = ShapeSize.action, padding = Space.group) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                Icon(painterResource(R.drawable.ic_invite_code), null, tint = Grape,
                    modifier = Modifier.size(36.dp).background(Lilac, CircleShape).padding(Space.tight))
                Title("Ange duellkod", 18, modifier = Modifier.weight(1f))
                DuelAction(game.guest)
            }
        }
    }
    val turns = game.duels.count { it.action == "pick" || it.action == "play" }
    if (game.guest) {
        Copy("Logga in för att chatta och spela dueller.",
            centered = true, size = 15)
        return
    }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Title("Dina dueller", 23, modifier = Modifier.weight(1f))
        if (turns > 0) Tag("Din tur · $turns", Ink, Mint)
    }
    if (game.duels.isEmpty()) {
        Tile(padding = Space.group) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                Symbol(Emblem.Bolt, 27, Grape, Modifier.rotate(7f))
                Copy("Bjud in en vän eller ange en duellkod så visas er match här.", size = 15)
            }
        }
    }
    game.duels.sortedBy { when (it.action) { "done" -> 2; "wait" -> 1; else -> 0 } }.forEach { duel ->
        Tile(action = { game.match(duel.id) }, padding = Space.group) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                Avatar(duel.other ?: "?", Lilac)
                Column(Modifier.weight(1f)) {
                    Title(duel.other ?: "Kod ${duel.code}", 18)
                    val label = when (duel.action) {
                        "wait" -> "Väntar på ${duel.other ?: "en vän"}"
                        "done" -> duel.verdict
                        else -> "Din tur · rond ${duel.round + 1}"
                    }
                    Copy(label, if (duel.action in listOf("pick", "play")) Grape else Muted, size = 14)
                }
                Title(duel.score, 19)
            }
        }
    }
}

@Composable
private fun DuelAction(guest: Boolean) {
    if (guest) Icon(Icons.Rounded.Lock, "Kräver konto", modifier = Modifier.size(19.dp), tint = Ink)
    else Forward()
}

@Composable
private fun Forward() {
    Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = Ink, modifier = Modifier.size(22.dp))
}

@Composable
private fun RowScope.ModeTile(art: Int, label: String, detail: String, tint: Color, stagger: Int, act: () -> Unit) {
    Tile(Modifier.weight(1f).fillMaxHeight().arrive(stagger), tint, act, padding = Space.group) {
        Box(Modifier.fillMaxWidth()) {
            GameArt(art, 62, Modifier.align(Alignment.CenterStart))
            Box(Modifier.align(Alignment.TopEnd)) { Forward() }
        }
        Column(verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            Title(label, 20)
            Copy(detail, Ink, size = 14)
        }
    }
}

@Composable
fun Join(game: Game) {
    var code by rememberSaveable(game.inviteCode) { mutableStateOf(game.inviteCode) }
    Header("Gå med", game::back)
    GameArt(R.drawable.duel, 135, Modifier.arrive())
    Title("Har du en kod?", 28)
    Copy("Skriv de fem tecknen som din vän delade med dig.", centered = true)
    OutlinedTextField(code, {
        code = it.substringAfterLast('/').trim().uppercase().filter { c -> c.isLetterOrDigit() }.take(5)
    }, Modifier.fillMaxWidth(), shape = RoundedCornerShape(ShapeSize.field.dp), singleLine = true,
        label = { Text("Duellkod") },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { if (code.length == 5) game.lookup(code) })
    CTA(if (game.busy) "Söker …" else "Hitta duell", enabled = code.length == 5 && !game.busy) { game.lookup(code) }
}

@Composable
fun Challenge(game: Game, invite: Invite) {
    Header("Inbjudan", game::back)
    GameArt(R.drawable.duel, 144, Modifier.arrive())
    Title("${invite.hostName} utmanar dig!", centered = true)
    Copy(if (invite.joinable) "Sex ronder med tre frågor i varje. Flest rätt vinner!" else "Duellen är stängd.", centered = true)
    CTA(if (game.busy) "Ansluter …" else "Anta utmaningen", enabled = invite.joinable && !game.busy) {
        game.accept(invite.code)
    }
}
