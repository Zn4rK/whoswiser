package se.klokduell

import android.content.Context
import android.os.SystemClock
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.mediarouter.app.MediaRouteButton
import com.google.android.gms.cast.framework.*
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.asExecutor
import kotlinx.serialization.json.*
import kotlin.math.floor

@Composable
fun Host(game: Game, page: Screen.Host, cast: HostCast?, present: () -> Unit) {
    val context = LocalContext.current
    val room = page.room
    val guest = "${game.origin}/play?room=${room.code}"
    var instructions by rememberSaveable { mutableStateOf(false) }
    Header("Soffquiz", game::home) {
        if (room.playing && room.phase != "lobby") Tag("Du · ${room.ownScore} p")
    }
    if (instructions) MirrorInstructions({ instructions = false }) {
        instructions = false
        present()
    }
    if (room.phase == "lobby") {
        ScreenControls(cast) { instructions = true }
        Participation(game, room)
        room.voting?.let { VoteSummary(game, room, it) }
        if (game.origin.startsWith("http://10.0.2.2")) Copy(
            "Emulatorns adress fungerar bara här. Välj en server på ert wifi via Profil för att bjuda in andra.",
            centered = true, size = 14)
        Tile(color = Grape, padding = 12) {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Title("Skanna för att spela", 19, Color.White)
                Qr(guest, 152.dp)
                Title(room.code, 24, Color.White)
            }
        }
        Copy("${room.players.size} spelare  ·  ${room.questionCount}", centered = true)
        CTA("Starta quizet", enabled = room.players.isNotEmpty() && !game.busy) { game.advance(room) }
        TextButton(onClick = { context.share(guest) }) { Text("Dela spelarlänk") }
    } else {
        if (room.phase == "finished") {
            Symbol(Emblem.Crown, 68, Sun)
            val winners = room.players.takeWhile { it.score == room.players.first().score }
            Title(when {
                winners.size != 1 -> "Delad seger!"
                winners.first().name == room.you -> "Du vann!"
                else -> "${winners.first().name} vann!"
            }, centered = true)
            CTA("Spela igen", Sun, enabled = !game.busy) { game.replay(room) }
            Copy("Samma spelare och rumskod, nya frågor.", centered = true, size = 14)
            TextButton(enabled = !game.busy, onClick = { game.sofa(fresh = true) }) { Text("Skapa nytt rum") }
        } else room.question?.let { HostQuestion(game, page, it) }
        if (room.choice != null || room.phase == "reveal") RoomInfo(room)
        if (room.phase != "reveal") ScreenControls(cast) { instructions = true }
    }
    RoomStandings(room)
    if (room.phase == "reveal") ScreenControls(cast) { instructions = true }
}

@Composable
internal fun RoomInfo(room: Room) {
    val details = room.details ?: return
    if (details.explanation == null && details.source == null && details.level == null) return
    Tile(color = Lilac, padding = 15, radius = 19) {
        details.level?.let { Tag(it, Grape, Color.White) }
        details.explanation?.let { Copy(it, Ink) }
        val links = LocalUriHandler.current
        details.source?.takeIf { it.url.startsWith("https://") }?.let { source ->
            TextButton(onClick = { links.openUri(source.url) }, contentPadding = PaddingValues(0.dp)) {
                Text("Källa · ${source.title} ↗")
            }
        }
    }
}

@Composable
internal fun RoomStandings(room: Room) {
    if (room.players.isEmpty()) return
    Tile(padding = 16) {
        Title(when (room.phase) {
            "lobby" -> "Redo att spela"
            "reveal" -> "Så svarade ni"
            else -> "Poängställning"
        }, 20)
        room.players.forEachIndexed { index, player ->
            if (index > 0) HorizontalDivider(color = Edge)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                val me = player.name == room.you
                Column(Modifier.weight(1f)) {
                    Title(if (me) "${player.name} (du)" else player.name, 17, if (me) Grape else Ink)
                    room.playerAnswer(player)?.let { text ->
                        Copy(text, when (player.choice) {
                            null -> Muted
                            room.correctChoice -> Good
                            else -> Color(0xFFB32C38)
                        }, size = 15)
                    }
                }
                if (room.phase != "lobby") Title("${player.score} p", 17, Grape)
            }
        }
    }
}

