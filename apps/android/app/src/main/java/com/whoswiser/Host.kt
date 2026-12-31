package com.whoswiser

import android.content.Context
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.text.style.TextAlign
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
internal fun Host(game: Game, page: Screen.Couch, cast: HostCast?, points: PointAnchors,
                  receipt: AnswerRuns.Receipt?, present: () -> Unit) {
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
                border = faceBorder(Coral),
                colors = ButtonDefaults.filledTonalButtonColors(containerColor = Color(0xFFFFDFDA)),
                contentPadding = PaddingValues(horizontal = Space.tight)) {
                Title(if (cast.target.stopping) txt(R.string.stopping) else txt(R.string.stop_cast), 15, Color(0xFF942134))
            }
        } else if (room.phase == "lobby") GameArt(R.drawable.sofa, 52)
        else if (room.playing && q == null) Tag(txt(R.string.your_score, room.ownScore))
    }
    if (q != null && turn != null) {
        val singleRow = wide && config.screenWidthDp >= 620 && LocalDensity.current.fontScale <= 1.15f
        val responses = txt(R.string.answer_count, room.answered, room.players.size)
        val count = if (room.playing) txt(R.string.responses_score, responses, room.ownScore) else responses
        QuestionHeader(q.index + 1, q.total, game::home, txt(R.string.go_home), leading = {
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
        if (!singleRow) {
            val separateCount = cast?.device != null && compactWidth()
            if (separateCount) Copy(count, size = 14, modifier = Modifier.fillMaxWidth())
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                if (!separateCount) FitText(count, Modifier.weight(1f).heightIn(max = 46.dp), 15, Muted, TextAlign.Start, QuizType.metadata)
                accessory()
                if (separateCount) Spacer(Modifier.weight(1f))
                CancelQuiz(game, room)
            }
        }
    } else Header(txt(R.string.couch_quiz), game::home) { accessory() }
    if (instructions) MirrorInstructions({ instructions = false }) {
        instructions = false
        present()
    }
    if (room.phase == "lobby") {
        ScreenControls(cast) { instructions = true }
        if (game.reviewing) Copy(txt(R.string.demo_cast), centered = true, size = 14)
        Participation(game, room)
        RoomQuizTile(room, game)
        if (room.quiz == null && room.mapAvailable != null) MapToggle(game, room)
        if (BuildConfig.DEBUG && game.origin.startsWith("http://10.0.2.2")) Copy(
            txt(R.string.local_server), size = 14)
        Invitation(room, guest) {
            context.share(txt(R.string.share_room, context.getString(R.string.app_name), guest))
        }
        if (room.quiz == null) room.voting?.let { VoteSummary(game, room, it) } ?: Copy(room.questionCount)
        if (room.players.isEmpty()) Copy(txt(R.string.first_player), size = 15)
        CTA(room.advanceLabel(game.advancing), enabled = room.players.isNotEmpty() && !game.busy) { game.advance(room) }
    } else {
        if (room.phase == "finished") {
            RoomWinner(room)
            ScorePodium(room)
            RoomAwards(room)
            CTA(txt(R.string.play_again), enabled = !game.busy) { game.replay(room) }
            Copy(if (room.players.isEmpty()) txt(R.string.same_code) else txt(R.string.new_questions),
                centered = true, size = 14)
            TextButton(enabled = !game.busy, onClick = { game.sofa(fresh = true) }) { Text(txt(R.string.new_room)) }
        } else if (q != null && turn != null) RoomQuestion(game, page, q, turn, wide, points, receipt)
        RoomInfo(room, shared = false)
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
    Column(Modifier.fillMaxWidth().arrive().featurePanel(Pink, artCenter = .72f).padding(Space.group)) {
        val label: @Composable (Boolean) -> Unit = { centered ->
            Title(txt(R.string.gather), 20, centered = centered)
            Copy(txt(R.string.scan_vote), Ink, centered = centered, size = 14)
            Title(txt(R.string.room_code, room.code), 18, centered = centered)
            Button(onClick = share, colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Ink),
                contentPadding = PaddingValues(horizontal = Space.item)) {
                Icon(Icons.Rounded.Share, null, Modifier.size(18.dp))
                Spacer(Modifier.width(Space.tight))
                Title(txt(R.string.share_link), 15, style = QuizType.action)
            }
        }
        BoxWithConstraints(Modifier.fillMaxWidth()) {
            if (maxWidth < 300.dp || LocalDensity.current.fontScale > 1.15f) {
                val side = minOf(maxWidth, 180.dp)
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(Space.item)) {
                    label(true)
                    Qr(guest, side)
                }
            } else {
                val side = 156.dp
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.group)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.tight)) { label(false) }
                    Qr(guest, side)
                }
            }
        }
    }
}

