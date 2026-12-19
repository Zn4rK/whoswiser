package com.whoswiser

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.dp

@Composable
fun Welcome(game: Game) {
    var nick by rememberSaveable { mutableStateOf("") }
    val ready = nick.isNotBlank() && !game.busy
    Wordmark(Modifier.fillMaxWidth().padding(top = 14.dp).arrive(), large = true)
    SkyOwl(226.dp, Modifier.arrive(40))
    Tile(Modifier.arrive(65), radius = 30, padding = 19) {
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(14.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Title(when {
                game.inviteCode.isNotEmpty() -> "Du är utmanad!"
                game.hasSession -> "Välkommen tillbaka!"
                else -> "Vad heter du?"
            }, 27, centered = true)
            if (game.hasSession) {
                if (!game.busy) CTA("Anslut igen", Sun) { game.resumeSession() }
            } else {
                OutlinedTextField(nick, { if (it.length <= 16) nick = it }, Modifier.fillMaxWidth(),
                    label = { Text("Spelarnamn") }, shape = RoundedCornerShape(18.dp), singleLine = true,
                    leadingIcon = { Icon(Icons.Rounded.Person, null, tint = Grape) },
                    trailingIcon = { Copy("${nick.length}/16", size = 13, modifier = Modifier.padding(end = 14.dp)) },
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions { if (ready) game.register(nick) })
                CTA("Börja spela", Sun, enabled = ready) { game.register(nick) }
                Copy("Din profil sparas på den här enheten.", centered = true, size = 14)
            }
        }
    }
    if (!game.hasSession || !game.busy) ServerSettings(game)
}

@Composable
fun ServerSettings(game: Game) {
    if (!BuildConfig.DEBUG) return
    var open by remember { mutableStateOf(false) }
    var url by remember { mutableStateOf(game.origin) }
    TextButton(onClick = { url = game.origin; open = true }) {
        Icon(Icons.Rounded.Settings, null, modifier = Modifier.size(16.dp))
        Text("  Byt server")
    }
    if (open) AlertDialog(
        onDismissRequest = { open = false },
        title = { Title("Spelserver", 24) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Copy("Ange en adress som både tv:n och mobilerna når. Varje server har sin egen profil.")
                OutlinedTextField(url, { url = it }, singleLine = true, label = { Text("Adress utan /api") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
            }
        },
        confirmButton = {
            val value = url.trim().trimEnd('/')
            TextButton(onClick = { open = false; game.switchServer(value) }, enabled = validOrigin(value) && !game.busy) {
                Text("Använd")
            }
        },
        dismissButton = { TextButton(onClick = { open = false }) { Text("Avbryt") } },
    )
}

@Composable
fun Home(game: Game) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Wordmark(Modifier.weight(1f).padding(end = 12.dp))
        Row(Modifier.shadow(4.dp, CircleShape, ambientColor = Ink, spotColor = Grape)
            .polishedFace(Color.White, CircleShape).clickable(onClick = game::profile)
            .padding(start = 16.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(9.dp), verticalAlignment = Alignment.CenterVertically) {
            Title("Profil", 15)
            Avatar(game.name)
        }
    }
    BoxWithConstraints(Modifier.fillMaxWidth().arrive()) {
        val owl = minOf(200.dp, maxWidth * .50f)
        val heading = (maxWidth.value * .116f).toInt().coerceIn(29, 43)
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(start = 5.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Hej, ${game.name}!", fontFamily = Nunito, fontWeight = FontWeight.Black,
                    color = Grape, fontSize = 18.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Title("Utmana\nen vän", heading)
            }
            SkyOwl(owl)
        }
    }
    Tile(Modifier.arrive(25), Sun, game::create, radius = 26, padding = 6) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            GameArt(R.drawable.duel, 65, Modifier.rotate(-5f))
            Title("Ny duell", 25, centered = true, modifier = Modifier.weight(1f))
            Forward(37)
        }
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(13.dp)) {
        ModeTile(R.drawable.trophy, "Mot alla", "10 frågor", Apricot, 55, game::browse)
        ModeTile(R.drawable.sofa, "Soffquiz", "Spela på tv", Lagoon, 85) { game.sofa() }
    }
    Tile(Modifier.arrive(115), action = game::join, radius = 21, padding = 13) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Tag("ABC")
            Title("Ange duellkod", 18, modifier = Modifier.weight(1f))
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = Grape)
        }
    }
    val turns = game.duels.count { it.action == "pick" || it.action == "play" }
    Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Title("Dina dueller", 23, modifier = Modifier.weight(1f))
        if (turns > 0) Tag("Din tur · $turns", Ink, Mint)
    }
    if (game.duels.isEmpty()) {
        Tile(padding = 16) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(13.dp)) {
                Symbol(Emblem.Bolt, 27, Grape, Modifier.rotate(7f))
                Copy("Bjud in en vän eller ange en duellkod så visas er match här.", size = 15)
            }
        }
    }
    game.duels.sortedBy { when (it.action) { "done" -> 2; "wait" -> 1; else -> 0 } }.forEach { duel ->
        Tile(action = { game.match(duel.id) }, padding = 14) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Avatar(duel.other ?: "?", Lilac)
                Column(Modifier.weight(1f)) {
                    Title(duel.other ?: "Kod ${duel.code}", 18)
                    val label = when (duel.action) {
                        "wait" -> "Väntar på ${duel.other ?: "en vän"}"
                        "done" -> duel.verdict
                        else -> "Din tur · rond ${duel.round + 1}"
                    }
                    Copy(label, if (duel.action in listOf("pick", "play")) Grape else Muted, size = 14)
                }
                Title(duel.score, 19)
            }
        }
    }
}

