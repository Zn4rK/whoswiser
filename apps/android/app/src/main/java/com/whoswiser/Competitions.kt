package com.whoswiser

import android.net.Uri
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.text.DateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

val swedish = Locale.forLanguageTag("sv-SE")
fun seconds(ms: Number) = String.format(swedish, "%.1f s", ms.toDouble() / 1000)
fun shareOf(n: Double) = "${(n * 100).roundToInt()} %"

@Composable
private fun RowScope.Seat(name: String?, caption: String, color: Color) {
    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(Space.tight)) {
        Avatar(name ?: "?", color, size = 44)
        FitText(caption, Modifier.fillMaxWidth().height(22.dp), 15)
    }
}

@Composable
fun Match(game: Game, duel: Duel) {
    val context = LocalContext.current
    Header("Duell", game::home) {
        Tag("Rond ${duel.round + 1} / ${duel.totalRounds}")
    }
    Column(Modifier.fillMaxWidth().featurePanel(Mint).padding(Space.group),
        verticalArrangement = Arrangement.spacedBy(Space.item)) {
        Title(when (duel.action) {
            "wait" -> if (duel.other == null) "Väntar på en vän" else "Väntar på svar"
            "done" -> "Slutresultat"
            else -> "Din tur"
        }, 21, Ink, centered = true, modifier = Modifier.fillMaxWidth())
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Seat(game.name, "Du", Color.White)
            FitText(duel.score, Modifier.weight(1.6f).height(52.dp), 42, style = QuizType.score)
            Seat(duel.other, duel.other ?: "Vän", Sun)
        }
        duel.deadline?.let {
            val time = DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT, swedish).format(Date(it))
            Copy("Spela senast $time", Ink, size = 14, centered = true, modifier = Modifier.fillMaxWidth())
        }
    }
    if (duel.status == "open") {
        Tile(padding = Space.group) {
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                val stacked = maxWidth < 272.dp || LocalDensity.current.fontScale > 1.15f
                val invite: @Composable (Modifier) -> Unit = { modifier ->
                    Button(onClick = { context.share("${context.getString(R.string.app_name)} Spela mot mig med koden ${duel.code}\n${duelLink(game.origin, duel.code)}") },
                        modifier = modifier, colors = inkButtonColors(),
                        contentPadding = PaddingValues(horizontal = Space.group)) {
                        Text("Bjud in")
                    }
                }
                Column(verticalArrangement = Arrangement.spacedBy(Space.item)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
                        GameArt(R.drawable.duel, 48)
                        Column(Modifier.weight(1f)) {
                            Copy("Duellkod", Ink, size = 14)
                            FitText(duel.code, Modifier.fillMaxWidth().height(32.dp), 24, Accent, TextAlign.Start, QuizType.code)
                        }
                        if (!stacked) invite(Modifier)
                    }
                    if (stacked) invite(Modifier.fillMaxWidth())
                }
            }
        }
        if (game.origin.startsWith("http://10.0.2.2")) Copy("Länken fungerar i emulatorn. Byt server i Profil för att spela över wifi.", size = 13)
    }
    when (duel.action) {
        "pick" -> {
            Title("Välj kategori för rond ${duel.round + 1}", 21, modifier = Modifier.fillMaxWidth())
            Column(verticalArrangement = Arrangement.spacedBy(Space.item)) {
                duel.categoryChoices.forEachIndexed { index, category ->
                    CategoryRow(category, Modifier.arrive(index * 24), action = { game.pick(duel.id, category) })
                }
            }
        }
        "play" -> {
            val current = duel.rounds[duel.round]
            TopicLabel(current.category, size = 21)
            val index = current.questions.count { it.you != null } + 1
            CTA(if (game.busy) "Öppnar …" else "Spela fråga $index av ${current.questions.size}", enabled = !game.busy) {
                game.reveal("duels/${duel.id}", duel.other)
            }
        }
        "wait" -> {
            Owl(110.dp)
            Title(duel.other?.let { "Nu är det $it som spelar!" } ?: "Väntar på en vän", 23, centered = true)
            Copy("Duellen uppdateras automatiskt.", centered = true)
        }
        "done" -> {
            Prize(94)
            Title(duel.verdict, centered = true)
            if (duel.forfeited) Copy("Tiden för den sista turen gick ut.")
            if (duel.other != null) CTA(if (duel.rematchId != null) "Öppna revansch" else "Revansch!") {
                game.rematch(duel)
            }
        }
    }
    if (duel.rounds.isNotEmpty()) {
        Tile {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Title("Du", 16)
                Title(duel.other ?: "Motståndare", 16)
            }
            duel.rounds.forEach { round ->
                HorizontalDivider(color = Edge)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    Marks(round.questions.map { it.you })
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                        TopicIcon(round.category, 32)
                        Copy(round.category, Ink, centered = true, size = 14)
                    }
                    Marks(round.questions.map { it.them })
                }
            }
        }
    }
}

