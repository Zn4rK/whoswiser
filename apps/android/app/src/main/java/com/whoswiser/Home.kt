package com.whoswiser

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.activity.compose.BackHandler
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.Dp
import kotlinx.coroutines.launch
import androidx.compose.ui.text.input.*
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
    Owl(196.dp, Modifier.background(
        androidx.compose.ui.graphics.Brush.radialGradient(listOf(Apricot, Apricot.copy(alpha = 0f))),
    ).arrive(30), interactive = true)
    Tile(Modifier.arrive(65)) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.group),
            horizontalAlignment = Alignment.CenterHorizontally) {
            when {
                game.retryLogin -> RetryLogin(game)
                !game.sessionReady || game.hasSession -> {
                    if (game.busy) Title("Välkommen!", 25, centered = true)
                    else {
                        Title("Välkommen tillbaka!", 25, centered = true)
                        CTA("Anslut igen") { game.resumeSession() }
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
                        CTA("Spela som gäst", enabled = !game.busy) { guest = true }
                    } else if (enabled) {
                        Copy("Logga in för att spela dueller och spara dina resultat.", centered = true)
                        ProviderOptions(game)
                        CTA("Spela som gäst", enabled = !game.busy) { guest = true }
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
        leadingIcon = { Icon(Icons.Rounded.Person, null, tint = Accent) },
        trailingIcon = { Copy("${nick.length}/16", size = 13, modifier = Modifier.padding(end = Space.group)) },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { if (ready) submit() })
    CTA(if (account) "Skapa konto" else "Spela som gäst", enabled = ready, action = submit)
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
                    shape = RoundedCornerShape(ShapeSize.field.dp),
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
fun Home(game: Game, scroll: ScrollState) {
    val scope = rememberCoroutineScope()
    Column(Modifier.widthIn(max = 540.dp).fillMaxSize()) {
        Column(
            Modifier.weight(1f).fillMaxWidth().verticalScroll(scroll).padding(Space.screen),
            verticalArrangement = Arrangement.spacedBy(Space.section),
        ) {
            Wordmark(Modifier.width(222.dp).align(Alignment.CenterHorizontally))
            PlayerHeader(game)
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val scale = LocalDensity.current.fontScale
                val compact = maxWidth < 320.dp
                val stacked = maxWidth < 280.dp || maxWidth < 255.dp * scale
                val owlSize = minOf(204.dp, maxWidth * .55f / scale.coerceIn(1f, 1.4f))
                val artSize = if (stacked) 126 else (maxWidth.value * .36f).toInt().coerceIn(94, 135)
                Column(verticalArrangement = Arrangement.spacedBy(Space.section)) {
                    FeaturedRound(game, owlSize, compact)
                    val sofa: @Composable (Modifier) -> Unit = {
                        ModeTile(it, R.drawable.sofa, "Soffquiz",
                            if (game.pendingHome == HomeAction.Sofa) "Öppnar …" else "Spela på tv",
                            Pink, artSize) { game.sofa() }
                    }
                    val duel: @Composable (Modifier) -> Unit = {
                        ModeTile(it, R.drawable.duel, "Ny duell", when {
                            game.guest -> "Kräver konto"
                            game.pendingHome == HomeAction.Duel -> "Skapar duell …"
                            else -> "Utmana en vän"
                        }, Mint, artSize, locked = game.guest, delay = 65, action = game::create)
                    }
                    if (stacked) {
                        sofa(Modifier.fillMaxWidth())
                        duel(Modifier.fillMaxWidth())
                    } else Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                        horizontalArrangement = Arrangement.spacedBy(Space.group)) {
                        sofa(Modifier.weight(1f).fillMaxHeight())
                        duel(Modifier.weight(1f).fillMaxHeight())
                    }
                }
            }
            if (!game.guest) ActiveDuels(game)
        }
        HomeBar(game) { scope.launch { scroll.animateScrollTo(0) } }
    }
}

@Composable
private fun PlayerHeader(game: Game) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Space.item)) {
        Row(Modifier.weight(1f).tilePress(game::profile), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            Avatar(game.name, if (game.pendingHome == HomeAction.Profile) Mist else Lavender, size = 48)
            Column {
                Text(game.name, style = QuizType.heading, color = Ink, fontSize = 22.sp,
                    maxLines = 1, overflow = TextOverflow.Ellipsis)
                Copy(if (game.guest) "Gäst" else "Profil", size = 15)
            }
        }
        Row(Modifier.tilePress(game::join).semantics { contentDescription = "Ange duellkod" }
            .background(Color.White, CircleShape).border(1.dp, TintedEdge, CircleShape)
            .padding(horizontal = Space.group), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
            HomeIcon(HomeSymbol.Hash, 18)
            if (LocalDensity.current.fontScale < 1.35f) Title("Duellkod", 15, style = QuizType.action)
        }
    }
}

