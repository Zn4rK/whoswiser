package com.whoswiser

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.*

@Serializable data class MapPin(val x: Double, val y: Double) {
    val valid get() = x in 0.0..1.0 && y in 0.0..1.0
}

@Serializable data class MapTarget(val x: Double, val y: Double, val name: String)
@Serializable data class MapGuess(val x: Double, val y: Double, val name: String, val km: Double, val correct: Boolean) {
    val distance get() = String.format(gameLocale, "%.1f km", km)
    val label get() = txt(if (correct) R.string.correct else R.string.incorrect) + " · " + distance
}

@Serializable data class RoomMap(
    val region: String, val radiusKm: Int, val pin: MapPin? = null, val target: MapTarget? = null,
    val guesses: List<MapGuess> = emptyList(),
)

internal val Room.canToggleMaps get() = phase == "lobby" && quiz == null && (mapAvailable == true || maps)
internal val Room.revealedMap get() = map?.takeIf { phase == "reveal" }
internal fun JsonObjectBuilder.putPin(pin: MapPin) {
    put("x", pin.x)
    put("y", pin.y)
}

internal fun readPin(message: String): MapPin? {
    if (message.length > 200) return null
    return runCatching { wire.decodeFromString<MapPin>(message) }.getOrNull()?.takeIf { it.valid }
}

// Send only normalized coordinates to the isolated map, never names, tickets or a room code.
internal fun Screen.Couch.mapPayload(shared: Boolean, interactive: Boolean) = buildJsonObject {
    val data = requireNotNull(room.map)
    put("region", if (data.region == "world") "world" else "se")
    put("interactive", interactive && room.canAnswer && pendingPin == null)
    if (!shared && room.playing) {
        val mine = data.pin ?: if (room.phase == "question") pendingPin ?: draftPin else null
        mine?.let { putJsonObject("pin") { putPin(it) } }
    }
    room.revealedMap?.let { result ->
        result.target?.let { target ->
            putJsonObject("target") { put("x", target.x); put("y", target.y) }
        }
        putJsonArray("guesses") {
            result.guesses.forEach { guess ->
                addJsonObject { put("x", guess.x); put("y", guess.y); put("correct", guess.correct) }
            }
        }
    }
}
