package com.whoswiser

import android.content.Context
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
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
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
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.asExecutor
import kotlinx.serialization.json.*
import kotlin.math.floor

@Composable
fun Host(game: Game, page: Screen.Host, cast: HostCast?, present: () -> Unit) {
    val context = LocalContext.current
    val room = page.room
    val guest = guestLink(game.origin, room.code)
    var instructions by rememberSaveable { mutableStateOf(false) }
    val q = room.question
    val turn = q?.let { rememberRoomTurn(page, it) }
    val config = LocalConfiguration.current
    val wide = config.screenWidthDp > config.screenHeightDp
    val accessory: @Composable () -> Unit = {
        if (cast != null && cast.device != null) {
            FilledTonalButton(onClick = cast::stop, enabled = !cast.target.stopping,
                colors = ButtonDefaults.filledTonalButtonColors(containerColor = Color(0xFFFFDFDA)),
                contentPadding = PaddingValues(horizontal = Space.tight)) {
                Title(if (cast.target.stopping) "Stoppar …" else "Stoppa cast", 15, Color(0xFF942134))
            }
        } else if (room.phase == "lobby") GameArt(R.drawable.sofa, 50)
        else if (room.playing) Tag("Du · ${room.ownScore} p")
    }
    if (q != null && turn != null) {
        val singleRow = wide && config.screenWidthDp >= 620 && LocalDensity.current.fontScale <= 1.15f
        val count = "${room.answered} av ${room.players.size} svar"
        QuestionHeader(q.index + 1, q.total, game::home, "Till startsidan", leading = {
            if (singleRow) {
                CancelQuiz(game, room)
                FitText(count, Modifier.weight(1f).heightIn(max = 44.dp), 15, Muted, style = QuizType.metadata)
            }
        }) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                if (singleRow) accessory()
                RoomClock(turn, room)
            }
        }
        if (!singleRow) Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
            FitText(count, Modifier.weight(1f).heightIn(max = 46.dp), 15, Muted, style = QuizType.metadata)
            accessory()
            CancelQuiz(game, room)
        }
    } else Header("Soffquiz", game::home) { accessory() }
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
        Invitation(room, guest) {
            context.share("${context.getString(R.string.app_name)} Hoppa in i vårt soffquiz!\n$guest")
        }
        Copy("${room.players.size} spelare  ·  ${room.questionCount}", centered = true)
        CTA(room.advanceLabel(game.advancing), Sun, enabled = room.players.isNotEmpty() && !game.busy) { game.advance(room) }
    } else {
        if (room.phase == "finished") {
            Prize(105)
            val topScore = room.players.firstOrNull()?.score
            val winners = room.players.takeWhile { it.score == topScore }
            Title(when {
                winners.isEmpty() -> "Inga spelare kvar"
                winners.size != 1 -> "Delad seger!"
                winners.first().name == room.you -> "Du vann!"
                else -> "${winners.first().name} vann!"
            }, centered = true)
            CTA("Spela igen", Sun, enabled = !game.busy) { game.replay(room) }
            Copy("Samma spelare och rumskod, nya frågor.", centered = true, size = 14)
            TextButton(enabled = !game.busy, onClick = { game.sofa(fresh = true) }) { Text("Skapa nytt rum") }
        } else if (q != null && turn != null) HostQuestion(game, page, q, turn, wide)
        if (room.choice != null || room.phase == "reveal") RoomInfo(room)
        if (room.phase == "finished") ScreenControls(cast) { instructions = true }
    }
    // A second tap on Start must not hit a Cast control. Keep the introduction clear,
    // and keep the same control order when the answer comes in.
    if (turn == null || turn.started) {
        RoomStandings(room, host = game)
        if (turn != null) ScreenControls(cast) { instructions = true }
    }
}

