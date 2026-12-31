package com.whoswiser

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonPrimitive

// Wire types mirror packages/shared/src/contract.ts. Untimed fields in this UI are ignored.
@Serializable data class User(val id: String, val name: String, val provider: String? = null)
@Serializable data class Session(val token: String, val user: User)
@Serializable data class Invite(val code: String, val duelId: String, val hostName: String, val joinable: Boolean, val yours: Boolean)
@Serializable data class Duel(
    val id: String, val code: String, val status: String, val players: List<User>, val you: Int,
    @SerialName("action") private val serverAction: String, val round: Int, val totalRounds: Int, val rounds: List<Round>,
    val scores: List<Int>, val winner: JsonPrimitive?, val forfeited: Boolean,
    val categoryChoices: List<String>, val deadline: Long?, val rematchId: String?,
    val question: Question? = null,
) {
    val other get() = players.getOrNull(1 - you)?.name
    // Older servers advertised a turn while an invitation was still open.
    val waitingForOpponent get() = status == "open" || (status != "finished" && other == null)
    val action get() = if (waitingForOpponent) "wait" else serverAction
    val score get() = "${scores[you]} – ${scores[1 - you]}"
    val verdict get() = when (winner?.content) {
        "draw" -> txt(R.string.draw)
        you.toString() -> txt(R.string.victory)
        "0", "1" -> txt(R.string.won, other)
        else -> txt(R.string.duel_over)
    }
}

@Serializable data class Round(val category: String, val questions: List<Mark>)
@Serializable data class Mark(val you: String?, val them: String?)
@Serializable data class Question(
    val round: Int, val index: Int, val total: Int, val category: String, val topic: String,
    val question: String, val options: List<String>, val startsAt: Long, val timeLimitMs: Long,
    val serverNow: Long,
) {
    // Includes negative offsets for resumed questions, independently of device clock skew.
    fun startTime(received: Long) = received + (startsAt - serverNow)
}

@Serializable data class Source(val title: String, val url: String)
@Serializable data class Stats(val difficulty: String, val correctShare: Double?)
@Serializable data class Opponent(val choice: Int?, val correct: Boolean)
@Serializable data class Answer(
    val questionId: String, val correct: Boolean, val timedOut: Boolean, val correctChoice: Int,
    val elapsedMs: Long, val explanation: String?, val source: Source?, val opponent: Opponent?,
    val done: Boolean, val stats: Stats? = null,
)
@Serializable data class Report(val accepted: Boolean)
@Serializable data class Shelf(val category: String? = null, val setsPlayed: Int, val setsTotal: Int)
@Serializable data class Pool(
    val mixed: Shelf, val categories: List<Shelf>, val resumeMixed: Ticket? = null,
) {
    val mixedStatus get() = resumeMixed?.takeIf { it.answered > 0 }?.let {
        txt(R.string.resume_mixed, it.answered, it.questionCount)
    } ?: txt(R.string.rounds_done, mixed.setsPlayed, mixed.setsTotal)
}

// Keep local rows in place as counts arrive. Additional server categories follow the bundled rows.
internal class PoolChoices(private val overview: Pool?) {
    val shelves = overview?.categories.orEmpty().associateBy { it.category }
    val topics = (bundledTopics + shelves.keys.filterNotNull()).distinct()
    fun available(category: String?): Boolean {
        if (overview == null) return true
        val shelf = if (category == null) overview.mixed else shelves[category] ?: return false
        return shelf.setsPlayed < shelf.setsTotal
    }
}

