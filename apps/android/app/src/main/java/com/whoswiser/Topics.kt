package com.whoswiser

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp

// The same bundled names drive instant category selection and the shared illustrations.
private val topicDrawables = mapOf(
    "Geografi" to R.drawable.topic_geografi,
    "Flaggor och huvudstäder" to R.drawable.topic_flaggor_och_huvudstader,
    "Historia" to R.drawable.topic_historia,
    "Kungligheter och makthavare" to R.drawable.topic_kungligheter_och_makthavare,
    "Vetenskap" to R.drawable.topic_vetenskap,
    "Rymden" to R.drawable.topic_rymden,
    "Teknik och uppfinningar" to R.drawable.topic_teknik_och_uppfinningar,
    "Kropp och knopp" to R.drawable.topic_kropp_och_knopp,
    "Djur" to R.drawable.topic_djur,
    "Natur och väder" to R.drawable.topic_natur_och_vader,
    "Språk och ord" to R.drawable.topic_sprak_och_ord,
    "Litteratur" to R.drawable.topic_litteratur,
    "Barn och unga" to R.drawable.topic_barn_och_unga,
    "Konst och design" to R.drawable.topic_konst_och_design,
    "Mytologi och legender" to R.drawable.topic_mytologi_och_legender,
    "Musik" to R.drawable.topic_musik,
    "Film" to R.drawable.topic_film,
    "Tv-serier" to R.drawable.topic_tv_serier,
    "Sport" to R.drawable.topic_sport,
    "Spel" to R.drawable.topic_spel,
    "Mat och dryck" to R.drawable.topic_mat_och_dryck,
    "Företag och varumärken" to R.drawable.topic_foretag_och_varumarken,
    "Vardag och traditioner" to R.drawable.topic_vardag_och_traditioner,
    "Fordon och resor" to R.drawable.topic_fordon_och_resor,
)

internal val bundledTopics = topicDrawables.keys.sortedWith(java.text.Collator.getInstance(swedish))

// Keep the taxonomy order, independent of the localized A–Z order of the picker.
private val paperColors = listOf(Color(0xFFFFE5D4), Color(0xFFE9E2FF), Color(0xFFD4F5E9), Color(0xFFFFEEBB))
internal fun topicPaper(category: String): Color {
    val index = topicDrawables.values.indexOf(topicIcon(category))
    return if (index < 0) paperColors[1] else paperColors[index % paperColors.size]
}

@DrawableRes
internal fun topicIcon(category: String): Int = when (category) {
    "Djur och natur" -> R.drawable.topic_djur
    "Språk" -> R.drawable.topic_sprak_och_ord
    "Konst och kultur" -> R.drawable.topic_konst_och_design
    "Film och tv", "Film & TV" -> R.drawable.topic_film
    "Sport och spel" -> R.drawable.topic_sport
    "Samhälle" -> R.drawable.topic_vardag_och_traditioner
    MIXED -> R.drawable.topic_die
    else -> topicDrawables[category] ?: R.drawable.topic_sparkle
}

@Composable
internal fun TopicIcon(category: String, size: Int = 36) {
    // The full-color illustration always has a visible label next to it.
    Image(painterResource(topicIcon(category)), contentDescription = null, modifier = Modifier.size(size.dp))
}

@Composable
internal fun TopicLabel(category: String, size: Int = 17) {
    Row(Modifier.surfaceFace(topicPaper(category), RoundedCornerShape(ShapeSize.field.dp))
        .padding(horizontal = Space.item, vertical = Space.tight),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        TopicIcon(category, (size + 7).coerceIn(24, 28))
        Title(category, size, Ink, centered = true, modifier = Modifier.weight(1f, fill = false), style = QuizType.category)
    }
}
