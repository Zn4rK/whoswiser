package com.whoswiser

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import kotlinx.serialization.Serializable

@Serializable
internal data class LanguageChoice(val id: String, val name: String)

/**
 * The language of questions, answers and explanations. The rest of the app stays in Swedish.
 * The Worker picks the text per player, so opponents can read the same question in different languages.
 */
internal object QuestionLanguage {
    const val HEADER = "X-Question-Language"
    /** Shown until the Worker's own list has loaded, or when it can't be reached. */
    val builtIn = listOf(LanguageChoice("sv", "Svenska"), LanguageChoice("en", "English"))

    var current by mutableStateOf("sv")
        private set

    fun load(settings: SharedPreferences) {
        current = settings.getString("question_language", null) ?: "sv"
    }

    fun choose(id: String, settings: SharedPreferences) {
        current = id
        settings.edit().putString("question_language", id).apply()
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun QuestionLanguagePicker(languages: suspend () -> List<LanguageChoice>) {
    val settings = LocalContext.current.getSharedPreferences("settings", Context.MODE_PRIVATE)
    val choices by produceState(QuestionLanguage.builtIn) {
        value = runCatching { languages() }.getOrNull()?.takeIf { it.isNotEmpty() } ?: value
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.tight)) {
        Title("Frågornas språk", 16, style = QuizType.label)
        SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
            choices.forEachIndexed { index, language ->
                SegmentedButton(
                    selected = language.id == QuestionLanguage.current,
                    onClick = { QuestionLanguage.choose(language.id, settings) },
                    shape = SegmentedButtonDefaults.itemShape(index, choices.size),
                ) { Text(language.name, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            }
        }
    }
}
