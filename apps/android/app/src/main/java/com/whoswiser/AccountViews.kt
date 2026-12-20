package com.whoswiser

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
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
        Text(label, fontFamily = if (google) googleSans else FontFamily.SansSerif,
            fontWeight = FontWeight.Medium, fontSize = if (google) 15.sp else 16.sp,
            textAlign = TextAlign.Center)
        Spacer(Modifier.width(Space.item))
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
    CTA("Försök igen", Sun, enabled = !game.busy) { game.completeLogin() }
    TextButton(onClick = game::cancelLogin, enabled = !game.busy) { Text("Avbryt") }
}

@Composable
internal fun ProfileAccount(game: Game) {
    val guest = game.guest
    var confirm by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(game.origin, guest) {
        if (guest) game.loadProviders()
    }
    Tile {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(Space.item)) {
            when {
                game.retryLogin -> RetryLogin(game)
                guest -> {
                    Title(if (game.providers?.available == true) "Spara din profil" else "Gästprofil", 22)
                    Copy("Logga in för att spela dueller och spara dina resultat.", centered = true)
                    ProviderOptions(game)
                }
                else -> {
                    Title("Ditt konto", 22)
                    Copy(if (game.provider == "apple") "Inloggad med Apple" else "Inloggad med Google")
                }
            }
            if (!game.retryLogin) {
                HorizontalDivider(color = Edge)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                    if (!guest) TextButton(onClick = { confirm = "logout" }, enabled = !game.busy) { Text("Logga ut") }
                    TextButton(onClick = { confirm = "delete" }, enabled = !game.busy) {
                        Text(if (guest) "Radera profil" else "Radera konto", color = Color(0xFF942134))
                    }
                }
            }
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
                    containerColor = if (delete || guest) Color(0xFFA02332) else Grape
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
    Header(when (destination) {
        AfterLogin.Friends -> "Vänner"
        AfterLogin.CreateDuel -> "Ny duell"
        else -> "Duell"
    }, game::home)
    GameArt(when (destination) {
        AfterLogin.Friends -> R.drawable.friends
        AfterLogin.JoinDuel -> R.drawable.code
        else -> R.drawable.duel
    }, 136, Modifier.arrive())
    Tile {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(Space.group)) {
            if (game.retryLogin) RetryLogin(game)
            else {
                if (friends) {
                    Title("Samla dina vänner", 25, centered = true)
                    Copy("Logga in för att lägga till vänner, chatta och utmana varandra. Dina resultat följer med.", centered = true)
                } else {
                    Title(if (game.inviteCode.isEmpty()) "Redo för en duell?" else "Du är utmanad!", 25, centered = true)
                    if (game.inviteCode.isNotEmpty()) Tag("Duellkod · ${game.inviteCode}")
                    Copy("Du behöver ett konto för att spela dueller. Dina resultat följer med när du sparar gästprofilen.", centered = true)
                }
                ProviderOptions(game)
            }
        }
    }
    TextButton(onClick = game::home, enabled = !game.busy) { Text("Tillbaka till start") }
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
