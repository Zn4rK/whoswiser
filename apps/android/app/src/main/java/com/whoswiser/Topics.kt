package com.whoswiser

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Category names stay unchanged on the wire and in TalkBack. Keep emoji purely decorative.
internal fun topicIcon(category: String): String = when (category) {
    "Geografi" -> "🌍"
    "Flaggor och huvudstäder" -> "🚩"
    "Historia" -> "🏛️"
    "Kungligheter och makthavare" -> "👑"
    "Vetenskap" -> "🔬"
    "Rymden" -> "🚀"
    "Teknik och uppfinningar" -> "💡"
    "Kropp och knopp" -> "🧠"
    "Djur", "Djur och natur" -> "🐾"
    "Natur och väder" -> "🌤️"
    "Språk och ord", "Språk" -> "💬"
    "Litteratur" -> "📚"
    "Barn och unga" -> "🧸"
    "Konst och design", "Konst och kultur" -> "🎨"
    "Mytologi och legender" -> "🐉"
    "Musik" -> "🎵"
    "Film", "Film och tv", "Film & TV" -> "🎬"
    "Tv-serier" -> "📺"
    "Sport", "Sport och spel" -> "⚽"
    "Spel" -> "🎮"
    "Mat och dryck" -> "🍕"
    "Företag och varumärken" -> "💼"
    "Vardag och traditioner", "Samhälle" -> "🎉"
    "Fordon och resor" -> "✈️"
    MIXED -> "🎲"
    else -> "✨"
}

internal val Voting.badges get() = leaders.take(3).joinToString("   ") {
    "${topicIcon(it.category)} ${it.category} (${it.votes})"
}.ifEmpty { "${topicIcon(MIXED)} $MIXED" }

@Composable
internal fun TopicIcon(category: String, size: Int = 40, background: Color = Color.White) {
    Box(Modifier.size(size.dp).background(background, CircleShape), contentAlignment = Alignment.Center) {
        Text(topicIcon(category), Modifier.clearAndSetSemantics {}, fontSize = (size * .55f).sp, maxLines = 1)
    }
}

@Composable
internal fun TopicLabel(category: String, label: String = category, size: Int = 17) {
    Row(Modifier.polishedFace(Sun, RoundedCornerShape(ShapeSize.field.dp)).padding(start = Space.tight, end = Space.item, top = 4.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
        TopicIcon(category, size + 13, Cream)
        Title(label, size, Ink, centered = true, modifier = Modifier.weight(1f, fill = false))
    }
}
