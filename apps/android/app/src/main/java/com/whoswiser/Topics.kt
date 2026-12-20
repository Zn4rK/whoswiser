package com.whoswiser

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp

// The shared artwork lives in brand/Categories.xcassets. Keep the older category aliases readable.
@DrawableRes
internal fun topicIcon(category: String): Int = when (category) {
    "Geografi" -> R.drawable.topic_geografi
    "Flaggor och huvudstäder" -> R.drawable.topic_flaggor_och_huvudstader
    "Historia" -> R.drawable.topic_historia
    "Kungligheter och makthavare" -> R.drawable.topic_kungligheter_och_makthavare
    "Vetenskap" -> R.drawable.topic_vetenskap
    "Rymden" -> R.drawable.topic_rymden
    "Teknik och uppfinningar" -> R.drawable.topic_teknik_och_uppfinningar
    "Kropp och knopp" -> R.drawable.topic_kropp_och_knopp
    "Djur", "Djur och natur" -> R.drawable.topic_djur
    "Natur och väder" -> R.drawable.topic_natur_och_vader
    "Språk och ord", "Språk" -> R.drawable.topic_sprak_och_ord
    "Litteratur" -> R.drawable.topic_litteratur
    "Barn och unga" -> R.drawable.topic_barn_och_unga
    "Konst och design", "Konst och kultur" -> R.drawable.topic_konst_och_design
    "Mytologi och legender" -> R.drawable.topic_mytologi_och_legender
    "Musik" -> R.drawable.topic_musik
    "Film", "Film och tv", "Film & TV" -> R.drawable.topic_film
    "Tv-serier" -> R.drawable.topic_tv_serier
    "Sport", "Sport och spel" -> R.drawable.topic_sport
    "Spel" -> R.drawable.topic_spel
    "Mat och dryck" -> R.drawable.topic_mat_och_dryck
    "Företag och varumärken" -> R.drawable.topic_foretag_och_varumarken
    "Vardag och traditioner", "Samhälle" -> R.drawable.topic_vardag_och_traditioner
    "Fordon och resor" -> R.drawable.topic_fordon_och_resor
    MIXED -> R.drawable.topic_die
    else -> R.drawable.topic_sparkle
}

@Composable
internal fun TopicIcon(category: String, size: Int = 40) {
    // The full-color illustration always has a visible label next to it.
    Image(painterResource(topicIcon(category)), contentDescription = null, modifier = Modifier.size(size.dp))
}

@Composable
internal fun TopicLabel(category: String, size: Int = 17) {
    Row(Modifier.surfaceFace(Apricot, RoundedCornerShape(ShapeSize.field.dp))
        .padding(horizontal = Space.item, vertical = Space.tight),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        TopicIcon(category, (size + 7).coerceIn(24, 28))
        Title(category, size, Ink, centered = true, modifier = Modifier.weight(1f, fill = false))
    }
}
