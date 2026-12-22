package com.whoswiser

import android.net.Uri
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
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
    Header("Duell", game::home) {
        Tag("Rond ${duel.round + 1} / ${duel.totalRounds}")
    }
    Column(Modifier.fillMaxWidth().featurePanel(Mint).padding(Space.group),
        verticalArrangement = Arrangement.spacedBy(Space.item)) {
        Title(when (duel.action) {
            "wait" -> if (duel.other == null) "Väntar på en vän" else "Väntar på svar"
            "done" -> duel.verdict
            else -> "Din tur"
        }, 22, Ink, centered = true, modifier = Modifier.fillMaxWidth())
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
            val time = SimpleDateFormat("d MMM HH:mm", swedish).format(Date(it))
            Copy("Spela senast $time", Ink, size = 14, centered = true, modifier = Modifier.fillMaxWidth())
        }
    }
    if (duel.status == "open") DuelInvitation(duel, game.origin)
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
            if (duel.forfeited) Copy("Tiden för turen gick ut.")
            else if (duel.scores[0] == duel.scores[1] && duel.winner?.content in listOf("0", "1")) {
                Copy("Lika många rätt. Den snabbaste vann.")
            }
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

@Suppress("DEPRECATION")
@Composable
private fun DuelInvitation(duel: Duel, origin: String) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    var copied by remember(duel.code) { mutableStateOf(false) }
    LaunchedEffect(copied) { if (copied) { delay(2200); copied = false } }
    Tile {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title("Bjud in en vän", 22)
                Row(Modifier.tilePress({ clipboard.setText(AnnotatedString(duel.code)); copied = true })
                    .semantics { contentDescription = if (copied) "Kopierad" else "Kopiera kod ${duel.code}" },
                    horizontalArrangement = Arrangement.spacedBy(Space.tight),
                    verticalAlignment = Alignment.CenterVertically) {
                    FitText(duel.code, Modifier.weight(1f, fill = false).widthIn(max = 108.dp).height(36.dp), 26, Accent, TextAlign.Start, QuizType.code)
                    if (copied) Icon(Icons.Rounded.Check, null, Modifier.size(19.dp), tint = Accent)
                    else HomeIcon(HomeSymbol.Copy, 19, Accent)
                }
            }
            GameArt(R.drawable.code, featureArtSize())
        }
        CTA("Dela inbjudan") {
            context.share("Spela med mig i ${context.getString(R.string.app_name)} Använd duellkod ${duel.code}\n${duelLink(origin, duel.code)}")
        }
        if (duel.action in listOf("pick", "play")) Copy("Du kan börja spela direkt.", size = 15)
    }
    if (BuildConfig.DEBUG && origin.startsWith("http://10.0.2.2")) Copy("Länken fungerar i emulatorn. Byt server i Profil för att spela över wifi.", size = 13)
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
    trailing: @Composable () -> Unit = { RowIndicator() },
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
                    Copy("10 frågor från olika ämnen", Ink)
                    Box(Modifier.fillMaxWidth().height(20.dp)) {
                        pool?.let {
                            FitText(if (it.mixed.setsTotal == 0) "Inte tillgängligt just nu" else it.mixedStatus, Modifier.fillMaxSize(), 14, Ink, TextAlign.Start)
                        }
                    }
                }
            }
            item {
                Row(Modifier.fillMaxWidth().padding(top = Space.panel, bottom = Space.item),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    Title("Välj ämne", 22, modifier = Modifier.weight(1f).semantics { heading() })
                    Text("Klara omgångar", Modifier.weight(1f).padding(end = if (compactWidth()) Space.item else Space.group),
                        textAlign = TextAlign.End, color = Muted, style = QuizType.label)
                }
            }
            itemsIndexed(choices.topics, key = { _, category -> category }) { index, category ->
                CategoryRow(category, index, choices.topics.lastIndex, action = { game.plan(category) },
                    enabled = !game.busy && choices.available(category)) {
                    // A fixed slot avoids a label reflow or shifted tap targets on the first fetch.
                    Box(Modifier.size(48.dp, 32.dp), contentAlignment = Alignment.CenterEnd) {
                        val shelf = choices.shelves[category]
                        when {
                            pool == null -> RowIndicator()
                            shelf == null || shelf.setsTotal == 0 -> Copy("–", modifier = Modifier.semantics {
                                contentDescription = "Inte tillgängligt just nu"
                            })
                            else -> FitText("${shelf.setsPlayed} / ${shelf.setsTotal}",
                                Modifier.fillMaxSize().clearAndSetSemantics {
                                    contentDescription = "${shelf.setsPlayed} av ${shelf.setsTotal} omgångar klara"
                                }, 15, Muted, TextAlign.End, QuizType.label)
                        }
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
    TabHeading("Din profil")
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
