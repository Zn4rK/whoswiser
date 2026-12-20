package com.whoswiser

/** Short-lived per-match streak. One question may arrive in several answer or room snapshots. */
internal class AnswerRuns {
    data class Receipt(val round: Int, val index: Int, val count: Int, val awardedAt: Long?)
    private val last = linkedMapOf<String, Receipt>()

    operator fun get(path: String) = last[path]

    fun clear() = last.clear()

    fun record(path: String, round: Int, index: Int, correct: Boolean, now: Long?) {
        val old = last[path]
        if (old != null && (round < old.round || round == old.round && index <= old.index)) return
        val count = when {
            !correct -> 0
            old == null -> 1
            round == old.round && index == old.index + 1 -> old.count + 1
            round == old.round + 1 && index == 0 -> old.count + 1
            else -> 1
        }
        last.remove(path)
        last[path] = Receipt(round, index, count, now.takeIf { correct })
        if (last.size > 64) last.remove(last.keys.first())
    }
}

internal val Room.runKey get() = "room/$code/$game"
