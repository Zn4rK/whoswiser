package com.whoswiser

import android.animation.ValueAnimator
import android.os.SystemClock
import androidx.annotation.DrawableRes
import androidx.annotation.RawRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp

// The same bundled names drive instant category selection and the shared illustrations.
private data class Artwork(@DrawableRes val still: Int, @RawRes val model: Int)
private val mixed = Artwork(R.drawable.topic_die, R.raw.topic_mixed_bin)
private val unknown = Artwork(R.drawable.topic_sparkle, R.raw.topic_unknown_bin)
private val topics = mapOf(
    "Geografi" to Artwork(R.drawable.topic_geografi, R.raw.topic_geografi_bin),
    "Flaggor och huvudstäder" to Artwork(R.drawable.topic_flaggor_och_huvudstader, R.raw.topic_flaggor_och_huvudstader_bin),
    "Historia" to Artwork(R.drawable.topic_historia, R.raw.topic_historia_bin),
    "Kungligheter och makthavare" to Artwork(R.drawable.topic_kungligheter_och_makthavare, R.raw.topic_kungligheter_och_makthavare_bin),
    "Vetenskap" to Artwork(R.drawable.topic_vetenskap, R.raw.topic_vetenskap_bin),
    "Rymden" to Artwork(R.drawable.topic_rymden, R.raw.topic_rymden_bin),
    "Teknik och uppfinningar" to Artwork(R.drawable.topic_teknik_och_uppfinningar, R.raw.topic_teknik_och_uppfinningar_bin),
    "Kropp och knopp" to Artwork(R.drawable.topic_kropp_och_knopp, R.raw.topic_kropp_och_knopp_bin),
    "Djur" to Artwork(R.drawable.topic_djur, R.raw.topic_djur_bin),
    "Natur och väder" to Artwork(R.drawable.topic_natur_och_vader, R.raw.topic_natur_och_vader_bin),
    "Språk och ord" to Artwork(R.drawable.topic_sprak_och_ord, R.raw.topic_sprak_och_ord_bin),
    "Litteratur" to Artwork(R.drawable.topic_litteratur, R.raw.topic_litteratur_bin),
    "Barn och unga" to Artwork(R.drawable.topic_barn_och_unga, R.raw.topic_barn_och_unga_bin),
    "Konst och design" to Artwork(R.drawable.topic_konst_och_design, R.raw.topic_konst_och_design_bin),
    "Mytologi och legender" to Artwork(R.drawable.topic_mytologi_och_legender, R.raw.topic_mytologi_och_legender_bin),
    "Musik" to Artwork(R.drawable.topic_musik, R.raw.topic_musik_bin),
    "Film" to Artwork(R.drawable.topic_film, R.raw.topic_film_bin),
    "Tv-serier" to Artwork(R.drawable.topic_tv_serier, R.raw.topic_tv_serier_bin),
    "Sport" to Artwork(R.drawable.topic_sport, R.raw.topic_sport_bin),
    "Spel" to Artwork(R.drawable.topic_spel, R.raw.topic_spel_bin),
    "Mat och dryck" to Artwork(R.drawable.topic_mat_och_dryck, R.raw.topic_mat_och_dryck_bin),
    "Företag och varumärken" to Artwork(R.drawable.topic_foretag_och_varumarken, R.raw.topic_foretag_och_varumarken_bin),
    "Vardag och traditioner" to Artwork(R.drawable.topic_vardag_och_traditioner, R.raw.topic_vardag_och_traditioner_bin),
    "Fordon och resor" to Artwork(R.drawable.topic_fordon_och_resor, R.raw.topic_fordon_och_resor_bin),
)

internal val bundledTopics = topics.keys.sortedWith(java.text.Collator.getInstance(swedish))

// Keep the taxonomy order, independent of the localized A–Z order of the picker.
private val paperColors = listOf(Color(0xFFFFE5D4), Color(0xFFE9E2FF), Color(0xFFD4F5E9), Color(0xFFFFEEBB))
internal fun topicPaper(category: String): Color {
    val index = topics.values.indexOf(artwork(category))
    return if (index < 0) paperColors[1] else paperColors[index % paperColors.size]
}

private fun artwork(category: String): Artwork {
    if (category == MIXED) return mixed
    val current = when (category) {
        "Djur och natur" -> "Djur"
        "Språk" -> "Språk och ord"
        "Konst och kultur" -> "Konst och design"
        "Film och tv", "Film & TV" -> "Film"
        "Sport och spel" -> "Sport"
        "Samhälle" -> "Vardag och traditioner"
        else -> category
    }
    return topics[current] ?: unknown
}

@DrawableRes
internal fun topicIcon(category: String) = artwork(category).still

@RawRes
internal fun topicModel(category: String) = artwork(category).model

/** Dense pickers use vectors. A live title reads the existing animation from AndroidView.update. */
@Composable
internal fun TopicIcon(category: String, size: Int = 36, progress: (() -> Float)? = null) {
    val modifier = Modifier.size(size.dp)
    if (progress != null && ValueAnimator.areAnimatorsEnabled()) {
        RigArt(topicIcon(category), topicModel(category), RigAnimation(), modifier, progress)
    } else {
        Image(painterResource(topicIcon(category)), contentDescription = null, modifier = modifier)
    }
}

/** Only the newly selected row or avatar needs a 3D surface. */
@Composable
internal fun SelectedTopic(category: String, size: Int = 36) {
    val end = remember(category) { SystemClock.elapsedRealtime() + 650L }
    val intro = rememberIntro(end)
    TopicIcon(category, size) { intro.value.pose }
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