@Composable
private fun Marks(values: List<String?>) {
    Row(horizontalArrangement = Arrangement.spacedBy(Space.micro)) {
        values.forEach { mark ->
            val fill = when (mark) { "right" -> CorrectTint; "wrong" -> ErrorTint; else -> Mist }
            Box(Modifier.size(18.dp).background(fill, CircleShape), contentAlignment = Alignment.Center) {
                when (mark) {
                    "right" -> Icon(Icons.Rounded.Check, "Rätt", Modifier.size(14.dp), tint = Ink)
                    "wrong" -> Icon(Icons.Rounded.Close, "Fel", Modifier.size(14.dp), tint = Ink)
                    else -> Unit
                }
            }
        }
    }
}

@Composable
private fun CategoryRow(
    category: String, modifier: Modifier = Modifier, enabled: Boolean = true, action: () -> Unit,
    trailing: @Composable () -> Unit = {
        Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, modifier = Modifier.size(20.dp), tint = Ink)
    },
) {
    Tile(modifier, action = action, enabled = enabled, radius = ShapeSize.action,
        padding = Space.item, horizontalPadding = Space.group) {
        Row(horizontalArrangement = Arrangement.spacedBy(Space.item), verticalAlignment = Alignment.CenterVertically) {
            TopicIcon(category)
            Title(category, modifier = Modifier.weight(1f), style = QuizType.category)
            trailing()
        }
    }
}

@Composable
fun Browse(game: Game, page: Screen.Browse) {
    LaunchedEffect(page) { game.refreshPool(page) }
    val pool = page.pool
    val choices = remember(pool) { PoolChoices(pool) }
    Header("Mot alla", game::home)
    Column(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.item),
            contentPadding = PaddingValues(bottom = if (page.failed) Space.item else Space.section)) {
            item {
                Box(Modifier.fillMaxWidth().tilePress({ game.plan(null) }, choices.available(null))
                    .featurePanel(leadingArt = true).padding(Space.panel)) {
                    Row(verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(Space.group)) {
                        GameArt(R.drawable.trophy, 72)
                        Column(Modifier.weight(1f)) {
                            Title(MIXED, 25)
                            Copy("10 frågor från olika kategorier", Ink)
                            Box(Modifier.fillMaxWidth().height(22.dp)) {
                                pool?.let {
                                    FitText(it.mixedStatus, Modifier.fillMaxSize(), 14, Ink, TextAlign.Start)
                                }
                            }
                        }
                    }
                }
            }
            item { Title("Eller välj ett ämne", 21, modifier = Modifier.padding(vertical = Space.tight)) }
            items(choices.topics, key = { it }) { category ->
                CategoryRow(category, action = { game.plan(category) }, enabled = choices.available(category)) {
                    // A fixed slot avoids a label reflow or shifted tap targets on the first fetch.
                    Box(Modifier.size(60.dp, 32.dp), contentAlignment = Alignment.CenterEnd) {
                        val shelf = choices.shelves[category]
                        if (shelf != null) FitText("${shelf.setsPlayed} / ${shelf.setsTotal}",
                            Modifier.fillMaxSize(), 14, Muted, TextAlign.End)
                        else if (pool == null) Icon(Icons.AutoMirrored.Rounded.ArrowForward, null,
                            modifier = Modifier.size(20.dp), tint = Ink)
                    }
                }
            }
        }
        if (page.failed) Snackbar(
            shape = RoundedCornerShape(ShapeSize.action.dp), containerColor = Mist, contentColor = Ink,
            action = { TextButton(onClick = game::browse) { Text("Försök igen", color = Accent) } },
        ) {
            Copy("Kunde inte uppdatera omgångarna.", Ink, size = 14)
        }
    }
}

