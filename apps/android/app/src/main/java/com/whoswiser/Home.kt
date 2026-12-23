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
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.dp

@Composable
fun Welcome(game: Game) {
    val invited = game.inviteCode.isNotEmpty()
    var guest by rememberSaveable(game.origin, invited) { mutableStateOf(false) }
    var demo by remember(invited) { mutableStateOf(false) }
    val showSignIn = game.sessionReady && !game.hasSession && !game.awaitingName && !game.retryLogin
    LaunchedEffect(game.origin, showSignIn) {
        if (showSignIn) game.loadProviders()
    }
    val enabled = game.providers?.available == true
    val naming = game.awaitingName || guest
    val back = {
        guest = false
        demo = false
        if (game.awaitingName) game.cancelLogin()
    }
    BackHandler(enabled = naming || demo || (invited && showSignIn)) {
        if (naming || demo) { if (!game.busy) back() } else game.dismissInvite()
    }
    Wordmark(Modifier.fillMaxWidth().padding(top = Space.tight).arrive(), large = true)
    Owl(if (compactWidth() || naming || demo) 140.dp else 196.dp, Modifier.background(
        androidx.compose.ui.graphics.Brush.radialGradient(listOf(Apricot, Apricot.copy(alpha = 0f))),
    ).arrive(30), interactive = true)
    Tile(Modifier.arrive(65)) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.group),
            horizontalAlignment = Alignment.CenterHorizontally) {
            when {
                game.retryLogin -> RetryLogin(game)
                !game.sessionReady || game.hasSession -> {
                    if (game.busy) Title(txt(R.string.welcome), 25, centered = true)
                    else {
                        Title(txt(R.string.welcome_back), 25, centered = true)
                        CTA(txt(R.string.reconnect)) { game.resumeSession() }
                    }
                }
                demo && game.canUseDemo -> DemoSignIn(game, back)
                naming -> {
                    PlayerName(game, account = game.awaitingName)
                    TextButton(onClick = back, enabled = !game.busy) { Text(txt(R.string.back)) }
                }
                invited -> {
                    Title(txt(R.string.challenged), 26, centered = true)
                    Title(txt(R.string.invite_code, game.inviteCode), 17, Accent, style = QuizType.label)
                    Copy(txt(R.string.duels_login_prompt), centered = true)
                    ProviderOptions(game)
                    TextButton(onClick = game::dismissInvite, enabled = !game.busy) { Text(txt(R.string.cancel)) }
                }
                else -> {
                    Title(txt(R.string.play_together), 26, centered = true)
                    if (game.checkingProviders && game.providers == null) {
                        ProviderOptions(game)
                        CTA(txt(R.string.guest_play), enabled = !game.busy) { guest = true }
                    } else if (enabled) {
                        Copy(txt(R.string.welcome_sign_in), centered = true)
                        ProviderOptions(game)
                        CTA(txt(R.string.guest_play), enabled = !game.busy) { guest = true }
                    } else {
                        PlayerName(game, account = false)
                        ProviderOptions(game)
                    }
                    if (game.canUseDemo) TextButton(onClick = { demo = true }, enabled = !game.busy) {
                        Text(txt(R.string.demo_account), style = QuizType.action)
                    }
                }
            }
        }
    }
    if (!game.busy && !naming && !game.retryLogin) AppLanguagePicker()
    AccountLinks()
    if (!demo && !game.busy && !game.awaitingName && !game.retryLogin) ServerSettings(game)
}

@Composable
private fun DemoSignIn(game: Game, back: () -> Unit) {
    // Neither field belongs in saved instance state, even on an interrupted sign-in.
    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    val ready = username.isNotBlank() && password.isNotEmpty() && !game.busy
    val submit = {
        if (ready) {
            game.signInDemo(username, password)
            password = ""
        }
    }
    Title(txt(R.string.demo_account), 25, centered = true)
    Copy(txt(R.string.demo_info), centered = true)
    OutlinedTextField(
        username, { if (it.length <= 64) username = it }, Modifier.fillMaxWidth(),
        enabled = !game.busy, singleLine = true, label = { Text(txt(R.string.demo_username)) },
        shape = RoundedCornerShape(ShapeSize.field.dp),
        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Next),
    )
    OutlinedTextField(
        password, { if (it.length <= 256) password = it }, Modifier.fillMaxWidth(),
        enabled = !game.busy, singleLine = true, label = { Text(txt(R.string.demo_password)) },
        shape = RoundedCornerShape(ShapeSize.field.dp), visualTransformation = PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, autoCorrectEnabled = false,
            imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { submit() },
    )
    CTA(txt(R.string.sign_in), enabled = ready, action = submit)
    TextButton(onClick = back, enabled = !game.busy) { Text(txt(R.string.cancel)) }
}

