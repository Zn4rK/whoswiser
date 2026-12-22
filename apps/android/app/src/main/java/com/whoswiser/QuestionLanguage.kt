package com.whoswiser

import android.content.Context
import android.content.SharedPreferences
import androidx.annotation.StringRes
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.core.os.LocaleListCompat
import kotlinx.serialization.Serializable
import java.util.Locale

@Serializable
internal data class LanguageChoice(val id: String, val name: String)

/**
 * The same Android string resources are used by Compose, model-derived labels,
 * accessibility actions and asynchronous errors. Only keep a resource lookup,
 * never an Activity. AppCompat recreates the Activity on a UI locale change.
 */
internal class GameText(private val lookup: (Int) -> String) {
    val locale: Locale = Locale.forLanguageTag(lookup(R.string.app_lang_code))

    operator fun invoke(@StringRes id: Int, vararg args: Any?): String {
        val template = lookup(id)
        return if (args.isEmpty()) template else String.format(locale, template, *args)
    }
}

@Volatile internal lateinit var txt: GameText
internal val gameLocale get() = txt.locale
internal fun pageLink(url: String) = "$url?lang=${gameLocale.language}"

/** A saved question language is independent of the UI. Otherwise follow the app. */
internal object QuestionLanguage {
    const val HEADER = "X-Question-Language"
    private const val KEY = "question_language"
    val builtIn = listOf(LanguageChoice("sv", "Svenska"), LanguageChoice("en", "English"))

    var preference by mutableStateOf("")
        private set
    var current by mutableStateOf("sv")
        private set

    fun load(settings: SharedPreferences) {
        setPreference(settings.getString(KEY, null).orEmpty())
    }

    internal fun setPreference(id: String) {
        preference = id
        current = preference.ifEmpty { gameLocale.language }
    }

    fun choose(id: String, settings: SharedPreferences) {
        settings.edit().putString(KEY, id.ifEmpty { null }).apply()
        setPreference(id)
    }
}

@Composable
private fun LanguageMenu(title: String, options: List<LanguageChoice>, selected: String, choose: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Title(title, 16, modifier = Modifier.weight(1f), style = QuizType.label)
        Box {
            OutlinedButton(onClick = { open = true }) {
                Text(options.firstOrNull { it.id == selected }?.name ?: options.first().name)
            }
            DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
                options.forEach { option ->
                    DropdownMenuItem(text = { Text(option.name) }, onClick = {
                        open = false
                        choose(option.id)
                    })
                }
            }
        }
    }
}

@Composable
internal fun AppLanguagePicker() {
    val selected = AppCompatDelegate.getApplicationLocales()[0]?.language.orEmpty()
    val choices = listOf(LanguageChoice("", txt(R.string.system))) + QuestionLanguage.builtIn
    LanguageMenu(stringResource(R.string.app_language), choices, selected) { id ->
        AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(id))
    }
}

@Composable
internal fun QuestionLanguagePicker(game: Game) {
    val settings = LocalContext.current.getSharedPreferences("settings", Context.MODE_PRIVATE)
    val choices by produceState(QuestionLanguage.builtIn, game.origin) {
        value = runCatching { game.languages() }.getOrNull()?.takeIf { it.isNotEmpty() } ?: value
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.tight)) {
        val options = listOf(LanguageChoice("", txt(R.string.follow_app))) + choices
        LanguageMenu(stringResource(R.string.question_language), options, QuestionLanguage.preference) { id ->
            QuestionLanguage.choose(id, settings)
            game.languageChanged()
        }
        Copy(txt(R.string.question_language_hint), size = 14)
    }
}
