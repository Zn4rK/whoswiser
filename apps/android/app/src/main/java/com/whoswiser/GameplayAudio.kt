package com.whoswiser

import android.content.Context
import android.media.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Switch
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import kotlinx.coroutines.*
import kotlin.math.*

private val Context.audioSettings get() = getSharedPreferences("audio", Context.MODE_PRIVATE)

@Composable
internal fun GameplayAudioToggle() {
    val settings = LocalContext.current.audioSettings
    var on by remember { mutableStateOf(settings.getBoolean("cues", true)) }
    Row(Modifier.fillMaxWidth().toggleable(on, role = Role.Switch) {
        on = it
        settings.edit().putBoolean("cues", it).apply()
    }, verticalAlignment = Alignment.CenterVertically) {
        Title("Ljud i Mot alla och dueller", 16, modifier = Modifier.weight(1f), style = QuizType.label)
        Switch(checked = on, onCheckedChange = null)
    }
}

// Short local mallet notes. No audio focus request, no loop and no personal sounds in a shared room.
internal suspend fun playVerdict(context: Context, correct: Boolean, streak: Boolean) = withContext(Dispatchers.IO) {
    val manager = context.getSystemService(AudioManager::class.java)
    if (!context.audioSettings.getBoolean("cues", true) || manager.ringerMode != AudioManager.RINGER_MODE_NORMAL ||
        manager.getStreamVolume(AudioManager.STREAM_MUSIC) == 0) return@withContext
    val notes = when { !correct -> listOf(64, 59); streak -> listOf(74, 78, 81, 86); else -> listOf(74, 81) }
    val rate = 24000
    val length = rate / 4
    val step = 1680
    val samples = ShortArray(length + step * (notes.size - 1))
    notes.forEachIndexed { index, note ->
        val frequency = 440 * 2.0.pow((note - 69) / 12.0)
        for (i in 0 until length) {
            val t = 2 * PI * frequency * i / rate
            val env = min(1.0, i / 145.0) * exp(-7.0 * i / length)
            val pos = i + step * index
            samples[pos] = (samples[pos] + 3250 * env * (sin(t) + .125 * sin(2*t))).toInt().toShort()
        }
    }
    var track: AudioTrack? = null
    try {
        ensureActive()
        track = AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(rate).setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(samples.size*2).build()
        if (track.write(samples,0,samples.size) == samples.size) {
            track.play()
            delay(samples.size * 1000L / rate + 40)
        }
    } catch (e: CancellationException) { throw e }
    catch (_: RuntimeException) { /* Devices without a mixer keep haptics and visual feedback. */ }
    finally { track?.release() }
}