@Composable
private fun HostQuestion(game: Game, page: Screen.Host, q: Question) {
    val room = page.room
    val left = page.deadline?.let { remainingTime(it, q.timeLimitMs) } ?: 0L
    val selected = room.choice ?: page.pendingChoice
    val verdict = room.yourAnswerCorrect ?: if (room.phase == "reveal" && room.choice != null)
        room.choice == room.correctChoice else null
    val haptic = LocalHapticFeedback.current
    var felt by rememberSaveable(room.code, room.game, q.index) { mutableStateOf(false) }
    if (verdict != null && !felt) LaunchedEffect(verdict) {
        felt = true
        haptic.performHapticFeedback(if (verdict) HapticFeedbackType.Confirm else HapticFeedbackType.Reject)
    }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Tag("Fråga ${q.index + 1} / ${q.total}")
        Spacer(Modifier.weight(1f))
        Copy(room.tally ?: "${room.answered} av ${room.players.size} svar · ${(left + 999) / 1000} s", size = 14)
    }
    if (room.phase == "question") Bar(left.toFloat() / q.timeLimitMs, if (left < 5000) Coral else Grape)
    else Bar(1f, Mint)
    Title(q.question, if (q.question.length > 78) 21 else 24, centered = true)
    Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
        q.options.forEachIndexed { index, text ->
            val mark = room.mark(index)
            val fill = when (mark) {
                AnswerMark.Right -> Mint
                AnswerMark.Wrong -> Coral
                else -> if (selected == index) Sun else Color.White
            }
            val label = when (mark) {
                AnswerMark.Right -> "✓"
                AnswerMark.Wrong -> "×"
                else -> ('A' + index).toString()
            }
            Option(label, text, fill, action = if (room.canAnswer && selected == null && left > 0 && !game.busy)
                ({ game.answerRoom(room, index) }) else null)
        }
    }
    if (room.playing) {
        val status = when {
            verdict == true -> "Rätt! +1 poäng"
            verdict == false -> "Fel svar"
            room.choice != null -> "Svar låst"
            room.phase == "reveal" || left == 0L -> "Tiden är ute"
            selected != null -> if (game.busy) "Skickar …" else "Svaret är inte bekräftat"
            else -> "Tryck på ditt svar"
        }
        Tag(status, Ink, when (verdict) { true -> Mint; false -> Coral; null -> Lilac })
        if (page.pendingChoice != null && room.canAnswer && !game.busy && left > 0)
            CTA("Skicka samma svar igen") { game.answerRoom(room, page.pendingChoice) }
    }
    if (room.phase == "reveal") {
        CTA(if (room.index == room.total - 1) "Visa resultat" else "Nästa fråga",
            enabled = revealReady(room.index) && !game.busy) { game.advance(room) }
    }
}

@Composable
private fun ScreenControls(cast: HostCast?, mirror: () -> Unit) {
    if (cast != null) {
        CastControl(cast)
        TextButton(onClick = mirror) { Text("Helskärm för skärmspegling") }
    } else {
        Tile(color = Sun, action = mirror, padding = 13, radius = 20) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Symbol(Emblem.TV, 36, Ink)
                Column {
                    Title("Visa på tv", 20)
                    Copy("Helskärm för skärmspegling", Ink, size = 14)
                }
            }
        }
    }
}

@Composable
private fun MirrorInstructions(close: () -> Unit, present: () -> Unit) {
    AlertDialog(
        onDismissRequest = close,
        title = { Title("Spegla på tv:n", 25) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Copy("1. Anslut telefonen och tv:n till samma wifi.", Ink)
                Copy("2. Öppna Google Home och håll inne tv:ns ruta. Välj Casta och sedan Casta skärmen. Välj bara quizappen om det går.", Ink)
                Copy("3. Gå tillbaka hit, öppna helskärm och vrid telefonen på sidan.", Ink)
                Copy("Vid spegling ser alla din skärm. Stanna i helskärm så visas ditt resultat först vid facit. Du styr speglingen i Google Home.", size = 14)
            }
        },
        confirmButton = { Button(onClick = present) { Text("Öppna helskärm") } },
        dismissButton = { TextButton(onClick = close) { Text("Avbryt") } },
    )
}

@Composable
internal fun revealReady(index: Int): Boolean {
    var ready by remember(index) { mutableStateOf(false) }
    LaunchedEffect(index) {
        kotlinx.coroutines.delay(1500)
        ready = true
    }
    return ready
}

@Composable
internal fun remainingTime(deadline: Long, limit: Long): Long {
    fun remaining() = (deadline - SystemClock.elapsedRealtime()).coerceIn(0L, limit)
    var left by remember(deadline) { mutableLongStateOf(remaining()) }
    LaunchedEffect(deadline) {
        while (left > 0) {
            kotlinx.coroutines.delay(100)
            left = remaining()
        }
    }
    return left
}

@Composable
internal fun Qr(link: String, side: Dp = 200.dp) {
    val matrix = remember(link) { QRCodeWriter().encode(link, BarcodeFormat.QR_CODE, 1, 1) }
    Canvas(Modifier.size(side).background(Color.White, RoundedCornerShape(18.dp))
        .semantics { contentDescription = "QR-kod för att gå med i soffquizet" }) {
        val cell = floor(size.width / matrix.width)
        val offset = floor((size.width - matrix.width * cell) / 2)
        for (x in 0 until matrix.width) for (y in 0 until matrix.height) {
            if (matrix.get(x, y)) drawRect(Ink, Offset(offset + x * cell, offset + y * cell), Size(cell, cell))
        }
    }
}

