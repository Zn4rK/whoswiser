package com.whoswiser

import androidx.annotation.DrawableRes
import androidx.annotation.RawRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

// The same bundled names drive instant category selection and the shared illustrations.
private data class Artwork(val id: String, @StringRes val title: Int, @DrawableRes val still: Int, @RawRes val model: Int)
private val mixed = Artwork("mixed", R.string.mixed, R.drawable.topic_mixed, R.raw.topic_mixed_bin)
private val unknown = Artwork("unknown", 0, R.drawable.topic_unknown, R.raw.topic_unknown_bin)
private val topics = mapOf(
    "Geografi" to Artwork("geografi", R.string.topic_geografi, R.drawable.topic_geografi, R.raw.topic_geografi_bin),
    "Flaggor och huvudstäder" to Artwork("flaggor-och-huvudstader", R.string.topic_flaggor_och_huvudstader, R.drawable.topic_flaggor_och_huvudstader, R.raw.topic_flaggor_och_huvudstader_bin),
    "Historia" to Artwork("historia", R.string.topic_historia, R.drawable.topic_historia, R.raw.topic_historia_bin),
    "Kungligheter och makthavare" to Artwork("kungligheter-och-makthavare", R.string.topic_kungligheter_och_makthavare, R.drawable.topic_kungligheter_och_makthavare, R.raw.topic_kungligheter_och_makthavare_bin),
    "Vetenskap" to Artwork("vetenskap", R.string.topic_vetenskap, R.drawable.topic_vetenskap, R.raw.topic_vetenskap_bin),
    "Rymden" to Artwork("rymden", R.string.topic_rymden, R.drawable.topic_rymden, R.raw.topic_rymden_bin),
    "Teknik och uppfinningar" to Artwork("teknik-och-uppfinningar", R.string.topic_teknik_och_uppfinningar, R.drawable.topic_teknik_och_uppfinningar, R.raw.topic_teknik_och_uppfinningar_bin),
    "Kropp och knopp" to Artwork("kropp-och-knopp", R.string.topic_kropp_och_knopp, R.drawable.topic_kropp_och_knopp, R.raw.topic_kropp_och_knopp_bin),
    "Djur" to Artwork("djur", R.string.topic_djur, R.drawable.topic_djur, R.raw.topic_djur_bin),
    "Natur och väder" to Artwork("natur-och-vader", R.string.topic_natur_och_vader, R.drawable.topic_natur_och_vader, R.raw.topic_natur_och_vader_bin),
    "Språk och ord" to Artwork("sprak-och-ord", R.string.topic_sprak_och_ord, R.drawable.topic_sprak_och_ord, R.raw.topic_sprak_och_ord_bin),
    "Litteratur" to Artwork("litteratur", R.string.topic_litteratur, R.drawable.topic_litteratur, R.raw.topic_litteratur_bin),
    "Barn och unga" to Artwork("barn-och-unga", R.string.topic_barn_och_unga, R.drawable.topic_barn_och_unga, R.raw.topic_barn_och_unga_bin),
    "Konst och design" to Artwork("konst-och-design", R.string.topic_konst_och_design, R.drawable.topic_konst_och_design, R.raw.topic_konst_och_design_bin),
    "Mytologi och legender" to Artwork("mytologi-och-legender", R.string.topic_mytologi_och_legender, R.drawable.topic_mytologi_och_legender, R.raw.topic_mytologi_och_legender_bin),
    "Musik" to Artwork("musik", R.string.topic_musik, R.drawable.topic_musik, R.raw.topic_musik_bin),
    "Film" to Artwork("film", R.string.topic_film, R.drawable.topic_film, R.raw.topic_film_bin),
    "Tv-serier" to Artwork("tv-serier", R.string.topic_tv_serier, R.drawable.topic_tv_serier, R.raw.topic_tv_serier_bin),
    "Sport" to Artwork("sport", R.string.topic_sport, R.drawable.topic_sport, R.raw.topic_sport_bin),
    "Spel" to Artwork("spel", R.string.topic_spel, R.drawable.topic_spel, R.raw.topic_spel_bin),
    "Mat och dryck" to Artwork("mat-och-dryck", R.string.topic_mat_och_dryck, R.drawable.topic_mat_och_dryck, R.raw.topic_mat_och_dryck_bin),
    "Företag och varumärken" to Artwork("foretag-och-varumarken", R.string.topic_foretag_och_varumarken, R.drawable.topic_foretag_och_varumarken, R.raw.topic_foretag_och_varumarken_bin),
    "Vardag och traditioner" to Artwork("vardag-och-traditioner", R.string.topic_vardag_och_traditioner, R.drawable.topic_vardag_och_traditioner, R.raw.topic_vardag_och_traditioner_bin),
    "Fordon och resor" to Artwork("fordon-och-resor", R.string.topic_fordon_och_resor, R.drawable.topic_fordon_och_resor, R.raw.topic_fordon_och_resor_bin),
)

private val topicsById = topics.values.associateBy { it.id }
// Translate at the last step. Artwork, saved avatars, votes and API requests use canonical keys.
internal fun topicName(category: String): String = artwork(category).title.takeIf { it != 0 }?.let { txt(it) } ?: category
internal fun topicComparator(): Comparator<String> = compareBy(java.text.Collator.getInstance(gameLocale), ::topicName)
internal val bundledTopics get() = topics.keys.sortedWith(topicComparator())

// Keep the taxonomy order, independent of the localized A–Z order of the picker.
private val paperColors = listOf(Color(0xFFFFE5D4), Color(0xFFE9E2FF), Color(0xFFD4F5E9), Color(0xFFFFEEBB))
internal fun topicPaper(category: String): Color {
    val index = topics.values.indexOf(artwork(category))
    return if (index < 0) paperColors[1] else paperColors[index % paperColors.size]
}

private fun artwork(category: String): Artwork {
    if (category == MIXED || category == mixed.id) return mixed
    val current = when (category) {
        "Djur och natur" -> "Djur"
        "Språk" -> "Språk och ord"
        "Konst och kultur" -> "Konst och design"
        "Film och tv", "Film & TV" -> "Film"
        "Sport och spel" -> "Sport"
        "Samhälle" -> "Vardag och traditioner"
        else -> category
    }
    return topics[current] ?: topicsById[current] ?: unknown
}

@DrawableRes
internal fun topicIcon(category: String) = artwork(category).still

@RawRes
internal fun topicModel(category: String) = artwork(category).model

@Composable
internal fun TopicIcon(category: String, size: Int = 36, progress: (() -> Float)? = null) {
    val icon = artwork(category)
    RigIcon(icon.still, icon.model, Modifier.size(size.dp), progress)
}

@Composable
internal fun TopicLabel(category: String, size: Int = 17) {
    Row(Modifier.surfaceFace(topicPaper(category), RoundedCornerShape(ShapeSize.field.dp))
        .padding(horizontal = Space.item, vertical = Space.tight),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        TopicIcon(category, (size + 7).coerceIn(24, 28))
        Title(topicName(category), size, Ink, centered = true, modifier = Modifier.weight(1f, fill = false), style = QuizType.category)
    }
}