@Composable
internal fun RoomInfo(room: Room, shared: Boolean = true) {
    val feedback = room.feedback(shared) ?: return
    val details = room.details
    AnswerFacts(details?.source, details?.level, if (shared) room.tally else null,
        publicExplanation = feedback.note.takeIf { shared })
}

@Composable
internal fun RoomStandings(room: Room, host: Game? = null, personal: Boolean = host != null) {
    if (room.players.isEmpty()) return
    val finished = room.phase == "finished"
    val stacked = room.phase != "lobby" && compactWidth()
    Tile(padding = Space.group) {
        Title(when (room.phase) {
            "lobby" -> txt(R.string.ready_count, room.players.size)
            "reveal" -> txt(R.string.all_answers)
            else -> txt(R.string.standings)
        }, 20)
        val guesses = room.revealedMap?.guesses
        val players = if (guesses == null) room.players else room.players.sortedBy { player ->
            guesses.indexOfFirst { it.name == player.name }.takeIf { it >= 0 } ?: Int.MAX_VALUE
        }
        players.forEachIndexed { index, player ->
            if (!finished && index > 0) HorizontalDivider(color = Edge)
            val me = personal && player.name == room.you
            // The server sorts by descending score. Use each score's first place for ties.
            val place = if (finished) room.rank(player) else null
            val row = if (!finished) Modifier else {
                val fill = when {
                    place == 1 -> Butter
                    me -> Mist
                    else -> CanvasColor
                }
                Modifier.background(fill, RoundedCornerShape(ShapeSize.field.dp))
                    .padding(horizontal = Space.tight, vertical = Space.micro).heightIn(min = 48.dp)
            }
            Row(row.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(if (finished) Space.tight else Space.item)) {
                if (room.phase == "lobby") Avatar(player.name, lobbyColor(player.name), 36)
                if (guesses != null && index < guesses.size) Tag((index + 1).toString())
                if (place != null) Box(
                    Modifier.defaultMinSize(34.dp, 34.dp).background(if (place == 1) Sun else Color.White, CircleShape)
                        .padding(Space.micro).clearAndSetSemantics { contentDescription = txt(R.string.place, place) },
                    contentAlignment = Alignment.Center,
                ) {
                    Title(place.toString(), 16, style = QuizType.number)
                }
                Column(Modifier.weight(1f)) {
                    Title(if (me) txt(R.string.player_you, player.name) else player.name, 17, if (me) Accent else Ink)
                    if (stacked) Copy(txt(R.string.points, player.score), Ink, size = 15)
                    room.playerAnswer(player)?.let { text ->
                        Copy(text, when {
                            player.choice == null -> Muted
                            room.map != null -> if (room.map.guesses.any { it.name == player.name && it.correct }) Good else ErrorText
                            player.choice == room.correctChoice -> Good
                            else -> ErrorText
                        }, size = 15)
                    }
                }
                if (room.phase != "lobby" && !stacked) Title(txt(R.string.points, player.score), 17, if (finished) Ink else Accent)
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
        modifier = Modifier.semantics { contentDescription = txt(R.string.remove_player, name) }) {
        Text(txt(R.string.remove), color = Color(0xFF942134))
    }
    if (confirming) AlertDialog(
        onDismissRequest = { confirming = false },
        title = { Title(txt(R.string.confirm_remove, name), 23) },
        text = { Copy(txt(R.string.remove_warning), Ink) },
        dismissButton = { TextButton(onClick = { confirming = false }) { Text(txt(R.string.cancel)) } },
        confirmButton = {
            Button(enabled = !game.busy, colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFA02332)),
                onClick = {
                    confirming = false
                    game.kick(room, name)
                }) { Text(txt(R.string.remove)) }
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
        if (mirrored) FitText(txt(R.string.cancel_quiz), Modifier.width(84.dp).height(32.dp), 15, style = QuizType.action)
        else Title(txt(R.string.cancel_quiz), 15, Color(0xFF942134))
    }
    if (confirming == turn) AlertDialog(
        onDismissRequest = { confirming = null },
        title = { Title(txt(R.string.confirm_cancel_quiz), 24) },
        text = {
            Copy(txt(R.string.cancel_quiz_hint), Ink)
        },
        dismissButton = { TextButton(onClick = { confirming = null }) { Text(txt(R.string.keep_playing)) } },
        confirmButton = {
            Button(enabled = !game.busy, colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFA02332)),
                onClick = {
                    if (confirming == turn) {
                        confirming = null
                        game.cancelQuiz(room)
                    }
                }) { Text(txt(R.string.cancel_quiz)) }
        },
    )
}

