package com.whoswiser

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

@OptIn(ExperimentalTextApi::class)
private val googleSans = FontFamily(Font(R.font.google_sans, FontWeight.Medium,
    variationSettings = FontVariation.Settings(FontVariation.weight(500))))

/** Use the providers' own marks, background colors and type treatments inside the common button footprint. */
@Composable
private fun LoginButton(game: Game, provider: String) {
    val google = provider == "google"
    val icon = if (google) R.drawable.google else R.drawable.apple
    val label = if (google) "Fortsätt med Google" else "Fortsätt med Apple"
    Button(
        enabled = !game.busy,
        onClick = { game.startLogin(provider) },
        modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = if (google) Color.White else Color.Black,
            contentColor = if (google) Color(0xFF1F1F1F) else Color.White,
        ),
        border = if (google) BorderStroke(1.dp, Color(0xFF747775)) else null,
        shape = RoundedCornerShape(ShapeSize.field.dp),
        contentPadding = PaddingValues(horizontal = Space.item, vertical = Space.micro),
    ) {
        Box(Modifier.size(44.dp), contentAlignment = Alignment.Center) {
            Image(painterResource(icon), null, Modifier.size(if (google) 20.dp else 44.dp))
        }
        Text(label, Modifier.weight(1f, fill = false), fontFamily = if (google) googleSans else FontFamily.SansSerif,
            fontWeight = FontWeight.Medium, fontSize = if (google) 15.sp else 16.sp,
            textAlign = TextAlign.Center)
        if (!compactWidth()) Spacer(Modifier.width(Space.item))
    }
}

@Composable
internal fun ProviderOptions(game: Game) {
    val scope = rememberCoroutineScope()
    val providers = game.providers
    when {
        providers?.available == true -> {
            if (providers.google) LoginButton(game, "google")
            if (providers.apple) LoginButton(game, "apple")
        }
        game.checkingProviders -> {
            var slow by remember { mutableStateOf(false) }
            LaunchedEffect(Unit) {
                kotlinx.coroutines.delay(450)
                slow = true
            }
            Box(Modifier.fillMaxWidth().heightIn(min = 20.dp), contentAlignment = Alignment.Center) {
                if (slow) Copy("Kontrollerar inloggningssätt …", centered = true, size = 14)
            }
        }
        providers == null -> {
            Copy("Det gick inte att hämta inloggningssätten.", centered = true, size = 14)
            TextButton(onClick = { scope.launch { game.loadProviders() } }) { Text("Försök igen") }
        }
        else -> Copy("Inloggning är inte tillgänglig just nu.", centered = true, size = 14)
    }
    if (game.canTestAccount) TextButton(onClick = game::linkLocalAccount, enabled = !game.busy) {
        Text("Länka lokalt testkonto")
    }
}

@Composable
internal fun RetryLogin(game: Game) {
    Title("Fortsätt inloggningen", 22, centered = true)
    CTA("Försök igen", enabled = !game.busy) { game.completeLogin() }
    TextButton(onClick = game::cancelLogin, enabled = !game.busy) { Text("Avbryt") }
}

/** Both the invitation and the player's record use the same perforated ticket. */
@Composable
internal fun PlayerTicket(
    label: String, art: Int, identity: @Composable ColumnScope.() -> Unit,
    stub: @Composable () -> Unit,
) {
    val artSize = if (compactWidth()) 64 else 84
    Column(Modifier.fillMaxWidth().featurePanel(Lavender, trailingArt = artSize.dp)
        .padding(horizontal = Space.group, vertical = Space.item),
        verticalArrangement = Arrangement.spacedBy(Space.item)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.item),
            verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title(label, 15, style = QuizType.label)
                identity()
            }
            GameArt(art, artSize)
        }
        Canvas(Modifier.fillMaxWidth().height(2.dp)) {
            drawLine(Ink.copy(alpha = .24f), Offset(1.dp.toPx(), center.y),
                Offset(size.width - 1.dp.toPx(), center.y), strokeWidth = 1.5.dp.toPx(),
                cap = StrokeCap.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 5.dp.toPx())))
        }
        stub()
    }
}

