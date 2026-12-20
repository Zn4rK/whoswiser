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
    Owl(if (compactWidth() || naming) 140.dp else 196.dp, Modifier.background(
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
        leadingIcon = if (compactWidth()) null else ({ Icon(Icons.Rounded.Person, null, tint = Accent) }),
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
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth()) {
            // Reserve enough height for the wordmark, player and gaps. Grow with larger text
            // and let this area scroll rather than clipping the third action on short phones.
            val short = maxHeight < 600.dp
            val gap = if (short) Space.item else Space.section
            val top = if (short) Space.item else Space.screen
            val brand = if (short) 190.dp else 222.dp
            val reserved = top * 2 + gap * 4 + brand * (177f / 1010f) + 48.dp
            val height = ((maxHeight - reserved) / 3).coerceIn(124.dp, 174.dp)
            Column(
                Modifier.fillMaxWidth().verticalScroll(scroll).padding(horizontal = Space.screen, vertical = top),
                verticalArrangement = Arrangement.spacedBy(gap),
            ) {
                Wordmark(Modifier.width(brand).align(Alignment.CenterHorizontally))
                PlayerHeader(game)
                ModeCard("Mot alla", "10 frågor", "Spela", Apricot, height, action = game::browse)
                ModeCard("Soffquiz", "Spela på tv", if (game.pendingHome == HomeAction.Sofa) "Öppnar …" else "Skapa rum",
                    Pink, height, R.drawable.sofa, delay = 40) { game.sofa() }
                ModeCard("Ny duell", "Utmana en vän", when {
                    game.guest -> "Logga in"
                    game.pendingHome == HomeAction.Duel -> "Skapar …"
                    else -> "Utmana"
                }, Mint, height, R.drawable.duel, locked = game.guest, delay = 65, action = game::create)
                if (!game.guest) ActiveDuels(game)
            }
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
            if (!compactWidth()) HomeIcon(HomeSymbol.Hash, 18)
            Title("Duellkod", 15, style = QuizType.action)
        }
    }
}

@Composable
private fun ModeCard(
    title: String, detail: String, button: String, color: Color, height: Dp,
    art: Int? = null, locked: Boolean = false, delay: Int = 0, action: () -> Unit,
) {
    val scale = LocalDensity.current.fontScale
    val center = if (scale > 1.15f) .81f else .76f
    BoxWithConstraints(
        Modifier.fillMaxWidth().arrive(delay).tilePress(action).featurePanel(color, artCenter = center)
            .heightIn(min = height),
        contentAlignment = Alignment.CenterStart,
    ) {
        val compact = maxWidth < 320.dp || height < 145.dp
        val inset = if (compact) Space.group else Space.panel
        val area = maxWidth * (1f - center) * 2f
        val side = if (art == null) minOf(area, height - 3.dp)
            else minOf(area * .82f, height * .85f)
        val position = Modifier.align(Alignment.CenterEnd).offset(x = (side - area) / 2)
        val vertical = if (compact) Space.tight else Space.item
        Column(Modifier.padding(start = inset, end = (area + side) / 2, top = vertical, bottom = vertical)) {
            Title(title, if (compact) 27 else 30, style = QuizType.welcome)
            Copy(detail, Ink, size = 16, modifier = Modifier.padding(top = Space.micro))
            Spacer(Modifier.height(if (compact) Space.tight else Space.group))
            Row(Modifier.background(Ink, CircleShape).heightIn(min = 42.dp)
                .padding(horizontal = if (compact) Space.item else Space.group, vertical = Space.tight),
                horizontalArrangement = Arrangement.spacedBy(Space.tight), verticalAlignment = Alignment.CenterVertically) {
                Title(button, 16, Color.White, style = QuizType.action, modifier = Modifier.weight(1f, fill = false))
                if (locked) Icon(Icons.Rounded.Lock, null, modifier = Modifier.size(17.dp), tint = Color.White)
                else HomeIcon(HomeSymbol.Arrow, 18, Color.White)
            }
        }
        if (art == null) Owl(side, position, interactive = true)
        else GameArt(art, side.value.toInt(), position)
    }
}

@Composable
private fun HomeBar(game: Game, toTop: () -> Unit) {
    val badge = game.social?.board?.badge ?: 0
    Row(Modifier.fillMaxWidth().background(Edge, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
        .padding(top = 1.dp).background(Color.White, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
        .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom))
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
                Avatar(duel.other ?: "?", if (duel.other == null) Mist else Lavender)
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
    FeatureRow(Mint, { GameArt(R.drawable.duel, it) }) {
        Title("Har du en kod?", 25)
        Copy("Skriv de fem tecknen som din vän delade med dig.", Ink)
    }
    OutlinedTextField(code, {
        code = it.substringAfterLast('/').trim().uppercase().filter { c -> c.isLetterOrDigit() }.take(5)
    }, Modifier.fillMaxWidth(), shape = RoundedCornerShape(ShapeSize.field.dp), singleLine = true,
        label = { Text("Duellkod") },
        colors = OutlinedTextFieldDefaults.colors(unfocusedContainerColor = Color.White, focusedContainerColor = Color.White),
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { if (code.length == 5) game.lookup(code) })
    CTA(if (game.busy) "Söker …" else "Hitta duell", enabled = code.length == 5 && !game.busy) { game.lookup(code) }
}

@Composable
fun Challenge(game: Game, invite: Invite) {
    Header("Inbjudan", game::back)
    FeatureRow(Mint, { GameArt(R.drawable.duel, it) }) {
        Title("${invite.hostName} utmanar dig!", 25)
        Copy(if (invite.joinable) "Sex ronder med tre frågor i varje. Flest rätt vinner!" else "Duellen är stängd.", Ink)
    }
    CTA(if (game.busy) "Ansluter …" else "Anta utmaningen", enabled = invite.joinable && !game.busy) {
        game.accept(invite.code)
    }
}