@Composable
internal fun RoomQuestion(game: Game, page: Screen.Couch, q: Question, turn: RoomTurn, wide: Boolean,
                         points: PointAnchors, receipt: AnswerRuns.Receipt?) {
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
    val paper = Modifier.fillMaxWidth().questionPanel(turn.intro, compact)
        .padding(horizontal = Space.group, vertical = if (compact) Space.tight else Space.group)
    val prompt = questionSize(q.question)
    val gap = if (compact) Space.tight else Space.item
    Column(paper, verticalArrangement = Arrangement.spacedBy(gap)) {
        MovingTopic(q, turn.intro, Modifier.heightIn(max = if (wide) 48.dp else if (compact) 72.dp else 100.dp),
            originTop = if (wide) 80.dp else 152.dp)
        FitText(q.question, Modifier.fillMaxWidth().heightIn(max = if (wide) 68.dp else if (compact) 80.dp else 116.dp)
            .then(turn.reveal()), prompt, align = androidx.compose.ui.text.style.TextAlign.Start, style = QuizType.question)
        if (room.revealedMap != null) {
            MapSummary(room)
            room.revealedMap?.guesses?.find { it.name == room.you }?.let {
                Title(txt(R.string.player_you, it.name) + " · " + it.label, 17, if (it.correct) Good else ErrorText)
            }
        }
        QuestionFeedback(room.feedback(shared = false), gap)
    }
    if (room.map != null) {
        PhoneMap(game, page, turn)
        return
    }
    val columns = if (wide || LocalConfiguration.current.screenHeightDp < 600) 2 else 1
    Column(verticalArrangement = Arrangement.spacedBy(gap)) {
        repeat(4 / columns) { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(gap)) {
                repeat(columns) { col ->
                    val index = row * columns + col
                    val mark = if (page.pendingChoice == index && room.choice == null && room.phase == "question")
                        AnswerMark.Locked else room.mark(index)
                    Box(Modifier.weight(1f).then(turn.reveal(index))) {
                        Option(index, q.options[index], mark, voters = room.votersFor(index),
                            compact = compact, reserveNames = !compact, celebrate = verdict == true && selected == index,
                            points = points.takeIf { verdict == true && selected == index },
                            action = if (room.canAnswer && selected == null && turn.canAnswer && !game.busy)
                                ({ game.answerRoom(room, index) }) else null)
                    }
                }
            }
        }
    }
    val revealed = room.phase == "reveal"
    if (room.playing) {
        // Keep the same reaction mounted when the public reveal follows a private answer.
        Row(Modifier.heightIn(min = 44.dp).then(turn.reveal()), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            if (verdict != null) Box(Modifier.onGloballyPositioned(points::verdict)) {
                PersonalVerdict(verdict, showPoint = true, streak = receipt?.count ?: 0)
            }
            else {
                val status = when {
                    room.choice != null -> txt(R.string.answer_locked)
                    revealed || turn.seconds == 0L -> txt(R.string.times_up)
                    selected != null -> if (game.busy) txt(R.string.answer_selected) else txt(R.string.unconfirmed)
                    else -> txt(R.string.tap_answer)
                }
                Copy(status, Muted, centered = true, size = 16,
                    modifier = Modifier.fillMaxWidth().padding(vertical = Space.tight))
            }
        }
        if (page.pendingChoice != null && room.canAnswer && !game.busy && turn.canAnswer)
            CTA(txt(R.string.resend_answer)) { game.answerRoom(room, page.pendingChoice) }
    }
    UnansweredVoters(room)
}