@Composable
internal fun ProfileAccount(game: Game) {
    val guest = game.guest
    var confirm by rememberSaveable { mutableStateOf<String?>(null) }
    var expanded by rememberSaveable(guest) { mutableStateOf(false) }
    val open = expanded || game.retryLogin
    LaunchedEffect(game.origin, guest, open) {
        if (guest && open) game.loadProviders()
    }
    Tile(padding = Space.tight, horizontalPadding = Space.group, radius = ShapeSize.action) {
        Row(Modifier.fillMaxWidth().tilePress({ expanded = !open }, enabled = !game.retryLogin)
            .semantics { stateDescription = if (open) "Öppen" else "Stängd" },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            HomeIcon(HomeSymbol.Profile, 22, Accent)
            Title(if (guest) "Konto och inloggning" else "Kontoinställningar", 17,
                modifier = Modifier.weight(1f), style = QuizType.action)
            Icon(if (open) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown, null, tint = Ink)
        }
        if (open) Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.item)) {
            when {
                game.retryLogin -> RetryLogin(game)
                guest -> {
                    Copy("Logga in för att spela dueller, chatta och behålla dina resultat när du byter mobil.")
                    ProviderOptions(game)
                }
                else -> {
                    Copy(when (game.provider) {
                        "apple" -> "Inloggad med Apple"
                        "google" -> "Inloggad med Google"
                        else -> "Inloggad"
                    })
                }
            }
            if (!game.retryLogin) {
                HorizontalDivider(color = Edge)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                    if (!guest) TextButton(onClick = { confirm = "logout" }, enabled = !game.busy, modifier = Modifier.weight(1f)) { Text("Logga ut") }
                    TextButton(onClick = { confirm = "delete" }, enabled = !game.busy, modifier = Modifier.weight(1.35f)) {
                        Text(if (guest) "Radera profil" else "Radera konto", color = Color(0xFF942134), textAlign = TextAlign.Center)
                    }
                }
            }
            GameplayAudioToggle()
            ServerSettings(game)
        }
    }
    if (confirm != null) {
        val delete = confirm == "delete"
        val close = { confirm = null }
        val label = if (guest) "gästprofilen" else "kontot"
        AlertDialog(
            onDismissRequest = close,
            title = { Title(if (delete) "Radera $label?" else "Logga ut?", 24) },
            text = { Copy(when {
                delete -> "Din profil och dina sparade resultat försvinner permanent. Det går inte att ångra."
                else -> "Du kan logga in igen och fortsätta där du slutade."
            } + if (game.savedGuest) " Du återgår till din tidigare gästprofil." else "") },
            dismissButton = { TextButton(onClick = close) { Text("Avbryt") } },
            confirmButton = {
                Button(enabled = !game.busy, colors = ButtonDefaults.buttonColors(
                    containerColor = if (delete || guest) Color(0xFFA02332) else Ink
                ), onClick = {
                    close()
                    game.leaveAccount(delete)
                }) { Text(if (delete) "Radera" else "Logga ut") }
            },
        )
    }
}

@Composable
internal fun DuelSignIn(game: Game, destination: AfterLogin) {
    LaunchedEffect(game.origin) { game.loadProviders() }
    val friends = destination == AfterLogin.Friends
    val joining = destination == AfterLogin.JoinDuel || game.inviteCode.isNotEmpty()
    if (friends) TabHeading("Vänner") else Header(when (destination) {
        AfterLogin.CreateDuel -> "Ny duell"
        AfterLogin.JoinDuel -> "Duellkod"
        else -> "Duell"
    }, game::home)
    FeatureRow(if (friends) Lavender else Mint, {
        GameArt(when {
            friends -> R.drawable.friends
            joining -> R.drawable.code
            else -> R.drawable.duel
        }, it)
    }) {
        Title(when {
            friends -> "Samla dina vänner"
            joining && game.inviteCode.isEmpty() -> "Har du en kod?"
            game.inviteCode.isEmpty() -> "Redo för en duell?"
            else -> "Du är utmanad!"
        }, 25)
        if (!friends && game.inviteCode.isNotEmpty()) Title("Duellkod · ${game.inviteCode}", 16, style = QuizType.action)
    }
    Tile {
        if (game.retryLogin) RetryLogin(game)
        else {
            Copy(if (friends) "Logga in för att lägga till vänner, chatta och utmana varandra. Dina resultat följer med."
                else "Du behöver ett konto för att spela dueller. Dina resultat följer med när du sparar gästprofilen.", Ink)
            ProviderOptions(game)
        }
    }
    if (!friends) TextButton(onClick = game::home, enabled = !game.busy) { Text("Tillbaka till start") }
}

@Composable
internal fun AccountCollision(game: Game) {
    val dismiss = { game.resolveCollision(false) }
    AlertDialog(
        onDismissRequest = dismiss,
        title = { Title("Du har redan ett konto", 23) },
        text = { Copy("Vill du logga in på det kontot? Din gästprofil sparas separat på telefonen. Du kommer tillbaka till den när du loggar ut.", Ink) },
        dismissButton = { TextButton(onClick = dismiss) { Text("Avbryt") } },
        confirmButton = { Button(onClick = { game.resolveCollision(true) }) { Text("Logga in") } },
    )
}