@Composable
private fun Invitation(room: Room, guest: String, share: () -> Unit) {
    Tile(Modifier.arrive(), color = Lilac) {
        val label: @Composable () -> Unit = {
            Title("Skanna för att spela", 19, centered = true)
            Title(room.code, color = Grape, centered = true, style = QuizType.code)
            FilledTonalButton(onClick = share,
                colors = ButtonDefaults.filledTonalButtonColors(containerColor = Color.White),
                contentPadding = PaddingValues(horizontal = Space.item)) {
                Title("Dela länk", 16)
            }
        }
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            if (maxWidth < 304.dp || androidx.compose.ui.platform.LocalDensity.current.fontScale > 1.15f) {
                val side = minOf(maxWidth, 208.dp)
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(Space.item)) {
                    Qr(guest, side)
                    label()
                }
            } else {
                val side = minOf(maxWidth * .51f, 200.dp)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.group)) {
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(Space.item)) { label() }
                    Qr(guest, side)
                }
            }
        }
    }
}

@Composable
internal fun RoomInfo(room: Room) {
    val details = room.details ?: return
    if (details.explanation == null && details.source == null && details.level == null) return
    Tile(color = Lilac, padding = Space.group, radius = ShapeSize.action) {
        details.level?.let { Tag(it, Grape, Color.White) }
        details.explanation?.let { Copy(it, Ink) }
        val links = LocalUriHandler.current
        details.source?.takeIf { it.url.startsWith("https://") }?.let { source ->
            TextButton(onClick = { links.openUri(source.url) }, contentPadding = PaddingValues(0.dp)) {
                Text("Källa · ${source.title}")
            }
        }
    }
}

@Composable
internal fun RoomStandings(room: Room, host: Game? = null) {
    if (room.players.isEmpty()) return
    Tile(padding = Space.group) {
        Title(when (room.phase) {
            "lobby" -> "Redo att spela"
            "reveal" -> "Så svarade ni"
            else -> "Poängställning"
        }, 20)
        room.players.forEachIndexed { index, player ->
            if (index > 0) HorizontalDivider(color = Edge)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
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
                if (host != null && !me) key(room.code, room.game, room.index, player.name) {
                    RemoveGuest(host, room, player.name)
                }
            }
        }
    }
}

@Composable
private fun RemoveGuest(game: Game, room: Room, name: String) {
    var confirming by rememberSaveable { mutableStateOf(false) }
    TextButton(onClick = { confirming = true }, enabled = !game.busy,
        contentPadding = PaddingValues(horizontal = Space.tight),
        modifier = Modifier.semantics { contentDescription = "Ta bort $name" }) {
        Text("Ta bort", color = Color(0xFF942134))
    }
    if (confirming) AlertDialog(
        onDismissRequest = { confirming = false },
        title = { Title("Ta bort $name?", 23) },
        text = { Copy("Spelaren kopplas bort från rummet och försvinner från poängställningen.", Ink) },
        dismissButton = { TextButton(onClick = { confirming = false }) { Text("Avbryt") } },
        confirmButton = {
            Button(enabled = !game.busy, colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFA02332)),
                onClick = {
                    confirming = false
                    game.kick(room, name)
                }) { Text("Ta bort") }
        },
    )
}

@Composable
internal fun CancelQuiz(game: Game, room: Room, mirrored: Boolean = false) {
    if (!room.canCancel) return
    // Keep the dialog across answer-count updates and a reveal, never across turns.
    val turn = "${room.code}/${room.game}/${room.index}"
    var confirming by rememberSaveable { mutableStateOf<String?>(null) }
    TextButton(onClick = { confirming = turn }, enabled = !game.busy,
        contentPadding = PaddingValues(horizontal = Space.tight)) {
        if (mirrored) FitText("Avbryt quiz", Modifier.width(84.dp).height(32.dp), 15, style = QuizType.action)
        else Title("Avbryt quiz", 15, Color(0xFF942134))
    }
    if (confirming == turn) AlertDialog(
        onDismissRequest = { confirming = null },
        title = { Title("Avbryt quizet?", 24) },
        text = {
            Copy("Alla kommer tillbaka till lobbyn och poängen nollställs. Spelarna behåller sina namn, rumskoden är densamma och tv:n förblir ansluten.", Ink)
        },
        dismissButton = { TextButton(onClick = { confirming = null }) { Text("Fortsätt spela") } },
        confirmButton = {
            Button(enabled = !game.busy, colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFA02332)),
                onClick = {
                    if (confirming == turn) {
                        confirming = null
                        game.cancelQuiz(room)
                    }
                }) { Text("Avbryt quiz") }
        },
    )
}

