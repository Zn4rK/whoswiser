package se.klokduell

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay

class MainActivity : AppCompatActivity() {
    private val game by viewModels<Game>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) {
            intent.data?.takeIf { it.scheme == "klokduell" && it.host == "join" }
                ?.lastPathSegment?.let { game.receiveInvite(it) }
        }
        enableEdgeToEdge()
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Grape, onPrimary = Color.White,
                background = Cream, surface = Cream, onSurface = Ink, onBackground = Ink)) {
                Quiz(game)
            }
        }
    }
}

fun Context.share(text: String) {
    val intent = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
    startActivity(Intent.createChooser(intent, "Dela"))
}

@Composable
private fun Quiz(game: Game) {
    val page = game.screen
    val owner = LocalLifecycleOwner.current
    val focus = LocalFocusManager.current
    val route = when (page) {
        is Screen.Match -> "match-${page.duel.id}"
        is Screen.Play -> "${page.route}-${page.question.round}-${page.question.index}"
        is Screen.Host -> "host-${page.room.code}-${page.room.game}-${page.room.index}"
        else -> page::class
    }
    val poll = when (page) {
        is Screen.Match -> if (page.duel.rematchId != null) null else 3500L
        Screen.Home -> 6000L
        else -> null
    }
    // Keep the connection alive across questions, even though their UI resets.
    val room = (page as? Screen.Host)?.room?.takeUnless { it.phase == "finished" }
    LaunchedEffect(room?.code, room?.game, owner) {
        if (room != null) owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            game.watchRoom(room.code)
        }
    }
    LaunchedEffect(route, poll, owner) {
        focus.clearFocus()
        if (poll != null) owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(poll)
                game.refresh()
            }
        }
    }
    // Presentation is local UI state. The visible room owns one connection in either layout.
    var presenting by rememberSaveable(page is Screen.Host) { mutableStateOf(false) }
    // The receiver resolves codes against its own origin. Never send local test codes to it.
    val cast = if (page is Screen.Host && BuildConfig.CAST_ID.isNotEmpty() && game.origin == BuildConfig.ORIGIN)
        hostCast(page.room.code) else null
    BackHandler(enabled = page != Screen.Welcome && page != Screen.Home) {
        if (presenting) presenting = false else game.back()
    }
    val chrome = if (presenting) Modifier else Modifier.safeDrawingPadding().imePadding()
    Box(Modifier.fillMaxSize().background(Cream).then(chrome), Alignment.TopCenter) {
        if (presenting && page is Screen.Host) {
            Presentation(game, page) { presenting = false }
        } else key(route) {
            Column(
                Modifier.widthIn(max = 540.dp).fillMaxHeight().verticalScroll(rememberScrollState())
                    .padding(horizontal = 21.dp, vertical = 18.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                when (page) {
                    Screen.Welcome -> Welcome(game)
                    Screen.Home -> Home(game)
                    Screen.Join -> Join(game)
                    is Screen.Challenge -> Challenge(game, page.invite)
                    is Screen.Match -> Match(game, page.duel)
                    is Screen.Browse -> Browse(game, page.pool)
                    is Screen.Ready -> Ready(game, page.ticket)
                    is Screen.Play -> Play(game, page)
                    is Screen.Result -> Results(game, page.result)
                    is Screen.PlayerProfile -> Profile(game, page.profile)
                    is Screen.Host -> Host(game, page, cast) { presenting = true }
                }
                Spacer(Modifier.height(8.dp))
            }
        }
        if (game.busy) LinearProgressIndicator(Modifier.fillMaxWidth(), color = Grape)
        if (game.disconnected) {
            Snackbar(Modifier.align(Alignment.BottomCenter).padding(10.dp)) { Text("Försöker återansluta …") }
        }
        game.error?.let { message ->
            AlertDialog(onDismissRequest = game::clearError, title = { Title("Hoppsan!", 24) },
                text = { Copy(message) }, confirmButton = { TextButton(onClick = game::clearError) { Text("Okej") } })
        }
    }
}
