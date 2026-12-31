package com.whoswiser

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

@Composable
internal fun GuestRoom(game: Game, page: Screen.Couch, points: PointAnchors, receipt: AnswerRuns.Receipt?) {
    val room = page.room
    val q = room.question
    if (q == null) {
        Header(txt(R.string.couch_quiz), game::home) {
            if (room.phase == "finished") Tag(txt(R.string.your_score, room.ownScore))
        }
        if (room.phase == "lobby") {
            FeatureRow(Pink, { GameArt(R.drawable.sofa, it) }) {
                Title(txt(R.string.room_code, room.code), 24)
                Copy(txt(R.string.player_you, room.you), Ink)
            }
            if (room.quiz != null) RoomQuizTile(room)
            else room.voting?.let { GuestBallot(game, room, it) }
            if (room.maps && room.quiz == null) Copy(txt(R.string.map_enabled), Ink, size = 15)
            GuestStatus(R.string.wait_host_start)
            LeaveRoom(game, room)
        } else {
            RoomWinner(room)
            ScorePodium(room)
            RoomAwards(room)
            GuestStatus(R.string.wait_host_replay)
            LeaveRoom(game, room)
            RoomStandings(room, personal = true)
        }
        return
    }

    val turn = rememberRoomTurn(page, q)
    val config = LocalConfiguration.current
    QuestionHeader(q.index + 1, q.total, game::home, txt(R.string.go_home)) { RoomClock(turn, room) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween) {
        Tag(txt(R.string.your_score, room.ownScore))
        LeaveRoom(game, room)
    }
    RoomQuestion(game, page, q, turn, config.screenWidthDp > config.screenHeightDp, points, receipt)
    if (room.phase == "reveal") GuestStatus(R.string.wait_host_next)
    else if (room.choice != null) GuestStatus(R.string.wait_players)
    RoomInfo(room, shared = false)
    if (turn.started) RoomStandings(room, personal = true)
}

@Composable
private fun GuestStatus(label: Int) {
    Copy(txt(label), centered = true, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
}

// Guests receive their own ballot and phase transitions. Live totals belong to the host.
@Composable
private fun GuestBallot(game: Game, room: Room, voting: Voting) {
    var editing by rememberSaveable { mutableStateOf(false) }
    val mine = voting.mine
    val summary = buildList {
        mine?.count?.let { add(if (it == 1) txt(R.string.one_question) else txt(R.string.questions, it)) }
        mine?.categories?.forEach { add(topicName(it)) }
    }
    Tile(action = { editing = true }, enabled = !game.busy, radius = ShapeSize.action, padding = Space.group) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            TopicIcon(mine?.categories?.firstOrNull() ?: MIXED, 40)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title(txt(if (mine == null) R.string.vote else R.string.edit_vote), 20)
                Copy(if (mine == null) txt(R.string.vote_intro) else summary.joinToString(" · "), size = 15)
            }
            RowIndicator()
        }
    }
    if (editing) Ballot(game, room, voting) { editing = false }
}

@Composable
private fun LeaveRoom(game: Game, room: Room) {
    var confirming by rememberSaveable(room.code, room.game) { mutableStateOf(false) }
    TextButton(onClick = { confirming = true }, enabled = !game.busy, modifier = Modifier.heightIn(min = 48.dp)) {
        Title(txt(R.string.leave_room), 16, ErrorText, style = QuizType.action)
    }
    if (confirming) AlertDialog(
        onDismissRequest = { confirming = false },
        title = { Title(txt(R.string.confirm_leave_room), 24) },
        text = { Copy(txt(R.string.leave_room_hint), Ink) },
        dismissButton = { TextButton(onClick = { confirming = false }) { Text(txt(R.string.cancel)) } },
        confirmButton = {
            Button(enabled = !game.busy, colors = ButtonDefaults.buttonColors(containerColor = ErrorText),
                onClick = {
                    confirming = false
                    game.leaveRoom(room)
                }) { Text(txt(R.string.leave_room)) }
        },
    )
}