@Composable
private fun HostQuestion(game: Game, page: Screen.Host, q: Question, turn: RoomTurn, wide: Boolean) {
    val room = page.room
    val compact = wide || LocalConfiguration.current.screenHeightDp < 720 || LocalDensity.current.fontScale > 1.15f
    val selected = room.choice ?: page.pendingChoice
    val verdict = room.yourAnswerCorrect ?: if (room.phase == "reveal" && room.choice != null)
        room.choice == room.correctChoice else null
    val haptic = LocalHapticFeedback.current
    var felt by rememberSaveable(room.code, room.game, q.index) { mutableStateOf(false) }
    if (verdict != null && !felt) LaunchedEffect(verdict) {
        felt = true
        haptic.performHapticFeedback(if (verdict) HapticFeedbackType.Confirm else HapticFeedbackType.Reject)
    }
    val paper = Modifier.fillMaxWidth().questionPaper(q.category, turn.intro, compact)
        .padding(horizontal = Space.group, vertical = if (compact) Space.tight else Space.group)
    val prompt = questionSize(q.question)
    if (wide) {
        Row(paper, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.group)) {
            MovingTopic(q, turn.intro, Modifier.weight(1f).heightIn(max = 72.dp), originTop = 80.dp)
            FitText(q.question, Modifier.weight(1.7f).heightIn(max = 84.dp).then(turn.reveal()), prompt, style = QuizType.question)
        }
    } else {
        Column(paper, horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(if (compact) Space.tight else Space.item)) {
            MovingTopic(q, turn.intro, Modifier.heightIn(max = if (compact) 72.dp else 100.dp), originTop = 152.dp)
            FitText(q.question, Modifier.fillMaxWidth().heightIn(max = if (compact) 80.dp else 116.dp).then(turn.reveal()),
                prompt, style = QuizType.question)
        }
    }
    val columns = if (wide || LocalConfiguration.current.screenHeightDp < 600) 2 else 1
    val gap = if (compact) Space.tight else Space.item
    Column(verticalArrangement = Arrangement.spacedBy(gap)) {
        repeat(4 / columns) { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(gap)) {
                repeat(columns) { col ->
                    val index = row * columns + col
                    val mark = if (page.pendingChoice == index && room.choice == null && room.phase == "question")
                        AnswerMark.Locked else room.mark(index)
                    val fill = when (mark) {
                        AnswerMark.Right -> Mint
                        AnswerMark.Wrong -> Coral
                        else -> if (selected == index) Sun else Color.White
                    }
                    Box(Modifier.weight(1f).then(turn.reveal(index))) {
                        Option(index, q.options[index], fill, mark, names = room.namesFor(index),
                            compact = compact, reserveNames = !compact, celebrate = verdict == true && selected == index,
                            action = if (room.canAnswer && selected == null && turn.canAnswer && !game.busy)
                                ({ game.answerRoom(room, index) }) else null)
                    }
                }
            }
        }
    }
    val unanswered = room.namesFor(null)
    if (unanswered.isNotEmpty()) Copy("Inget svar · " + unanswered.joinToString(" · "), centered = true, size = 15)
    val revealed = room.phase == "reveal"
    val besideVerdict = revealed && room.playing &&
        LocalConfiguration.current.screenWidthDp >= 360 * LocalDensity.current.fontScale.coerceAtLeast(1f)
    val advance: @Composable () -> Unit = {
        CTA(room.advanceLabel(game.advancing), enabled = !game.busy) { game.advance(room) }
    }
    if (room.playing) {
        val status = when {
            verdict == true -> "Rätt! +1 poäng"
            verdict == false -> "Fel svar"
            room.choice != null -> "Svar låst"
            room.phase == "reveal" || turn.seconds == 0L -> "Tiden är ute"
            selected != null -> if (game.busy) "Skickar …" else "Svaret är inte bekräftat"
            else -> "Tryck på ditt svar"
        }
        val color = when (verdict) { true -> Mint; false -> Coral; null -> Lilac }
        if (besideVerdict) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                Tag(status, Ink, color)
                Box(Modifier.weight(1f)) { advance() }
            }
        } else Box(turn.reveal()) { Tag(status, Ink, color) }
        if (page.pendingChoice != null && room.canAnswer && !game.busy && turn.canAnswer)
            CTA("Skicka samma svar igen") { game.answerRoom(room, page.pendingChoice) }
    }
    if (revealed && !besideVerdict) advance()
}