@Composable
private fun ScreenControls(cast: HostCast?, mirror: () -> Unit) {
    if (cast != null) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            CastControl(cast)
            TextButton(onClick = mirror) { Text(txt(R.string.fullscreen_mirror)) }
        }
    } else {
        Tile(color = Color.White, action = mirror, padding = Space.item, horizontalPadding = Space.group, radius = ShapeSize.action) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.group)) {
                Symbol(Emblem.TV, 36, Ink)
                Column {
                    Title(txt(R.string.show_tv), 20)
                    Copy(txt(R.string.fullscreen_mirror), size = 14)
                }
            }
        }
    }
}

@Composable
private fun MirrorInstructions(close: () -> Unit, present: () -> Unit) {
    AlertDialog(
        onDismissRequest = close,
        title = { Title(txt(R.string.mirror_tv), 25) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Space.item)) {
                Copy(txt(R.string.mirror_wifi), Ink)
                Copy(txt(R.string.mirror_cast), Ink)
                Copy(txt(R.string.mirror_rotate), Ink)
                Copy(txt(R.string.mirror_explain), size = 14)
            }
        },
        confirmButton = { Button(onClick = present) { Text(txt(R.string.open_fullscreen)) } },
        dismissButton = { TextButton(onClick = close) { Text(txt(R.string.cancel)) } },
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
        .semantics { contentDescription = txt(R.string.room_qr) }) {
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
    val device get() = target.session?.let { it.castDevice?.friendlyName ?: txt(R.string.tv) }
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
    Tile(color = Color.White, padding = Space.item, radius = ShapeSize.action, action = {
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
                Title(if (cast.device == null) txt(R.string.select_tv) else txt(R.string.connected, cast.device), 20)
                Copy(if (cast.device == null) txt(R.string.cast_quiz) else txt(R.string.manage_connection), size = 14)
            }
            if (cast.device != null) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Title(txt(R.string.tv_sound), 14, style = QuizType.label)
                    Switch(checked = cast.sound, enabled = !cast.target.stopping, onCheckedChange = { cast.sound = it },
                        modifier = Modifier.semantics { contentDescription = txt(R.string.tv_sound) })
                }
            }
        }
    }
    if (cast.failed) AlertDialog(onDismissRequest = { cast.failed = false },
        title = { Title(txt(R.string.cast_failed), 22) },
        text = { Copy(txt(R.string.check_wifi)) },
        confirmButton = { TextButton({ cast.failed = false }) { Text(txt(R.string.ok)) } })
    if (cast.stopFailed) AlertDialog(onDismissRequest = { cast.stopFailed = false },
        title = { Title(txt(R.string.stop_failed), 22) },
        text = { Copy(txt(R.string.stop_retry)) },
        confirmButton = { TextButton({ cast.stopFailed = false }) { Text(txt(R.string.ok)) } })
}
