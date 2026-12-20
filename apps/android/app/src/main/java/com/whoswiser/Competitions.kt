package com.whoswiser

import android.net.Uri
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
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
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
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
private fun RowScope.Seat(name: String?, caption: String, color: Color, avatar: String? = null) {
    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(Space.tight)) {
        if (avatar != null) ProfileAvatar(avatar, 44) else Avatar(name ?: "?", color, size = 44)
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
            Seat(game.name, "Du", Color.White, game.avatar)
            val score = if (duel.action != "done") duel.score else
                "${countedScore(duel.scores[duel.you])} – ${countedScore(duel.scores[1 - duel.you])}"
            FitText(score, Modifier.weight(1.6f).height(52.dp).clearAndSetSemantics {
                contentDescription = duel.score
            }, 42, style = QuizType.score)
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
                        GameArt(R.drawable.code, 52)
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
            Column {
                duel.categoryChoices.forEachIndexed { index, category ->
                    CategoryRow(category, index, duel.categoryChoices.lastIndex, enabled = !game.busy,
                        action = { game.pick(duel.id, category) })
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
            Owl(110.dp, accessory = game.accessory)
            Title(duel.other?.let { "Nu är det $it som spelar!" } ?: "Väntar på en vän", 23, centered = true)
            Copy("Duellen uppdateras automatiskt.", centered = true)
        }
        "done" -> {
            val victory = duel.winner?.content == duel.you.toString()
            if (victory) Celebration { Owl(110.dp, mood = "cheer") }
            else Owl(98.dp, accessory = game.accessory)
            Title(duel.verdict, centered = true)
            if (duel.forfeited) Copy("Tiden för den sista turen gick ut.")
            if (duel.other != null) CTA(if (duel.rematchId != null) "Öppna revansch" else "Spela revansch", enabled = !game.busy) {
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

/** Draw the ends of the group on the first and last item, keeping the rows lazy.
 * The click starts CategoryOpening immediately, so no second rig runs behind it. */
@Composable
private fun CategoryRow(
    category: String, index: Int, last: Int, enabled: Boolean, action: () -> Unit,
    details: (@Composable ColumnScope.() -> Unit)? = null,
    trailing: @Composable () -> Unit = {
        Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, modifier = Modifier.size(20.dp), tint = Ink)
    },
) {
    val compact = compactWidth()
    val icon = if (compact) 36 else 40
    val inset = if (compact) Space.item else Space.group
    val gap = if (compact) Space.tight else Space.item
    val top = if (index == 0) 22.dp else 0.dp
    val bottom = if (index == last) 22.dp else 0.dp
    Column(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(top, top, bottom, bottom))) {
        if (index > 0) HorizontalDivider(Modifier.padding(start = inset + icon.dp + gap, end = inset), color = Edge)
        Row(Modifier.fillMaxWidth().tilePress(action, enabled)
            .heightIn(min = if (compact) 60.dp else 68.dp)
            .padding(horizontal = inset, vertical = if (details == null) Space.tight else Space.group),
            horizontalArrangement = Arrangement.spacedBy(gap), verticalAlignment = Alignment.CenterVertically) {
            TopicIcon(category, icon)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title(category, 18, style = QuizType.category)
                details?.invoke(this)
            }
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
        LazyColumn(Modifier.weight(1f).fillMaxWidth(),
            contentPadding = PaddingValues(bottom = if (page.failed) Space.item else Space.section)) {
            item {
                FeatureRow(Apricot, { TopicIcon(MIXED, it) },
                    modifier = Modifier.fillMaxWidth().tilePress({ game.plan(null) }, !game.busy && choices.available(null))) {
                    Title(MIXED, 25)
                    Copy("10 frågor från olika kategorier", Ink)
                    Box(Modifier.fillMaxWidth().height(22.dp)) {
                        pool?.let {
                            FitText(it.mixedStatus, Modifier.fillMaxSize(), 14, Ink, TextAlign.Start)
                        }
                    }
                }
            }
            item {
                Row(Modifier.fillMaxWidth().padding(top = Space.panel, bottom = Space.item),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    Title("Välj ämne", 21, modifier = Modifier.weight(1f).semantics { heading() })
                    Text("Klara omgångar", Modifier.weight(1f).padding(end = if (compactWidth()) Space.item else Space.group),
                        textAlign = TextAlign.End, color = Muted, style = QuizType.metadata)
                }
            }
            itemsIndexed(choices.topics, key = { _, category -> category }) { index, category ->
                CategoryRow(category, index, choices.topics.lastIndex, action = { game.plan(category) },
                    enabled = !game.busy && choices.available(category)) {
                    // A fixed slot avoids a label reflow or shifted tap targets on the first fetch.
                    Box(Modifier.size(if (compactWidth()) 48.dp else 60.dp, 32.dp), contentAlignment = Alignment.CenterEnd) {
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
    Copy("${ticket.questionCount} frågor. Flest rätt vinner och vid lika resultat avgör tiden.", modifier = Modifier.fillMaxWidth())
    if (ticket.answered > 0) {
        Copy("${ticket.answered} av ${ticket.questionCount} besvarade")
    }
    CTA(if (game.busy) "Öppnar …" else if (ticket.answered > 0) "Fortsätt" else "Starta", enabled = !game.busy) {
        game.reveal("pool/sets/${Uri.encode(ticket.setId)}")
    }
}

@Composable
fun Results(game: Game, result: PoolResult) {
    val daily = result.setId.startsWith("daily-")
    val best = game.progress?.best?.setId == result.setId
    LaunchedEffect(result.setId) { game.refreshProgress() }
    Header(if (daily) "Dagens utmaning" else "Resultat", game::back)
    val score = countedScore(result.score)
    val won = result.rank == 1 && result.players > 1 || result.score == result.questions.size
    FeatureRow(Apricot, {
        if (won) Celebration { Owl(it.dp, mood = "cheer") } else Prize(it)
    }) {
        Title(if (best) "Personbästa" else result.category ?: MIXED, 16, style = QuizType.label)
        Title("$score av ${result.questions.size} rätt", 26, style = QuizType.score,
            modifier = Modifier.clearAndSetSemantics { contentDescription = "${result.score} av ${result.questions.size} rätt" })
        Copy("Plats ${result.rank} av ${result.players}  ·  ${seconds(result.timeMs)}", Ink)
        result.percentile?.let { Copy("Du slog ${it.roundToInt()} % av motståndarna.", Ink, size = 15) }
    }
    if (daily) {
        Copy("Du har klarat dagens quiz. Nästa utmaning släpps vid midnatt svensk tid.")
        CTA("Till startsidan", action = game::home)
    }
    CTA(if (game.busy) "Öppnar …" else if (daily) "Spela Mot alla" else "Spela igen",
        enabled = !game.busy) { game.plan(result.category) }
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
private fun RowScope.RegionScore(label: String, tally: Tally) {
    Column(Modifier.weight(1f).clearAndSetSemantics {
        contentDescription = if (tally.answered == 0) "$label, inga svar än" else "$label, ${tally.correct} av ${tally.answered} rätt"
    }, horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(Space.micro)) {
        Title(label, 15, centered = true, style = QuizType.label)
        FitText(if (tally.answered == 0) "–" else "${tally.correct} / ${tally.answered}",
            Modifier.fillMaxWidth().height(32.dp), 23,
            style = QuizType.number)
    }
}

@Composable
fun Profile(game: Game, profile: Profile) {
    Header("Din profil", game::home)
    LaunchedEffect(profile) { game.refreshProgress() }
    val member = if (game.guest) "Gäst" else "Spelare"
    PlayerTicket("$member · Nivå ${Collectibles.level(profile.correct)}", R.drawable.trophy, identity = {
        Title(profile.name, if (compactWidth()) 24 else 28)
        if (profile.answered > 0) Title("${profile.correct} av ${profile.answered} rätt", 16, style = QuizType.label)
    }) {
        if (profile.answered == 0) {
            Copy("Spela din första omgång så ser du vilka ämnen du är bäst på.", Ink,
                size = 15, modifier = Modifier.padding(bottom = Space.micro))
        } else {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                RegionScore("Norden", profile.scopes.local)
                VerticalDivider(Modifier.height(36.dp), color = Ink.copy(alpha = .16f))
                RegionScore("Övriga världen", profile.scopes.global)
            }
        }
    }
    profile.strongest?.let {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            TopicIcon(it, 32)
            Title("Starkast i $it", 18, style = QuizType.action)
        }
    }
    game.progress?.best?.let { record ->
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            GameArt(R.drawable.trophy, 36)
            Column(Modifier.weight(1f)) {
                Title("Personbästa", 18)
                Copy("${record.score} av ${record.questionCount} rätt · ${seconds(record.timeMs)}", size = 15)
            }
        }
    }
    CollectionButton(game, profile.correct)
    ProfileAccount(game)
    Title("Din nivå per ämne", 22, modifier = Modifier.fillMaxWidth())
    profile.weakest?.takeIf { it != profile.strongest }?.let {
        CTA("Öva på $it", enabled = !game.busy) { game.plan(it) }
    }
    Column {
        profile.categories.forEachIndexed { index, row ->
            CategoryRow(row.category, index, profile.categories.lastIndex, enabled = !game.busy,
                action = { game.plan(row.category) }, details = {
                if (row.answered == 0) Copy("Nytt för dig", size = 15)
                else {
                    Copy("${row.correct} av ${row.answered} rätt · ${seconds(row.avgMs)} i snitt", size = 15)
                    Title("Nivå ${row.level} av 10", 15, Accent, style = QuizType.action)
                    Bar(row.skill)
                    row.percentile?.let { Copy("Bättre än ${it.roundToInt()} % av spelarna", size = 14) }
                }
            })
        }
    }
}
