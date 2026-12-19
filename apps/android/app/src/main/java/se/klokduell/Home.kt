package se.klokduell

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
import androidx.compose.ui.unit.dp

@Composable
fun Welcome(game: Game) {
    var nick by rememberSaveable { mutableStateOf("") }
    val ready = nick.isNotBlank() && !game.busy
    Spacer(Modifier.height(6.dp))
    Box(Modifier.fillMaxWidth().height(238.dp), contentAlignment = Alignment.Center) {
        Box(Modifier.size(212.dp).background(Sun, CircleShape))
        Symbol(Emblem.Spark, 36, Sun, Modifier.offset(x = (-124).dp, y = (-58).dp).rotate(14f))
        Symbol(Emblem.Spark, 18, Coral, Modifier.offset(x = (-137).dp, y = (-31).dp))
        Symbol(Emblem.Spark, 30, Mint, Modifier.offset(x = 114.dp, y = 55.dp).rotate(18f))
        Owl(233)
    }
    Title(androidx.compose.ui.res.stringResource(R.string.app_name), 48, centered = true, modifier = Modifier.rotate(-3f))
    Copy(if (game.inviteCode.isEmpty()) "Vem är gängets klokaste uggla?" else "Du är inbjuden till en duell!", centered = true, size = 18)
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
        Title(androidx.compose.ui.res.stringResource(R.string.app_name), 28, Grape, modifier = Modifier.weight(1f))
        Row(Modifier.clip(CircleShape).background(Lilac).clickable(onClick = game::profile)
            .padding(start = 16.dp, end = 5.dp, top = 5.dp, bottom = 5.dp),
            horizontalArrangement = Arrangement.spacedBy(9.dp), verticalAlignment = Alignment.CenterVertically) {
            Title("Profil", 15)
            Avatar(game.name)
        }
    }
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.BottomEnd) {
        Column(Modifier.fillMaxWidth().padding(top = 20.dp).clip(RoundedCornerShape(28.dp))
            .background(Grape).padding(20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Title("Hej, ${game.name}!", 25, Color.White, modifier = Modifier.fillMaxWidth(.65f))
            Copy("Vem vill du utmana?", Color.White, size = 16, modifier = Modifier.fillMaxWidth(.6f))
            Spacer(Modifier.height(10.dp))
            CTA("Ny duell", Sun, action = game::create)
        }
        Symbol(Emblem.Spark, 22, Sun, Modifier.align(Alignment.TopEnd).offset((-136).dp, 30.dp))
        Owl(123, Modifier.align(Alignment.TopEnd).offset(x = 5.dp, y = (-5).dp))
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Tile(Modifier.weight(1f), Sun, game::browse, padding = 16) {
            Symbol(Emblem.Crown, 35, Ink, Modifier.rotate(-10f))
            Title("Mot alla", 22)
            Copy("10 frågor", Ink, size = 15)
        }
        Tile(Modifier.weight(1f), Mint, { game.sofa() }, padding = 16) {
            Symbol(Emblem.TV, 35, Ink, Modifier.rotate(6f))
            Title("Soffquiz", 22)
            Copy("Spela på tv", Ink, size = 15)
        }
    }
    Tile(color = Color.White, action = game::join, radius = 19, padding = 16) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Tag("ABC")
            Title("Ange duellkod", 18, modifier = Modifier.weight(1f))
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = Grape)
        }
    }
    Title("Dina dueller", 23, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
    if (game.duels.isEmpty()) {
        Copy("Starta en duell eller ange en väns kod så dyker matchen upp här.", modifier = Modifier.fillMaxWidth())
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
