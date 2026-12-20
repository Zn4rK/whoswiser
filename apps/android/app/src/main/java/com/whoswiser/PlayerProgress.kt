package com.whoswiser

import kotlinx.serialization.Serializable
import java.time.Duration
import java.time.ZoneId
import java.time.ZonedDateTime

@Serializable
internal data class PlayerProgress(
    val answered: Int,
    val correct: Int,
    val daily: Daily,
    val best: Best?,
    val resume: Ticket?,
    val rivals: List<Rival>,
) {
    @Serializable
    data class Daily(val date: String, val ticket: Ticket, val completed: Boolean) {
        val detail get() = when {
            completed -> "Klar · Visa resultat"
            ticket.answered > 0 -> "Fortsätt · ${ticket.answered} av ${ticket.questionCount} svar"
            else -> "${ticket.questionCount} frågor · Nytt quiz varje dag"
        }
    }

    @Serializable
    data class Best(
        val setId: String, val category: String?, val score: Int, val questionCount: Int, val timeMs: Long,
    )
    @Serializable
    data class Rival(val id: String, val wins: Int, val draws: Int, val losses: Int) {
        val detail get() = "Vinster $wins  ·  Oavgjorda $draws  ·  Förluster $losses"
    }

    companion object {
        // Refresh once on rollover, not on the six-second duel polling clock.
        fun untilTomorrow(now: ZonedDateTime = ZonedDateTime.now(ZoneId.of("Europe/Stockholm"))): Long {
            val next = now.toLocalDate().plusDays(1).atStartOfDay(now.zone)
            return Duration.between(now, next).toMillis() + 1000
        }
    }
}

/** Cosmetic milestones share a scale across both native apps, independent of subject skill. */
internal object Collectibles {
    val avatars = linkedMapOf("Djur" to 0, "Rymden" to 0, "Barn och unga" to 0,
        "Spel" to 3, "Mat och dryck" to 10, "Mytologi och legender" to 15)
    val accessories = linkedMapOf("none" to 0, "bloom" to 5, "crown" to 20)
    fun level(correct: Int) = 1 + correct / 10
    fun available(choices: Map<String, Int>, choice: String?, correct: Int) =
        choice != null && choices[choice]?.let { correct >= it } == true
}