@Composable
private fun ScreenControls(cast: HostCast?, mirror: () -> Unit) {
    if (cast != null) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            CastControl(cast)
            TextButton(onClick = mirror) { Text("Helskärm för skärmspegling") }
        }
    } else {
        Tile(color = Sun, action = mirror, padding = Space.item, radius = ShapeSize.action) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.group)) {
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
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Space.item)) {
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

// Four full white modules on all sides of the code, independent of the card inset.
internal fun invitationMatrix(link: String) = QRCodeWriter().encode(
    link, BarcodeFormat.QR_CODE, 1, 1, mapOf(EncodeHintType.MARGIN to 4),
)

@Composable
internal fun Qr(link: String, side: Dp) {
    val matrix = remember(link) { invitationMatrix(link) }
    Canvas(Modifier.size(side).background(Color.White, RoundedCornerShape(ShapeSize.field.dp))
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
        .setStopReceiverApplicationWhenEndingSession(true)
        .build()
    override fun getAdditionalSessionProviders(context: Context): List<SessionProvider>? = null
}

private const val ROOM_NAMESPACE = "urn:x-cast:com.whoswiser.room"

internal fun castMessage(code: String, sound: Boolean) = buildJsonObject {
    put("code", code)
    put("sound", sound)
}.toString()

/** Ignore callbacks for a stopped receiver, including a late resume or message acknowledgement. */
internal class CastTarget<S : Any> {
    var session by mutableStateOf<S?>(null)
        private set
    private var ending by mutableStateOf<S?>(null)
    val stopping get() = session != null && session === ending

    fun attach(candidate: S, current: S?): Boolean {
        if (candidate !== current || candidate === ending) return false
        session = candidate
        return true
    }

    fun ending(candidate: S) {
        if (candidate === session) ending = candidate
    }

    fun disconnected(candidate: S) {
        if (candidate === session) session = null
    }

    fun stop(current: S?, end: () -> Unit): Boolean {
        val active = session ?: return true
        if (active !== current) {
            disconnected(active)
            return true
        }
        if (stopping) return true
        ending(active)
        return try {
            end()
            true
        } catch (_: IllegalStateException) {
            ending = null
            false
        }
    }

    fun retry() { ending = null }
}

private class RoomListener(val code: String, val sound: Boolean, val cast: HostCast) : SessionManagerListener<CastSession> {
    var active = true
    private val current get() = cast.manager?.currentCastSession
    fun send(session: CastSession) {
        if (!active || !session.isConnected || session.isDisconnecting || !cast.target.attach(session, current)) return
        val payload = castMessage(code, sound)
        runCatching {
            session.sendMessage(ROOM_NAMESPACE, payload).setResultCallback {
                if (active && session === current && session === cast.target.session &&
                    !cast.target.stopping && session.isConnected && !session.isDisconnecting) cast.failed = !it.isSuccess
            }
        }.onFailure { cast.failed = true }
    }
    override fun onSessionStarted(session: CastSession, id: String) = send(session)
    override fun onSessionResumed(session: CastSession, suspended: Boolean) = send(session)
    override fun onSessionStartFailed(session: CastSession, error: Int) {
        if (active && (current == null || current === session)) {
            cast.target.disconnected(session)
            cast.failed = true
        }
    }
    override fun onSessionResumeFailed(session: CastSession, error: Int) = onSessionStartFailed(session, error)
    override fun onSessionStarting(session: CastSession) = Unit
    override fun onSessionResuming(session: CastSession, id: String) = Unit
    override fun onSessionEnded(session: CastSession, error: Int) {
        if (active) {
            cast.target.ending(session)
            cast.target.disconnected(session)
        }
    }
    override fun onSessionEnding(session: CastSession) { if (active) cast.target.ending(session) }
    override fun onSessionSuspended(session: CastSession, reason: Int) { if (active) cast.target.disconnected(session) }
}

class HostCast {
    var manager by mutableStateOf<SessionManager?>(null)
    internal val target = CastTarget<CastSession>()
    val device get() = target.session?.let { it.castDevice?.friendlyName ?: "tv:n" }
    var failed by mutableStateOf(false)
    var stopFailed by mutableStateOf(false)
    var sound by mutableStateOf(true)

    fun stop() {
        val sessions = manager ?: return
        stopFailed = !target.stop(sessions.currentCastSession) { sessions.endCurrentSession(true) }
    }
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
        LaunchedEffect(cast.target.session, cast.target.stopping) {
            val session = cast.target.session ?: return@LaunchedEffect
            if (!cast.target.stopping) return@LaunchedEffect
            kotlinx.coroutines.delay(6_000)
            if (session !== sessions.currentCastSession || !session.isConnected) {
                cast.target.disconnected(session)
            } else {
                cast.target.retry()
                cast.stopFailed = true
            }
        }
        DisposableEffect(sessions, code, cast.sound) {
            val listener = RoomListener(code, cast.sound, cast)
            sessions.addSessionManagerListener(listener, CastSession::class.java)
            sessions.currentCastSession?.takeIf { it.isConnected }?.let(listener::send)
            onDispose {
                listener.active = false
                sessions.removeSessionManagerListener(listener, CastSession::class.java)
            }
        }
    }
    return cast
}

@Composable
private fun CastControl(cast: HostCast) {
    var route by remember { mutableStateOf<MediaRouteButton?>(null) }
    Tile(color = Lagoon, padding = Space.item, radius = ShapeSize.action, action = {
        val button = route
        if (button == null || !button.isEnabled || !button.performClick()) cast.failed = true
    }) {
        Row(horizontalArrangement = Arrangement.spacedBy(Space.item), verticalAlignment = Alignment.CenterVertically) {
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
                    Title("Tv-ljud", 14, style = QuizType.label)
                    Switch(checked = cast.sound, enabled = !cast.target.stopping, onCheckedChange = { cast.sound = it },
                        modifier = Modifier.semantics { contentDescription = "Tv-ljud" })
                }
            }
        }
    }
    if (cast.failed) AlertDialog(onDismissRequest = { cast.failed = false },
        title = { Title("Kunde inte casta", 22) },
        text = { Copy("Kontrollera att mobilen och tv:n har samma wifi eller välj helskärm för skärmspegling.") },
        confirmButton = { TextButton({ cast.failed = false }) { Text("Okej") } })
    if (cast.stopFailed) AlertDialog(onDismissRequest = { cast.stopFailed = false },
        title = { Title("Kunde inte stoppa cast", 22) },
        text = { Copy("Försök igen eller avsluta anslutningen i Google Home. Quizet fortsätter här.") },
        confirmButton = { TextButton({ cast.stopFailed = false }) { Text("Okej") } })
}