@Serializable data class Plan(val ticket: Ticket?, val question: Question? = null)
@Serializable data class Ticket(val setId: String, val answered: Int, val number: Int, val questionCount: Int, val category: String?)
@Serializable data class ResultRow(
    val question: String, val correctAnswer: String, val you: String, val correctShare: Double,
    val category: String? = null, val topic: String? = null, val yourAnswer: String? = null,
    val timedOut: Boolean = false, val elapsedMs: Long? = null, val explanation: String? = null,
    val source: Source? = null,
) {
    val mistake get() = when {
        you == "right" -> null
        timedOut -> txt(R.string.timeout)
        else -> yourAnswer?.takeIf { it.isNotBlank() } ?: txt(R.string.wrong)
    }
    val time get() = elapsedMs?.takeIf { !timedOut && it >= 0 }?.let(::seconds)
    val note get() = explanation?.trim()?.takeIf(String::isNotEmpty)
    val link get() = source?.takeIf { it.url.startsWith("https://") }
    fun hasDetails(players: Int) = note != null || link != null || players > 1
}
@Serializable data class PoolResult(
    val category: String?, val score: Int, val players: Int, val rank: Int, val timeMs: Long,
    val percentile: Double?, val questions: List<ResultRow>, val distribution: List<Int>, val setId: String = "",
    val number: Int = 1,
) {
    val daily get() = setId.startsWith("daily-")
    val missed get() = questions.indices.filter { questions[it].you != "right" }
}
@Serializable data class Category(
    val category: String, val answered: Int, val correct: Int, val level: Int,
    val skill: Float, val avgMs: Double, val percentile: Double?,
)
@Serializable data class Tally(val answered: Int, val correct: Int)
@Serializable data class Scopes(val local: Tally, val global: Tally)
@Serializable data class Profile(
    val name: String, val answered: Int, val correct: Int, val categories: List<Category>,
    val scopes: Scopes, val strongest: String?, val weakest: String?,
)
@Serializable data class Player(val name: String, val score: Int, val choice: Int? = null)
@Serializable data class RoomAward(val kind: String, val names: List<String>, val value: Int) {
    val title get() = if (kind == "fastest") txt(R.string.fastest) else txt(R.string.upset)
    val winners get() = if (names.size > 2) txt(R.string.shared_award, names.size) else names.joinToString(" & ")
    val detail get() = when {
        kind == "fastest" -> String.format(gameLocale, "%.2f s", value / 1000.0)
        value == 1 -> txt(R.string.alone_once)
        else -> txt(R.string.alone_often, value)
    }
}
internal data class AnswerVoter(val name: String, val mine: Boolean = false) {
    val label get() = if (mine) txt(R.string.player_you, name) else name
}
internal const val MIXED = "Blandat"

@Serializable data class RoomVote(val categories: List<String>, val count: Int?)
@Serializable data class Leader(val category: String, val votes: Int)
@Serializable data class Voting(
    val categories: List<String>, val counts: List<Int>, val maxCount: Int,
    val leaders: List<Leader>, val voters: Int, val mine: RoomVote? = null,
) {
    val summary get() = leaders.take(3).joinToString(" · ") { "${topicName(it.category)} (${it.votes})" }.ifEmpty { topicName(MIXED) }
    fun validCount(input: String) = input.isEmpty() || input.toIntOrNull()?.let { it in 1..maxCount } == true
}

internal fun List<String>.toggleCategory(name: String): List<String> = when {
    name in this -> this - name
    name == MIXED -> listOf(MIXED)
    size >= 3 -> this
    else -> (this - MIXED) + name
}

@Serializable data class RoomDetails(
    val explanation: String? = null, val source: Source? = null, val difficulty: String? = null,
) {
    val level get() = difficultyLabel(difficulty)
}

internal fun difficultyLabel(difficulty: String?) = when (difficulty) {
    "easy" -> txt(R.string.easy)
    "medium" -> txt(R.string.medium)
    "hard" -> txt(R.string.hard)
    else -> null
}

internal fun questionCountLabel(total: Int) = if (total == 1) txt(R.string.one_question) else txt(R.string.questions, total)

