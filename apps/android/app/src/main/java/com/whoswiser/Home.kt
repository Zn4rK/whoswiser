package com.whoswiser

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.activity.compose.BackHandler
import androidx.compose.material.icons.rounded.DateRange
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Person
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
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

/** Matches HomeLayout on iOS. The daily row has a slot even before its snapshot arrives. */
internal class HomeLayout(height: Dp, hasTurn: Boolean, hasResume: Boolean) {
    private val short = height < 600.dp
    val gap = if (short) Space.item else Space.section
    val inset = if (short) Space.item else Space.screen
    val brand = if (short) 190.dp else 222.dp
    private val headerHeight = brand * (177f / 1010f) + 48.dp
    private val shortcutCount = 1 + (if (hasTurn) 1 else 0) + (if (hasResume) 1 else 0)
    private val reserved = headerHeight + (76.dp + gap) * shortcutCount + inset * 2 + gap * 3
    val modesHeight = (height - reserved).coerceIn(348.dp, 498.dp)
}

@Composable
fun Home(game: Game, scroll: ScrollState) {
    val scope = rememberCoroutineScope()
    val owner = LocalLifecycleOwner.current
    LaunchedEffect(owner, game) {
        owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                game.refreshProgress()
                delay(PlayerProgress.untilTomorrow())
            }
        }
    }
    val firstTurn = game.duels.firstOrNull { it.action == "pick" || it.action == "play" }
    val resume = game.progress?.resume
    Column(Modifier.widthIn(max = Space.pageLimit).fillMaxSize()) {
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth()) {
            val layout = HomeLayout(maxHeight, firstTurn != null, resume != null)
            Column(
                Modifier.fillMaxWidth().verticalScroll(scroll).padding(horizontal = pageInset(), vertical = layout.inset),
                verticalArrangement = Arrangement.spacedBy(layout.gap),
            ) {
                Wordmark(Modifier.width(layout.brand).align(Alignment.CenterHorizontally))
                PlayerHeader(game)
                if (firstTurn != null) {
                    val press = remember(firstTurn.id) { IconPress() }
                    Shortcut("Din tur · Rond ${firstTurn.round + 1}", firstTurn.other ?: "Dela kod ${firstTurn.code}",
                        { GameArt(R.drawable.duel, 44, press = press) }, SelectedTab) { press.play(); game.match(firstTurn.id) }
                } else if (resume != null) ResumeSet(game, resume)
                MainMode(layout.modesHeight * .46f, game.accessory, game::browse)
                MultiplayerModes(game, layout.modesHeight * .54f, layout.gap)
                if (firstTurn != null && resume != null) ResumeSet(game, resume)
                val daily = game.progress?.daily
                val retry = game.progressFailed
                Shortcut("Dagens utmaning",
                    if (retry) "Försök hämta dagens quiz igen" else daily?.detail ?: "Nytt quiz varje dag", {
                        Box(Modifier.size(42.dp).background(if (daily?.completed == true) CorrectTint else Butter, CircleShape),
                            contentAlignment = Alignment.Center) {
                            Icon(if (daily?.completed == true) Icons.Rounded.Check else Icons.Rounded.DateRange,
                                null, tint = Ink)
                        }
                    }) {
                    if (daily != null && !retry) game.openTicket(daily.ticket)
                    else scope.launch {
                        game.refreshProgress()
                        if (!game.progressFailed) game.progress?.daily?.let { game.openTicket(it.ticket) }
                    }
                }
                if (!game.guest) ActiveDuels(game, firstTurn)
            }
        }
    }
}

@Composable
private fun ResumeSet(game: Game, ticket: Ticket) {
    val topic = ticket.category ?: MIXED
    Shortcut("Fortsätt · $topic", "${ticket.answered} av ${ticket.questionCount} svar",
        { TopicIcon(topic, 36) }, Mist) { game.openTicket(ticket) }
}

@Composable
private fun Shortcut(title: String, detail: String, icon: @Composable () -> Unit,
                     color: Color = Color.White, action: () -> Unit) {
    Tile(color = color, action = action, padding = Space.item, horizontalPadding = Space.group, radius = ShapeSize.action) {
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            icon()
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title(title, 18)
                Copy(detail, size = 14)
            }
            RowIndicator()
        }
    }
}

@Composable
internal fun ProfileAvatar(category: String, size: Int, press: IconPress? = null) {
    Box(Modifier.size(size.dp).background(topicPaper(category), CircleShape), contentAlignment = Alignment.Center) {
        TopicIcon(category, size * 7 / 10, press?.progress())
    }
}