@Composable
private fun FeaturedRound(game: Game, side: Dp, compact: Boolean) {
    Box(Modifier.fillMaxWidth().padding(top = Space.tight).arrive()
        .tilePress(game::browse).featurePanel(owlSize = side)
        .heightIn(min = if (compact) 182.dp else 210.dp), contentAlignment = Alignment.CenterStart) {
        Column(Modifier.padding(start = Space.panel, end = side * .84f, top = 24.dp, bottom = 24.dp)) {
            Title("Mot alla", if (compact) 30 else 36, style = QuizType.welcome)
            Copy("10 frågor", Ink, size = 17, modifier = Modifier.padding(top = Space.micro))
            Spacer(Modifier.height(24.dp))
            Row(Modifier.background(Ink, CircleShape).heightIn(min = 48.dp)
                .padding(horizontal = Space.panel, vertical = Space.tight),
                horizontalArrangement = Arrangement.spacedBy(Space.tight), verticalAlignment = Alignment.CenterVertically) {
                Title("Spela", 17, Color.White, style = QuizType.action, modifier = Modifier.weight(1f, fill = false))
                HomeIcon(HomeSymbol.Arrow, 20, Color.White)
            }
        }
        Owl(side, Modifier.align(Alignment.CenterEnd), interactive = true)
    }
}

@Composable
private fun ModeTile(
    modifier: Modifier, art: Int, title: String, detail: String, color: Color, artSize: Int, locked: Boolean = false,
    delay: Int = 40, action: () -> Unit,
) {
    Box(modifier.arrive(delay).tilePress(action).featurePanel(color, circles = true)) {
        Column(Modifier.padding(start = Space.group, top = Space.group, end = Space.item)) {
            Title(title, 24)
            Copy(detail, Ink, size = 16, modifier = Modifier.padding(top = Space.micro))
            Spacer(Modifier.height(artSize.dp + Space.item))
        }
        GameArt(art, artSize, Modifier.align(Alignment.BottomEnd).offset(y = (-9).dp))
        Box(Modifier.align(Alignment.BottomStart).padding(Space.item)
            .size(38.dp).background(Ink, CircleShape).border(1.5.dp, Color.White, CircleShape),
            contentAlignment = Alignment.Center) {
            if (locked) Icon(Icons.Rounded.Lock, null, modifier = Modifier.size(17.dp), tint = Color.White)
            else HomeIcon(HomeSymbol.Arrow, 18, Color.White)
        }
    }
}

@Composable
private fun HomeBar(game: Game, toTop: () -> Unit) {
    val badge = game.social?.board?.badge ?: 0
    Row(Modifier.fillMaxWidth().background(Edge, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
        .padding(top = 1.dp).background(Color.White, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
        .padding(horizontal = Space.group, vertical = Space.item),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        HomeItem(HomeSymbol.Play, "Spela", active = true, action = toTop)
        HomeItem(HomeSymbol.Friends, "Vänner", badge = badge, action = game::friends)
        HomeItem(HomeSymbol.Profile, "Profil", action = game::profile)
    }
}

@Composable
private fun RowScope.HomeItem(
    symbol: HomeSymbol, text: String, active: Boolean = false, badge: Int = 0, action: () -> Unit,
) {
    val shape = RoundedCornerShape(ShapeSize.action.dp)
    Box(Modifier.weight(1f).tilePress(action).semantics { selected = active }
        .then(if (active) Modifier.background(SelectedTab, shape) else Modifier)
        .padding(vertical = Space.tight), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            val tint = if (active) Accent else Muted
            HomeIcon(symbol, 22, tint)
            Title(text, 14, tint, centered = true, style = QuizType.action)
        }
        if (badge > 0) Box(Modifier.align(Alignment.TopCenter).offset(25.dp, (-4).dp)) {
            SocialBadge(badge, "olästa meddelanden och förfrågningar")
        }
    }
}

@Composable
private fun ActiveDuels(game: Game) {
    val turns = game.duels.count { it.action == "pick" || it.action == "play" }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Title("Dina dueller", 23, modifier = Modifier.weight(1f))
        if (turns > 0) Tag("Din tur · $turns", Ink, Mint)
    }
    if (game.duels.isEmpty()) {
        Tile(padding = Space.group) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                GameArt(R.drawable.code, 36)
                Copy("Bjud in en vän eller ange en duellkod så visas er match här.", size = 15)
            }
        }
    }
    game.duels.sortedBy { when (it.action) { "done" -> 2; "wait" -> 1; else -> 0 } }.forEach { duel ->
        Tile(action = { game.match(duel.id) }, padding = Space.group) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                Avatar(duel.other ?: "?", Mist)
                Column(Modifier.weight(1f)) {
                    Title(duel.other ?: "Kod ${duel.code}", 18)
                    val label = when (duel.action) {
                        "wait" -> "Väntar på ${duel.other ?: "en vän"}"
                        "done" -> duel.verdict
                        else -> "Din tur · rond ${duel.round + 1}"
                    }
                    Copy(label, if (duel.action in listOf("pick", "play")) Accent else Muted, size = 14)
                }
                Title(duel.score, 19)
            }
        }
    }
}

@Composable
fun Join(game: Game) {
    var code by rememberSaveable(game.inviteCode) { mutableStateOf(game.inviteCode) }
    Header("Gå med", game::back)
    GameArt(R.drawable.code, 135, Modifier.arrive())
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
