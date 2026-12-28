package com.whoswiser

import android.content.Context
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color.TRANSPARENT
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.LocalSaveableStateRegistry
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity() {
    private val game by viewModels<Game>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        txt = GameText(resources::getString)
        QuestionLanguage.load(getSharedPreferences("settings", Context.MODE_PRIVATE))
        game.languageChanged()
        // The canvas stays light even when Android switches to night mode.
        val lightBars = SystemBarStyle.light(scrim = TRANSPARENT, darkScrim = TRANSPARENT)
        enableEdgeToEdge(statusBarStyle = lightBars, navigationBarStyle = lightBars)
        open(intent)
        setContent {
            LaunchedEffect(game.browserUrl) {
                val url = game.browserUrl ?: return@LaunchedEffect
                game.browserStarted()
                try {
                    CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(this@MainActivity, Uri.parse(url))
                } catch (_: ActivityNotFoundException) {
                    game.browserReturned(unavailable = true)
                }
            }
            MaterialTheme(typography = gameTypography, colorScheme = lightColorScheme(primary = Accent, onPrimary = Color.White,
                background = CanvasColor, surface = Color.White, onSurface = Ink, onBackground = Ink,
                secondary = Accent, secondaryContainer = Mist, onSecondaryContainer = Ink,
                outline = Muted, onSurfaceVariant = Muted, surfaceVariant = Mist, surfaceContainerHigh = Color.White)) {
                // Drop review UI state (chat drafts, codes, etc.) with the in-memory session.
                if (game.reviewing) {
                    CompositionLocalProvider(LocalSaveableStateRegistry provides null) { Quiz(game) }
                } else Quiz(game)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        open(intent)
    }

    private fun open(input: Intent) {
        game.open(input.data?.takeIf { input.action == Intent.ACTION_VIEW })
        // Never re-process an invitation or an authorization response on rotation.
        setIntent(Intent(this, MainActivity::class.java))
    }

    override fun onResume() {
        super.onResume()
        // If a valid callback arrived, onNewIntent already consumed it. Otherwise the tab was closed.
        game.browserReturned()
    }
}

fun Context.share(text: String) {
    val intent = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
    startActivity(Intent.createChooser(intent, txt(R.string.share)))
}

private data class TabPositions(val play: ScrollState, val friends: LazyListState, val profile: ScrollState)

@Composable
private fun Quiz(game: Game) {
    val page = game.screen
    val tab = page.tab
    val pick = game.pendingPick?.takeIf {
        page == Screen.Home || page is Screen.Browse || page is Screen.PlayerProfile || page is Screen.Match || page is Screen.Result
    }
    val owner = LocalLifecycleOwner.current
    val focus = LocalFocusManager.current
    val route = when (page) {
        Screen.Welcome -> "welcome-${game.awaitingName}-${game.retryLogin}"
        is Screen.Chat -> "chat-${page.id}"
        is Screen.Match -> "match-${page.duel.id}"
        is Screen.Play -> "${page.route}-${page.question.round}-${page.question.index}"
        is Screen.Couch -> "couch-${page.hosting}-${page.room.code}-${page.room.game}-${page.room.index}"
        else -> page::class
    }
    val poll = when (page) {
        is Screen.Match -> if (page.duel.rematchId != null) null else 3500L
        Screen.Home -> if (game.guest) null else 6000L
        else -> null
    }
    // The same room stays live on the podium and through a reset or rematch.
    val roomCode = (page as? Screen.Couch)?.room?.code
    val hosting = page is Screen.Couch && page.hosting
    val roomQuestion = page is Screen.Couch && page.room.question != null
    val compactRoom = roomQuestion && LocalConfiguration.current.screenHeightDp < 720
    val social = game.social?.takeIf { tab != null || page is Screen.Chat }
    LaunchedEffect(social, owner) {
        if (social != null) owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { social.watch() }
    }
    val networks = LocalContext.current.getSystemService(ConnectivityManager::class.java)
    LaunchedEffect(roomCode, hosting, owner, networks) {
        if (roomCode != null) owner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            // Foregrounding always creates a fresh connection. During a network
            // handoff, bypass any ongoing backoff as soon as a new route exists.
            val callback = object : ConnectivityManager.NetworkCallback() {
                var previous = networks?.activeNetwork
                override fun onLost(network: Network) {
                    if (network == previous) previous = null
                }
                override fun onAvailable(network: Network) {
                    if (previous != network) game.roomNetworkChanged()
                    previous = network
                }
            }
            networks?.registerDefaultNetworkCallback(callback, Handler(Looper.getMainLooper()))
            try {
                game.watchRoom(roomCode)
            } finally {
                networks?.unregisterNetworkCallback(callback)
            }
        }
    }
    LaunchedEffect(route, poll, owner) {
        focus.clearFocus()
        if (poll != null) owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            // Refresh the list without blocking a tap into a game mode.
            if (page == Screen.Home) game.refresh()
            while (true) {
                delay(poll)
                game.refresh()
            }
        }
    }
    // Presentation is local UI state. The visible room owns one connection in either layout.
    var mirror by rememberSaveable(hosting) { mutableStateOf(false) }
    val presenting = hosting && mirror
    // The receiver resolves codes against its own origin. Never send local test codes to it.
    val cast = if (hosting && roomCode != null && !game.reviewing && BuildConfig.CAST_ID.isNotEmpty() && game.origin == BuildConfig.ORIGIN)
        hostCast(roomCode) else null
    BackHandler(enabled = pick != null || (page != Screen.Welcome && page != Screen.Home)) {
        if (presenting) mirror = false else game.back()
    }
    val chrome = when {
        presenting -> Modifier
        tab != null -> Modifier.windowInsetsPadding(
            WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal + WindowInsetsSides.Top)).imePadding()
        else -> Modifier.safeDrawingPadding().imePadding()
    }
    // Keep only scroll positions across tab changes. Offscreen tabs own no live
    // renderers, dialogs or polling tasks, and a new player starts at the top.
    val tabs = key(game.origin, game.profileId, game.guest) {
        TabPositions(rememberScrollState(), rememberLazyListState(), rememberScrollState())
    }
    val scroll = when (tab) {
        MainTab.Play -> tabs.play
        MainTab.Profile -> tabs.profile
        else -> key(route) { rememberScrollState() }
    }
    val scope = rememberCoroutineScope()
    val points = remember(route) { PointAnchors() }
    val receipt = when {
        page is Screen.Play && page.answer?.correct == true -> game.answerRuns[page.route]
        page is Screen.Couch && !presenting && page.room.choice != null &&
            page.room.yourAnswerCorrect == true -> game.answerRuns[page.room.runKey]
        else -> null
    }
    Box(Modifier.fillMaxSize().background(GameBackground), Alignment.TopCenter) {
        Box(Modifier.fillMaxSize().then(chrome), Alignment.TopCenter) {
            PageFrame(game, page, tab, presenting, pick != null, toTop = {
                focus.clearFocus()
                scope.launch {
                    if (page == Screen.Friends) {
                        if (tabs.friends.layoutInfo.totalItemsCount > 0) tabs.friends.animateScrollToItem(0)
                    } else scroll.animateScrollTo(0)
                }
            }) {
                if (presenting) {
                    Presentation(game, page) { mirror = false }
                } else if (page is Screen.Result) {
                    key(page.result.setId) { Results(game, page.result) }
                } else if (page == Screen.Home) {
                    Home(game, scroll)
                } else if (social != null && (page == Screen.Friends || page is Screen.Chat)) {
                    key(social, route) { SocialScreen(game, social, page, tabs.friends) }
                } else key(route) {
                    // Timed controls stay anchored from the first frame. The Home tiles enter individually.
                    val entrance = when (page) {
                        Screen.Welcome, is Screen.Play, is Screen.Couch, is Screen.Browse,
                        is Screen.PlayerProfile, is Screen.Match -> Modifier
                        else -> Modifier.arrive()
                    }
                    Column(
                        Modifier.widthIn(max = if (roomQuestion) 940.dp else Space.pageLimit).fillMaxSize()
                            .then(entrance).then(if (page is Screen.Browse) Modifier else Modifier.verticalScroll(scroll))
                            .padding(horizontal = if (compactRoom) Space.group else pageInset(),
                                vertical = if (compactRoom) Space.tight else Space.panel),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(when (page) {
                            is Screen.Play -> Space.item
                            is Screen.Couch -> when {
                                compactRoom -> Space.tight
                                page.room.phase == "lobby" -> Space.group
                                else -> Space.item
                            }
                            else -> Space.section
                        }),
                    ) {
                        CompositionLocalProvider(LocalOwlAccessory provides game.accessory) {
                            when (page) {
                                Screen.Welcome -> Welcome(game)
                                Screen.Home -> Unit // Fixed navigation is outside the scrolling content.
                                is Screen.Account -> AccountSignIn(game, page.destination)
                                Screen.Join -> Join(game)
                                is Screen.Challenge -> Challenge(game, page.invite)
                                is Screen.Match -> Match(game, page.duel)
                                is Screen.Browse -> Browse(game, page)
                                is Screen.Ready -> Ready(game, page.ticket)
                                is Screen.Play -> Play(game, page, points, receipt)
                                is Screen.Result -> Unit // Owns a scrolling list and safe-area actions.
                                is Screen.PlayerProfile -> Profile(game, page)
                                is Screen.Couch -> if (page.hosting) Host(game, page, cast, points, receipt) { mirror = true }
                                    else GuestRoom(game, page, points, receipt)
                                Screen.Friends, is Screen.Chat -> Unit
                            }
                        }
                        Spacer(Modifier.height(Space.tight))
                    }
                }
            }
            PointFlight(points, receipt)
            if (pick != null) CategoryOpening(pick) { game.dismissPick(pick) }
            game.sofaPrompt?.let { code ->
                if (page == Screen.Home && pick == null) SofaMenu(game, code)
                else if (page != Screen.Welcome && code.isNotEmpty() && !game.busy)
                    ConfirmRoomInvitation(game, code)
            }
            game.quizLibrary?.let { library ->
                QuizLibraryView(game, library, (page as? Screen.Couch)?.room)
            }
            if (game.disconnected && pick == null) {
                // Skip the banner on quick Wi-Fi handoffs.
                var visible by remember { mutableStateOf(false) }
                LaunchedEffect(Unit) { delay(600L); visible = true }
                if (visible) Snackbar(Modifier.align(Alignment.BottomCenter).padding(Space.item)) { Text(txt(R.string.reconnecting)) }
            }
            game.error?.let { message ->
                AlertDialog(onDismissRequest = game::clearError, title = { Title(txt(R.string.oops), 24) },
                    text = { Copy(message) }, confirmButton = { TextButton(onClick = game::clearError) { Text(txt(R.string.ok)) } })
            }
            if (game.existingAccount != null) AccountCollision(game)
        }
    }
}

/** Navigation and post-answer actions never compete for the same space. */
@Composable
private fun PageFrame(
    game: Game, page: Screen, tab: MainTab?, presenting: Boolean, picking: Boolean,
    toTop: () -> Unit, content: @Composable BoxScope.() -> Unit,
) {
    Column(Modifier.fillMaxSize().then(if (picking) Modifier.clearAndSetSemantics { } else Modifier),
        horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.fillMaxWidth().weight(1f), Alignment.TopCenter, content = content)
        if (tab != null) HomeBar(game, tab, toTop)
        else if (!presenting) QuestionActions(game, page)
    }
}