class QuizCastOptions : OptionsProvider {
    override fun getCastOptions(context: Context): CastOptions = CastOptions.Builder()
        .setReceiverApplicationId(BuildConfig.CAST_ID)
        .build()
    override fun getAdditionalSessionProviders(context: Context): List<SessionProvider>? = null
}

private const val ROOM_NAMESPACE = "urn:x-cast:se.klokduell.room"

internal fun castMessage(code: String, sound: Boolean) = buildJsonObject {
    put("code", code)
    put("sound", sound)
}.toString()

private class RoomListener(val code: String, val sound: Boolean, val update: (Boolean, String?) -> Unit) : SessionManagerListener<CastSession> {
    fun send(session: CastSession) {
        val payload = castMessage(code, sound)
        runCatching {
            session.sendMessage(ROOM_NAMESPACE, payload).setResultCallback {
                if (session.isConnected) update(it.isSuccess, session.castDevice?.friendlyName ?: "tv:n")
            }
        }.onFailure { update(false, null) }
    }
    override fun onSessionStarted(session: CastSession, id: String) = send(session)
    override fun onSessionResumed(session: CastSession, suspended: Boolean) = send(session)
    override fun onSessionStartFailed(session: CastSession, error: Int) = update(false, null)
    override fun onSessionResumeFailed(session: CastSession, error: Int) = update(false, null)
    override fun onSessionStarting(session: CastSession) = Unit
    override fun onSessionResuming(session: CastSession, id: String) = Unit
    override fun onSessionEnded(session: CastSession, error: Int) = update(true, null)
    override fun onSessionEnding(session: CastSession) = Unit
    override fun onSessionSuspended(session: CastSession, reason: Int) = update(true, null)
}

class HostCast {
    var manager by mutableStateOf<SessionManager?>(null)
    var device by mutableStateOf<String?>(null)
    var failed by mutableStateOf(false)
    var sound by mutableStateOf(true)
}

@Composable
fun hostCast(code: String): HostCast {
    val context = LocalContext.current
    val cast = rememberSaveable(saver = androidx.compose.runtime.saveable.Saver<HostCast, Boolean>(
        save = { it.sound }, restore = { sound -> HostCast().also { it.sound = sound } },
    )) { HostCast() }
    LaunchedEffect(context) {
        runCatching {
            CastContext.getSharedInstance(context, Dispatchers.IO.asExecutor())
                .addOnSuccessListener { cast.manager = it.sessionManager }
                .addOnFailureListener { cast.failed = true }
        }.onFailure { cast.failed = true }
    }
    cast.manager?.let { sessions ->
        DisposableEffect(sessions, code, cast.sound) {
            var active = true
            val listener = RoomListener(code, cast.sound) { success, device ->
                if (active) {
                    cast.failed = !success
                    cast.device = device
                }
            }
            sessions.addSessionManagerListener(listener, CastSession::class.java)
            sessions.currentCastSession?.takeIf { it.isConnected }?.let(listener::send)
            onDispose {
                active = false
                sessions.removeSessionManagerListener(listener, CastSession::class.java)
            }
        }
    }
    return cast
}

@Composable
private fun CastControl(cast: HostCast) {
    var route by remember { mutableStateOf<MediaRouteButton?>(null) }
    Tile(color = Sun, padding = 10, radius = 19, action = {
        val button = route
        if (button == null || !button.isEnabled || !button.performClick()) cast.failed = true
    }) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            if (cast.manager != null) {
                AndroidView(factory = { owner ->
                    MediaRouteButton(owner).also { button ->
                        route = button
                        CastButtonFactory.setUpMediaRouteButton(owner, Dispatchers.IO.asExecutor(), button)
                            .addOnFailureListener { cast.failed = true }
                    }
                }, modifier = Modifier.size(48.dp))
            } else Symbol(Emblem.TV, 36, Ink)
            Column(Modifier.weight(1f)) {
                Title(if (cast.device == null) "Välj tv" else "Ansluten till ${cast.device}", 20)
                Copy(if (cast.device == null) "Visa quizet med Google Cast" else "Hantera anslutningen", Ink, size = 14)
            }
            if (cast.device != null) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Title("Tv-ljud", 14)
                    Switch(checked = cast.sound, onCheckedChange = { cast.sound = it },
                        modifier = Modifier.semantics { contentDescription = "Tv-ljud" })
                }
            }
        }
    }
    if (cast.failed) AlertDialog(onDismissRequest = { cast.failed = false },
        title = { Title("Kunde inte casta", 22) },
        text = { Copy("Kontrollera att mobilen och tv:n har samma wifi eller välj helskärm för skärmspegling.") },
        confirmButton = { TextButton({ cast.failed = false }) { Text("Okej") } })
}