@Composable
private fun PlayerHeader(game: Game) {
    val press = remember { IconPress() }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Space.item)) {
        Row(Modifier.weight(1f).tilePress({ press.play(); game.profile() }, !game.busy), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            ProfileAvatar(game.avatar, 48, press)
            Column {
                Text(game.name, style = QuizType.heading, color = Ink, fontSize = 22.sp,
                    maxLines = 1, overflow = TextOverflow.Ellipsis)
                val level = game.progress?.let { "Nivå ${Collectibles.level(it.correct)}" }
                Copy(level ?: if (game.guest) "Gäst" else "Profil", size = 15)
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
private fun MainMode(height: Dp, accessory: String?, play: () -> Unit) {
    val fontScale = LocalDensity.current.fontScale
    val center = if (fontScale > 1.15f) .81f else .75f
    BoxWithConstraints(Modifier.fillMaxWidth().arrive().tilePress(play)
        .featurePanel(Apricot, artCenter = center).heightIn(min = height),
        contentAlignment = Alignment.CenterStart) {
        val compact = maxWidth < 326.dp || height < 175.dp
        val inset = if (compact) Space.group else Space.panel
        val area = maxWidth * (1f - center) * 2f
        val side = minOf(area, height, maxWidth * .47f)
        Column(Modifier.padding(start = inset, end = (area + side) / 2, top = inset, bottom = inset)) {
            Title("Mot alla", if (compact) 30 else 36, style = QuizType.welcome)
            Copy("10 frågor", Ink, size = 17, modifier = Modifier.padding(top = Space.micro))
            Spacer(Modifier.height(if (compact) Space.item else Space.panel))
            Row(Modifier.background(Ink, CircleShape).heightIn(min = 46.dp)
                .padding(horizontal = Space.group, vertical = Space.tight),
                horizontalArrangement = Arrangement.spacedBy(Space.tight), verticalAlignment = Alignment.CenterVertically) {
                Title("Spela", 18, Color.White, style = QuizType.action, modifier = Modifier.weight(1f, fill = false))
                HomeIcon(HomeSymbol.Arrow, 19, Color.White)
            }
        }
        Owl(side, Modifier.align(Alignment.CenterEnd).offset(x = (side - area) / 2), interactive = true, accessory = accessory)
    }
}

@Composable
private fun MultiplayerModes(game: Game, height: Dp, gap: Dp) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        // Keep both actions legible when the player increases the system text size.
        val stack = (maxWidth - gap) / 2 < 132.dp * LocalDensity.current.fontScale.coerceAtLeast(1f)
        val side = minOf(height - 86.dp, (maxWidth - gap) / 2 - Space.group)
        val sofaLabel = if (game.pendingHome == HomeAction.Sofa) "Öppnar …" else "Skapa rum"
        val duelLabel = when {
            game.guest -> "Logga in"
            game.pendingHome == HomeAction.Duel -> "Skapar …"
            else -> "Utmana"
        }
        @Composable fun sofa(modifier: Modifier) {
            MultiplayerMode(modifier, "Soffquiz", sofaLabel, Pink, R.drawable.sofa, R.drawable.scene_sofa,
                height, side, stack, false, 40) { game.sofa() }
        }
        @Composable fun duel(modifier: Modifier) {
            MultiplayerMode(modifier, "Ny duell", duelLabel, Mint, R.drawable.duel, R.drawable.scene_duel,
                height, side, stack, game.guest, 70, game::create)
        }
        if (stack) Column(verticalArrangement = Arrangement.spacedBy(gap)) {
            sofa(Modifier.fillMaxWidth())
            duel(Modifier.fillMaxWidth())
        } else Row(horizontalArrangement = Arrangement.spacedBy(gap), modifier = Modifier.height(IntrinsicSize.Min)) {
            sofa(Modifier.weight(1f).fillMaxHeight())
            duel(Modifier.weight(1f).fillMaxHeight())
        }
    }
}

@Composable
private fun MultiplayerMode(
    modifier: Modifier, title: String, action: String, color: Color, art: Int, scene: Int,
    height: Dp, side: Dp, horizontal: Boolean, locked: Boolean, delay: Int, open: () -> Unit,
) {
    val face = modifier.arrive(delay).tilePress(open).featurePanel(color, artCenter = if (horizontal) .8f else .5f)
    val compact = compactWidth()
    val inset = if (compact) Space.item else Space.group
    @Composable fun illustration(side: Dp) {
        Box(Modifier.size(side), contentAlignment = Alignment.Center) {
            Image(painterResource(scene), null, Modifier.fillMaxSize())
            val sofa = art == R.drawable.sofa
            GameArt(art, (side * (if (sofa) .76f else .82f)).value.toInt(),
                Modifier.offset(y = side * (if (sofa) .07f else -.02f)), delayMs = if (sofa) 1650L else 3350L)
        }
    }
    @Composable fun caption(modifier: Modifier) {
        Column(modifier, verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            Title(title, if (compact) 23 else 26, style = QuizType.welcome)
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title(action, 16, style = QuizType.label, modifier = Modifier.weight(1f))
                if (locked) Icon(Icons.Rounded.Lock, null, modifier = Modifier.size(16.dp), tint = Ink)
                else HomeIcon(HomeSymbol.Arrow, 18)
            }
        }
    }
    if (horizontal) {
        Row(face.padding(start = Space.group, end = Space.tight, top = Space.tight, bottom = Space.tight),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            caption(Modifier.weight(1f))
            illustration(88.dp)
        }
    } else {
        Column(face.heightIn(min = height).padding(top = Space.tight, bottom = inset),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.weight(1f), contentAlignment = Alignment.Center) { illustration(side) }
            caption(Modifier.padding(horizontal = inset))
        }
    }
}