@Serializable data class Room(
    val code: String, val phase: String, val index: Int, val total: Int, val players: List<Player>,
    val answered: Int, val question: Question?, val correctChoice: Int?, val serverNow: Long,
    val you: String? = null, val choice: Int? = null, val yourAnswerCorrect: Boolean? = null,
    val details: RoomDetails? = null, val game: Int = 1, val voting: Voting? = null,
    val awards: List<RoomAward> = emptyList(),
    val yourElapsedMs: Long? = null,
    val quiz: RoomQuiz? = null,
    val maps: Boolean = false, val mapAvailable: Boolean? = null, val map: RoomMap? = null,
    val mapUnsupported: List<String> = emptyList(),
) {
    val questionCount get() = questionCountLabel(total)
    val winnerTitle: String get() {
        val first = players.firstOrNull() ?: return txt(R.string.quiz_over)
        return if (players.getOrNull(1)?.score == first.score) txt(R.string.tied) else txt(R.string.wins, first.name)
    }
    fun rank(player: Player) = players.indexOfFirst { it.score == player.score } + 1
    fun sameTurn(other: Room) = code == other.code && game == other.game && index == other.index
    fun acceptsUpdate(other: Room): Boolean {
        if (code != other.code || game != other.game) return code == other.code && other.game > game
        if (index != other.index) return other.index > index
        if (serverNow > other.serverNow || (phase == "reveal" && other.phase == "question")) return false
        // The lobby is the only place new players may join. Removing an answered
        // player during a question legitimately lowers both counters.
        val removed = players.size - other.players.size
        if (phase != "lobby" && removed < 0) return false
        return phase != "question" || (other.answered + removed >= answered && (choice == null || choice == other.choice))
    }
    val playing get() = you != null
    val canCancel get() = phase == "question" || phase == "reveal"
    fun canRemove(name: String) = name != you && players.any { it.name == name }
    val canAnswer get() = playing && phase == "question" && choice == null && map?.pin == null
    val ownScore get() = players.firstOrNull { it.name == you }?.score ?: 0
    val correctCount get() = when {
        phase != "reveal" -> 0
        map != null -> map.guesses.count { it.correct }
        correctChoice != null -> players.count { it.choice == correctChoice }
        else -> 0
    }

    val tally: String? get() {
        if (phase != "reveal" || (correctChoice == null && map == null)) return null
        return txt(R.string.tally, correctCount, players.size)
    }

    /** A locked personal answer alone is never permission to show the other players' picks. */
    internal fun votersFor(option: Int?, shared: Boolean = false): List<AnswerVoter> {
        if (phase != "reveal" || correctChoice == null) return emptyList()
        return players.mapNotNull { player ->
            if (player.choice != option) null
            else AnswerVoter(player.name, mine = !shared && player.name == you)
        }
    }

    fun namesFor(option: Int?, shared: Boolean = false) = votersFor(option, shared).map { it.label }

    fun playerAnswer(player: Player): String? {
        if (phase == "reveal" && map != null) {
            val guess = map.guesses.find { it.name == player.name } ?: return txt(R.string.no_answer)
            return guess.label
        }
        if (phase != "reveal" || correctChoice == null) return null
        val choice = player.choice ?: return txt(R.string.no_answer)
        val option = question?.options?.getOrNull(choice) ?: return null
        val mark = if (choice == correctChoice) txt(R.string.correct) else txt(R.string.incorrect)
        return "$mark · ${'A' + choice} · $option"
    }

    // The full-screen layout may be mirrored. Before reveal it is a public display.
    fun mark(index: Int, shared: Boolean = false): AnswerMark {
        if (phase == "reveal" && index == correctChoice) return AnswerMark.Right
        if (index != choice || (shared && phase != "reveal")) return AnswerMark.None
        return when {
            phase == "reveal" -> AnswerMark.Wrong
            yourAnswerCorrect == true -> AnswerMark.Right
            yourAnswerCorrect == false -> AnswerMark.Wrong
            else -> AnswerMark.Locked
        }
    }

    fun deadline(received: Long): Long? = question?.takeIf { phase == "question" }?.let {
        received + (it.startsAt + it.timeLimitMs - serverNow)
    }
}

enum class AnswerMark { None, Locked, Right, Wrong }