@Composable
fun Ready(game: Game, ticket: Ticket) {
    Header("Mot alla", game::back)
    FeatureRow(Apricot, { GameArt(R.drawable.trophy, it) }) {
        Title("Omgång ${ticket.number}", 16, style = QuizType.label)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
            TopicIcon(ticket.category ?: MIXED, 27)
            Title(ticket.category ?: MIXED, 21)
        }
    }
    Copy("${ticket.questionCount} frågor. Flest rätt vinner och vid lika resultat avgör tiden.", centered = true)
    if (ticket.answered > 0) {
        Copy("${ticket.answered} av ${ticket.questionCount} besvarade")
    }
    CTA(if (game.busy) "Öppnar …" else if (ticket.answered > 0) "Fortsätt" else "Starta", enabled = !game.busy) {
        game.reveal("pool/sets/${Uri.encode(ticket.setId)}")
    }
}

@Composable
fun Results(game: Game, result: PoolResult) {
    Header("Resultat", game::back)
    FeatureRow(Apricot, { Prize(it) }) {
        Title("${result.score} av ${result.questions.size} rätt", 26, style = QuizType.score)
        Copy("Plats ${result.rank} av ${result.players}  ·  ${seconds(result.timeMs)}", Ink)
        result.percentile?.let { Copy("Du slog ${it.roundToInt()} % av motståndarna.", Ink, size = 15) }
    }
    CTA(if (game.busy) "Öppnar …" else "Spela igen", enabled = !game.busy) { game.plan(result.category) }
    if (result.players > 1) Tile {
        Title("Så gick det för alla", 20)
        val max = result.distribution.maxOrNull()?.coerceAtLeast(1) ?: 1
        result.distribution.forEachIndexed { score, count ->
            if (count > 0) Row(verticalAlignment = Alignment.CenterVertically) {
                Copy("$score rätt", size = 14, modifier = Modifier.width(64.dp))
                Box(Modifier.weight(1f)) { Bar(count.toFloat() / max, if (result.score == score) Accent else Mint) }
                Copy("  $count", size = 14)
            }
        }
    }
    Title("Dina svar", 23, modifier = Modifier.fillMaxWidth())
    result.questions.forEachIndexed { i, row ->
        Tile(padding = Space.group) {
            val correct = row.you == "right"
            Tag("${i + 1} · ${if (correct) "Rätt" else "Fel"}", Ink, if (correct) CorrectTint else ErrorTint)
            Copy(row.question, Ink)
            Title(row.correctAnswer, 19, Good)
            Copy("${shareOf(row.correctShare)} svarade rätt", size = 13)
        }
    }
}

@Composable
fun Profile(game: Game, profile: Profile) {
    Header("Din profil", game::home)
    FeatureRow(Lavender, { Avatar(profile.name, Color.White, it) }, leadingAvatar = true) {
        Title(profile.name, 26)
        Copy("${profile.correct} rätt på ${profile.answered} frågor", Ink)
        profile.strongest?.let { Copy("Starkast i $it", Ink, size = 15) }
        profile.weakest?.let { Copy("Öva gärna på $it", Ink, size = 15) }
    }
    ProfileAccount(game)
    ServerSettings(game)
    if (profile.answered > 0) Tile {
        listOf("Sverige och Norden" to profile.scopes.local, "Övriga världen" to profile.scopes.global).forEach { (name, tally) ->
            Title(name, 18)
            Copy("${tally.correct} rätt av ${tally.answered}", size = 14)
            Bar(tally.correct.toFloat() / tally.answered.coerceAtLeast(1), Accent)
        }
    }
    Title("Dina kategorier", 22, modifier = Modifier.fillMaxWidth())
    if (profile.answered == 0) Copy("Spela din första omgång för att se din nivå i varje ämne.")
    profile.categories.forEach { row ->
        Tile(padding = Space.group) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                TopicIcon(row.category)
                Spacer(Modifier.width(Space.item))
                Title(row.category, modifier = Modifier.weight(1f), style = QuizType.category)
                if (row.answered > 0) Tag("Nivå ${row.level}")
            }
            if (row.answered == 0) Copy("Inte spelad ännu", size = 14)
            else {
                Bar(row.skill)
                Copy("${row.correct} av ${row.answered} rätt · ${seconds(row.avgMs)} i snitt", size = 14)
                row.percentile?.let { Copy("Bättre än ${it.roundToInt()} % av spelarna", Good, size = 14) }
            }
        }
    }
}