@Composable
private fun Forward(size: Int) {
    Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = Ink,
        modifier = Modifier.size(size.dp).background(Color.White.copy(alpha = .63f), CircleShape).padding(5.dp))
}

@Composable
private fun RowScope.ModeTile(art: Int, label: String, detail: String, tint: Color, stagger: Int, act: () -> Unit) {
    Tile(Modifier.weight(1f).arrive(stagger), tint, act, radius = 25, padding = 12) {
        Box(Modifier.fillMaxWidth()) {
            GameArt(art, 80, Modifier.align(Alignment.CenterStart))
            Box(Modifier.align(Alignment.TopEnd)) { Forward(29) }
        }
        Column(Modifier.padding(start = 4.dp, bottom = 2.dp)) {
            Title(label, 22)
            Copy(detail, Ink, size = 15)
        }
    }
}

@Composable
fun Join(game: Game) {
    var code by rememberSaveable { mutableStateOf(game.inviteCode) }
    Header("Gå med", game::back)
    GameArt(R.drawable.duel, 135, Modifier.arrive())
    Title("Har du en kod?", 28)
    Copy("Skriv de fem tecknen som din vän delade med dig.", centered = true)
    OutlinedTextField(code, {
        code = it.substringAfterLast('/').trim().uppercase().filter { c -> c.isLetterOrDigit() }.take(5)
    }, Modifier.fillMaxWidth(), shape = RoundedCornerShape(18.dp), singleLine = true,
        label = { Text("Duellkod") },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { if (code.length == 5) game.lookup(code) })
    CTA("Hitta duell", enabled = code.length == 5) { game.lookup(code) }
}

@Composable
fun Challenge(game: Game, invite: Invite) {
    Header("Inbjudan", game::back)
    GameArt(R.drawable.duel, 144, Modifier.arrive())
    Title("${invite.hostName} utmanar dig!", centered = true)
    Copy(if (invite.joinable) "Sex ronder med tre frågor i varje. Flest rätt vinner!" else "Duellen är stängd.", centered = true)
    CTA("Anta utmaningen", enabled = invite.joinable) { game.accept(invite.code) }
}