@Composable
private fun PlayerName(game: Game, account: Boolean) {
    var nick by rememberSaveable(game.origin, account) { mutableStateOf("") }
    val ready = nick.isNotBlank() && !game.busy
    val submit = { if (account) game.completeLogin(nick) else game.register(nick) }
    if (account) {
        Title(txt(R.string.choose_name), 26)
        Copy(txt(R.string.name_hint), centered = true)
    }
    OutlinedTextField(nick, { if (it.length <= 16) nick = it }, Modifier.fillMaxWidth(),
        label = { Text(txt(R.string.player_name)) }, shape = RoundedCornerShape(ShapeSize.field.dp), singleLine = true,
        leadingIcon = if (compactWidth()) null else ({ Icon(Icons.Rounded.Person, null, tint = Accent) }),
        trailingIcon = { Copy("${nick.length}/16", size = 13, modifier = Modifier.padding(end = Space.group)) },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { if (ready) submit() })
    CTA(if (account) txt(R.string.create_account) else txt(R.string.guest_play), enabled = ready, action = submit)
    if (!account) Copy(txt(R.string.guest_hint), centered = true, size = 14)
}

enum class HomeAction { Profile, Duel, Sofa }

/** Matches HomeLayout on iOS. The daily row has a slot even before its snapshot arrives. */
internal class HomeLayout(height: Dp, hasTurn: Boolean, hasResume: Boolean) {
    private val short = height < 600.dp || (hasTurn || hasResume) && height < 700.dp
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
    LaunchedEffect(owner, game, QuestionLanguage.current) {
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
                    Shortcut(txt(R.string.turn_round, firstTurn.round + 1), firstTurn.other ?: txt(R.string.share_code, firstTurn.code),
                        { GameArt(R.drawable.duel, 44, press = press) }, SelectedTab) { press.play(); game.match(firstTurn.id) }
                } else if (resume != null) ResumeSet(game, resume)
                MainMode(layout.modesHeight * .46f, game.accessory, game::browse)
                MultiplayerModes(game, layout.modesHeight * .54f, layout.gap)
                if (firstTurn != null && resume != null) ResumeSet(game, resume)
                val daily = game.progress?.daily
                val retry = game.progressFailed
                Shortcut(txt(R.string.daily_challenge),
                    if (retry) txt(R.string.daily_retry) else daily?.detail ?: txt(R.string.daily_hint), {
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
    Shortcut(txt(R.string.resume_topic, topicName(topic)), txt(R.string.answer_count, ticket.answered, ticket.questionCount),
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
                val level = game.progress?.let { txt(R.string.level, Collectibles.level(it.correct)) }
                Copy(level ?: if (game.guest) txt(R.string.guest) else txt(R.string.profile), size = 15)
            }
        }
        Row(Modifier.tilePress(game::join).semantics { contentDescription = txt(R.string.enter_code) }
            .background(Color.White, CircleShape).border(1.dp, TintedEdge, CircleShape)
            .padding(horizontal = Space.group), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
            if (!compactWidth()) HomeIcon(HomeSymbol.Hash, 18)
            Title(txt(R.string.duel_code), 15, style = QuizType.action)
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
        // The English mode name needs two lines on phones. Fit both lines
        // inside the reserved card before allowing large accessibility text to grow it.
        val title = txt(R.string.play_everyone)
        val nameWidth = with(LocalDensity.current) { (maxWidth - inset - (area + side) / 2).roundToPx() }
        val twoLines = rememberTextMeasurer().measure(title, QuizType.welcome.copy(
            fontSize = if (compact) 30.sp else 36.sp
        )).size.width > nameWidth
        val vertical = if (twoLines) Space.tight else inset
        val titleSize = when {
            twoLines && compact -> 27
            compact -> 30
            twoLines && height < 210.dp -> 32
            else -> 36
        }
        Column(Modifier.padding(start = inset, end = (area + side) / 2, top = vertical, bottom = vertical)) {
            Title(title, titleSize, style = if (twoLines) QuizType.welcome.copy(lineHeight = 1.06.em) else QuizType.welcome)
            Copy(txt(R.string.ten_questions), Ink, size = 17, modifier = Modifier.padding(top = Space.micro))
            Spacer(Modifier.height(if (twoLines && compact) Space.tight else if (compact || twoLines) Space.item else Space.panel))
            Row(Modifier.background(Ink, CircleShape).heightIn(min = 46.dp)
                .padding(horizontal = Space.group, vertical = Space.tight),
                horizontalArrangement = Arrangement.spacedBy(Space.tight), verticalAlignment = Alignment.CenterVertically) {
                Title(txt(R.string.play), 18, Color.White, style = QuizType.action, modifier = Modifier.weight(1f, fill = false))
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
        val sofaLabel = txt(R.string.create_or_join)
        val duelLabel = when {
            game.guest -> txt(R.string.sign_in)
            game.pendingHome == HomeAction.Duel -> txt(R.string.creating)
            else -> txt(R.string.challenge)
        }
        @Composable fun sofa(modifier: Modifier) {
            MultiplayerMode(modifier, txt(R.string.couch_quiz), sofaLabel, Pink, R.drawable.sofa, R.drawable.scene_sofa,
                height, side, stack, false, 40, game::chooseSofa)
        }
        @Composable fun duel(modifier: Modifier) {
            MultiplayerMode(modifier, txt(R.string.new_duel), duelLabel, Mint, R.drawable.duel, R.drawable.scene_duel,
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
        HomeItem(HomeSymbol.Play, txt(R.string.play), active = current == MainTab.Play) {
            if (current == MainTab.Play) toTop() else game.home()
        }
        HomeItem(HomeSymbol.Friends, txt(R.string.friends), active = current == MainTab.Friends, badge = badge) {
            if (current == MainTab.Friends) toTop() else game.friends()
        }
        HomeItem(HomeSymbol.Profile, txt(R.string.profile), active = current == MainTab.Profile) {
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
            SocialBadge(badge, txt(R.string.unread_badge))
        }
    }
}

@Composable
private fun ActiveDuels(game: Game, priority: Duel?) {
    val others = game.duels.filterNot { it.id == priority?.id }
    if (others.isEmpty() && priority != null) return
    val turns = others.count { it.action == "pick" || it.action == "play" }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Title(txt(R.string.your_duels), 22, modifier = Modifier.weight(1f))
        if (turns > 0) Tag(txt(R.string.turn_count, turns), Ink, Mint)
    }
    if (game.duels.isEmpty()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            GameArt(R.drawable.code, 32)
            Copy(txt(R.string.first_duel), size = 15)
        }
    }
    others.sortedBy { when (it.action) { "done" -> 2; "wait" -> 1; else -> 0 } }.forEach { duel ->
        Tile(action = { game.match(duel.id) }, padding = Space.group) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                Avatar(duel.other ?: "?", if (duel.action in listOf("pick", "play")) Sun else Mist)
                Column(Modifier.weight(1f)) {
                    Title(duel.other ?: txt(R.string.invite_friend), 18, style = QuizType.label)
                    val label = when (duel.action) {
                        "wait" -> if (duel.other == null) txt(R.string.wait_friend) else txt(R.string.wait_answer)
                        "done" -> duel.verdict
                        else -> txt(R.string.round_up_next, duel.round + 1)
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
    val valid = invitationCode.matches(code)
    val invalid = code.length >= 5 && !valid
    Header(txt(R.string.join), game::back)
    FeatureRow(Mint, { GameArt(R.drawable.code, it) }) {
        Title(txt(R.string.got_code), 25)
        Copy(txt(R.string.code_help_duel), Ink)
    }
    OutlinedTextField(code, { code = duelCodeInput(it, game.origin) },
        Modifier.fillMaxWidth(), shape = RoundedCornerShape(ShapeSize.field.dp), singleLine = true, isError = invalid,
        label = { Text(txt(R.string.duel_code)) },
        colors = OutlinedTextFieldDefaults.colors(unfocusedContainerColor = Color.White, focusedContainerColor = Color.White),
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { if (valid) game.lookup(code) })
    if (invalid) Copy(txt(R.string.duel_code_hint), ErrorText, size = 15)
    CTA(if (game.busy) txt(R.string.searching) else txt(R.string.find_duel), enabled = valid && !game.busy) { game.lookup(code) }
}

@Composable
fun Challenge(game: Game, invite: Invite) {
    Header(txt(R.string.invite), game::back)
    FeatureRow(Mint, { GameArt(R.drawable.duel, it) }) {
        Title(txt(R.string.host_challenges, invite.hostName), 25)
        Copy(if (invite.joinable) txt(R.string.duel_rules) else txt(R.string.closed_duel), Ink)
    }
    CTA(if (game.busy) txt(R.string.joining) else txt(R.string.accept_challenge), enabled = invite.joinable && !game.busy) {
        game.accept(invite.code)
    }
}