internal enum class MainTab { Play, Friends, Profile }

internal val Screen.tab: MainTab? get() = when (this) {
    Screen.Home -> MainTab.Play
    Screen.Friends -> MainTab.Friends
    is Screen.Account -> MainTab.Friends.takeIf { destination == AfterLogin.Friends }
    is Screen.PlayerProfile -> MainTab.Profile
    else -> null
}

@Composable
internal fun TabHeading(label: String, end: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        Title(label, 26, modifier = Modifier.weight(1f).semantics { heading() })
        end()
    }
}

@Composable
internal fun HomeBar(game: Game, current: MainTab, toTop: () -> Unit) {
    val badge = game.social?.board?.badge ?: 0
    Row(Modifier.fillMaxWidth().selectableGroup().background(Edge, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
        .padding(top = 1.dp).background(Color.White, RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
        .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom))
        .padding(horizontal = Space.group, vertical = Space.item),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        HomeItem(HomeSymbol.Play, "Spela", active = current == MainTab.Play) {
            if (current == MainTab.Play) toTop() else game.home()
        }
        HomeItem(HomeSymbol.Friends, "Vänner", active = current == MainTab.Friends, badge = badge) {
            if (current == MainTab.Friends) toTop() else game.friends()
        }
        HomeItem(HomeSymbol.Profile, "Profil", active = current == MainTab.Profile) {
            if (current == MainTab.Profile) toTop() else game.profile()
        }
    }
}

@Composable
private fun RowScope.HomeItem(
    symbol: HomeSymbol, text: String, active: Boolean = false, badge: Int = 0, action: () -> Unit,
) {
    val shape = RoundedCornerShape(ShapeSize.action.dp)
    Box(Modifier.weight(1f).tilePress(action, role = Role.Tab).semantics { selected = active }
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
private fun ActiveDuels(game: Game, priority: Duel?) {
    val others = game.duels.filterNot { it.id == priority?.id }
    if (others.isEmpty() && priority != null) return
    val turns = others.count { it.action == "pick" || it.action == "play" }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Title("Dina dueller", 22, modifier = Modifier.weight(1f))
        if (turns > 0) Tag("Din tur · $turns", Ink, Mint)
    }
    if (game.duels.isEmpty()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            GameArt(R.drawable.code, 32)
            Copy("Här ser du dina matcher när du utmanat en vän.", size = 15)
        }
    }
    others.sortedBy { when (it.action) { "done" -> 2; "wait" -> 1; else -> 0 } }.forEach { duel ->
        Tile(action = { game.match(duel.id) }, padding = Space.group) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                Avatar(duel.other ?: "?", if (duel.action in listOf("pick", "play")) Sun else Mist)
                Column(Modifier.weight(1f)) {
                    Title(duel.other ?: "Bjud in en vän", 18, style = QuizType.label)
                    val label = when (duel.action) {
                        "wait" -> if (duel.other == null) "Väntar på en vän" else "Väntar på svar"
                        "done" -> duel.verdict
                        else -> "Din tur · rond ${duel.round + 1}"
                    }
                    Copy(label, if (duel.action in listOf("pick", "play")) Accent else Muted, size = 14)
                }
                Title(duel.score, 22, style = QuizType.number)
                RowIndicator()
            }
        }
    }
}

@Composable
fun Join(game: Game) {
    var code by rememberSaveable(game.inviteCode) { mutableStateOf(game.inviteCode) }
    Header("Gå med", game::back)
    FeatureRow(Mint, { GameArt(R.drawable.code, it) }) {
        Title("Har du en kod?", 25)
        Copy("Skriv in de fem tecknen eller klistra in länken från din vän.", Ink)
    }
    OutlinedTextField(code, {
        code = it.substringAfterLast('/').trim().uppercase().filter { c -> c.isLetterOrDigit() }.take(5)
    }, Modifier.fillMaxWidth(), shape = RoundedCornerShape(ShapeSize.field.dp), singleLine = true,
        label = { Text("Duellkod") },
        colors = OutlinedTextFieldDefaults.colors(unfocusedContainerColor = Color.White, focusedContainerColor = Color.White),
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { if (code.length == 5) game.lookup(code) })
    CTA(if (game.busy) "Söker …" else "Hitta duellen", enabled = code.length == 5 && !game.busy) { game.lookup(code) }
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
