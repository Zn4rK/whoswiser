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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.dp

@Composable
fun Welcome(game: Game) {
    var nick by rememberSaveable { mutableStateOf("") }
    val ready = nick.isNotBlank() && !game.busy
    Spacer(Modifier.height(6.dp))
    Box(Modifier.fillMaxWidth().height(238.dp).arrive(), contentAlignment = Alignment.Center) {
        Box(Modifier.size(224.dp).background(Color(0xFFFFEDB8), CircleShape))
        Box(Modifier.size(206.dp).background(Brush.linearGradient(listOf(Sun, Color(0xFFFFAF45))), CircleShape))
        Twinkle(36, Grape, Modifier.offset(x = (-112).dp, y = (-59).dp))
        Twinkle(17, Coral, Modifier.offset(x = (-122).dp, y = (-25).dp))
        Twinkle(30, Mint, Modifier.offset(x = 111.dp, y = 62.dp))
        Owl(231)
    }
    Wordmark(Modifier.fillMaxWidth().arrive(30).rotate(-2.5f), large = true)
    Copy(if (game.inviteCode.isEmpty()) "Vem i gänget är klokast?" else "Du är inbjuden till en duell!", centered = true, size = 18)
    if (game.hasSession) {
        if (!game.busy) {
            CTA("Anslut igen") { game.resumeSession() }
            ServerSettings(game)
        }
        return
    }
    Spacer(Modifier.height(6.dp))
    OutlinedTextField(nick, { if (it.length <= 16) nick = it }, Modifier.fillMaxWidth(),
        label = { Text("Spelarnamn") }, shape = RoundedCornerShape(18.dp), singleLine = true,
        leadingIcon = { Icon(Icons.Rounded.Person, null) },
        trailingIcon = { Copy("${nick.length}/16", size = 13, modifier = Modifier.padding(end = 14.dp)) },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions { if (ready) game.register(nick) })
    CTA("Börja spela", enabled = ready) { game.register(nick) }
    Copy("Din profil sparas på den här enheten.", size = 14)
    ServerSettings(game)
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
        Wordmark(Modifier.weight(1f).padding(end = 10.dp))
        Row(Modifier.clip(CircleShape).background(Lilac).clickable(onClick = game::profile)
            .padding(start = 16.dp, end = 5.dp, top = 5.dp, bottom = 5.dp),
            horizontalArrangement = Arrangement.spacedBy(9.dp), verticalAlignment = Alignment.CenterVertically) {
            Title("Profil", 15)
            Avatar(game.name)
        }
    }
    BoxWithConstraints(Modifier.fillMaxWidth().arrive(), contentAlignment = Alignment.BottomEnd) {
        val owl = minOf(134.dp, maxWidth * .4f)
        Column(Modifier.fillMaxWidth().padding(top = 17.dp).clip(RoundedCornerShape(28.dp))
            .violetStage().padding(19.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.fillMaxWidth().padding(end = owl - 13.dp).heightIn(min = 90.dp),
                verticalArrangement = Arrangement.spacedBy(7.dp)) {
                Title("Hej, ${game.name}!", 25, Color.White)
                Copy("Vem vill du utmana?", Color.White, size = 16)
            }
            CTA("Ny duell", Sun, action = game::create)
        }
        Twinkle(21, Sun, Modifier.align(Alignment.TopEnd).offset(-owl + 1.dp, 23.dp))
        Twinkle(14, Mint, Modifier.align(Alignment.TopEnd).offset((-9).dp, 95.dp))
        Owl(owl.value.toInt(), Modifier.align(Alignment.TopEnd).offset(x = 2.dp, y = (-7).dp))
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        ModeTile(Emblem.Crown, "Mot alla", "10 frågor", Sun, 45, game::browse)
        ModeTile(Emblem.TV, "Soffquiz", "Spela på tv", Mint, 85) { game.sofa() }
    }
    Tile(Modifier.arrive(115), action = game::join, radius = 19, padding = 16) {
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
        Row(Modifier.fillMaxWidth().background(Lilac, RoundedCornerShape(20.dp)).padding(16.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(13.dp)) {
            Symbol(Emblem.Bolt, 27, Grape, Modifier.rotate(7f))
            Copy("Bjud in en vän eller ange en duellkod så visas er match här.", Ink, size = 15)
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
private fun RowScope.ModeTile(kind: Emblem, label: String, detail: String, tint: Color, stagger: Int, act: () -> Unit) {
    Tile(Modifier.weight(1f).arrive(stagger), tint, act, padding = 15) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Box(Modifier.size(46.dp).background(Color.White.copy(alpha = .46f), CircleShape), Alignment.Center) {
                Symbol(kind, 33, Ink, Modifier.rotate(if (kind == Emblem.TV) 6f else -9f))
            }
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, Modifier.rotate(-37f), tint = Ink)
        }
        Title(label, 22)
        Copy(detail, Ink, size = 15)
    }
}

@Composable
fun Join(game: Game) {
    var code by rememberSaveable { mutableStateOf(game.inviteCode) }
    Header("Gå med", game::back)
    Owl(135)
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
    Avatar(invite.hostName)
    Title("${invite.hostName} utmanar dig!", centered = true)
    Copy(if (invite.joinable) "Sex ronder med tre frågor i varje. Flest rätt vinner!" else "Duellen är stängd.", centered = true)
    CTA("Anta utmaningen", enabled = invite.joinable) { game.accept(invite.code) }
}
