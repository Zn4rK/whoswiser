package com.whoswiser

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

@OptIn(ExperimentalTextApi::class)
private val googleSans = FontFamily(Font(R.font.google_sans, FontWeight.Medium,
    variationSettings = FontVariation.Settings(FontVariation.weight(500))))

private val accountPages = listOf(
    R.string.privacy_policy to "https://whoswiser.com/integritet",
    R.string.support to "https://whoswiser.com/support",
)

/** Available before sign-in and even when the provider service is unreachable. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AccountLinks() {
    val browser = LocalUriHandler.current
    var unavailable by remember { mutableStateOf<String?>(null) }
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.tight, Alignment.CenterHorizontally)) {
            accountPages.forEach { (title, url) ->
                TextButton(onClick = {
                    unavailable = try {
                        browser.openUri(pageLink(url))
                        null
                    } catch (_: IllegalArgumentException) {
                        url
                    }
                }) {
                    Text(txt(title), style = QuizType.label, color = Accent)
                }
            }
        }
        unavailable?.let { Copy(txt(R.string.open_browser, it), centered = true, size = 14) }
    }
}

/** Use the providers' own marks, background colors and type treatments inside the common button footprint. */
@Composable
private fun LoginButton(game: Game, provider: String) {
    val google = provider == "google"
    val icon = if (google) R.drawable.google else R.drawable.apple
    val label = if (google) txt(R.string.continue_google) else txt(R.string.continue_apple)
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
                if (slow) Copy(txt(R.string.sign_in_check), centered = true, size = 14)
            }
        }
        providers == null -> {
            Copy(txt(R.string.sign_in_load_error), centered = true, size = 14)
            TextButton(onClick = { scope.launch { game.loadProviders() } }) { Text(txt(R.string.retry)) }
        }
        else -> Copy(txt(R.string.sign_in_off), centered = true, size = 14)
    }
    LocalAccountOption(game)
}

@Composable
internal fun RetryLogin(game: Game) {
    Title(txt(R.string.resume_login), 22, centered = true)
    CTA(txt(R.string.retry), enabled = !game.busy) { game.completeLogin() }
    TextButton(onClick = game::cancelLogin, enabled = !game.busy) { Text(txt(R.string.cancel)) }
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
internal fun EditProfileName(game: Game, page: Screen.PlayerProfile) {
    val current = page.profile.name
    // Saving installs the server's new name, which also dismisses the editor after a rotation.
    var editing by rememberSaveable { mutableStateOf<String?>(null) }
    Button(
        onClick = { editing = current }, enabled = !game.busy,
        colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Accent),
        contentPadding = PaddingValues(horizontal = Space.item, vertical = Space.micro),
    ) {
        Icon(Icons.Rounded.Edit, null, Modifier.size(17.dp))
        Spacer(Modifier.width(Space.tight))
        Text(txt(R.string.change_name), style = QuizType.label)
    }
    if (editing != current) return

    var draft by rememberSaveable(stateSaver = TextFieldValue.Saver) {
        mutableStateOf(TextFieldValue(current, TextRange(0, current.length)))
    }
    var attempted by rememberSaveable { mutableStateOf(false) }
    val focus = remember { FocusRequester() }
    val nick = ProfileName(draft.text)
    val issue = nick.issue ?: page.nameIssue?.takeIf { attempted && !game.busy }
    val close = { if (!game.busy) editing = null }
    AlertDialog(
        onDismissRequest = close,
        title = { Title(txt(R.string.change_name), 24) },
        text = {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(Space.tight)) {
                OutlinedTextField(
                    draft, {
                        if (it.text != draft.text) attempted = false
                        draft = it
                    }, Modifier.fillMaxWidth().focusRequester(focus),
                    enabled = !game.busy, singleLine = true, isError = issue != null,
                    label = { Text(txt(R.string.player_name)) }, shape = RoundedCornerShape(ShapeSize.field.dp),
                    trailingIcon = {
                        if (draft.text.isNotEmpty()) IconButton(enabled = !game.busy, onClick = {
                            draft = TextFieldValue()
                            attempted = false
                            focus.requestFocus()
                        }) { Icon(Icons.Rounded.Close, txt(R.string.clear), Modifier.size(20.dp)) }
                    },
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words,
                        autoCorrectEnabled = false, imeAction = ImeAction.Done),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    Copy(txt(issue ?: R.string.name_hint), if (issue == null) Muted else ErrorText,
                        size = 14, modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite })
                    Copy("${nick.text.length}/$PLAYER_NAME_LIMIT", if (nick.issue != null) ErrorText else Muted, size = 14)
                }
                LaunchedEffect(Unit) { if (!game.busy) focus.requestFocus() }
            }
        },
        dismissButton = { TextButton(enabled = !game.busy, onClick = close) { Text(txt(R.string.cancel)) } },
        confirmButton = {
            Button(enabled = !game.busy && nick.issue == null && nick.text != current, colors = inkButtonColors(), onClick = {
                attempted = true
                game.rename(page, nick)
            }) { Text(txt(if (game.busy) R.string.saving else R.string.save)) }
        },
    )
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
            .semantics { stateDescription = if (open) txt(R.string.expanded) else txt(R.string.collapsed) },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            HomeIcon(HomeSymbol.Profile, 22, Accent)
            Title(if (guest) txt(R.string.guest_account) else txt(R.string.account_settings), 17,
                modifier = Modifier.weight(1f), style = QuizType.action)
            Icon(if (open) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown, null, tint = Ink)
        }
        if (open) Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.item)) {
            when {
                game.retryLogin -> RetryLogin(game)
                guest -> {
                    Copy(txt(R.string.guest_upgrade))
                    ProviderOptions(game)
                }
                else -> {
                    Copy(when (game.provider) {
                        "apple" -> txt(R.string.signed_in_apple)
                        "google" -> txt(R.string.signed_in_google)
                        ReviewAccount.PROVIDER -> txt(R.string.demo_signed_in)
                        else -> txt(R.string.signed_in)
                    })
                }
            }
            if (!game.retryLogin) {
                HorizontalDivider(color = Edge)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                    if (!guest) TextButton(onClick = { confirm = "logout" }, enabled = !game.busy, modifier = Modifier.weight(1f)) { Text(txt(R.string.sign_out)) }
                    TextButton(onClick = { confirm = "delete" }, enabled = !game.busy, modifier = Modifier.weight(1.35f)) {
                        Text(if (guest) txt(R.string.delete_profile) else txt(R.string.delete_account), color = Color(0xFF942134), textAlign = TextAlign.Center)
                    }
                }
            }
            GameplayAudioToggle()
            if (!game.reviewing) ServerSettings(game)
        }
    }
    Tile(padding = Space.item, horizontalPadding = Space.group, radius = ShapeSize.action) {
        AppLanguagePicker()
        QuestionLanguagePicker(game)
    }
    AccountLinks()
    if (confirm != null) {
        val delete = confirm == "delete"
        val close = { confirm = null }
        val label = if (guest) txt(R.string.guest_profile) else txt(R.string.account)
        AlertDialog(
            onDismissRequest = close,
            title = { Title(if (delete) txt(R.string.confirm_delete, label) else txt(R.string.confirm_sign_out), 24) },
            text = { Copy(when {
                delete -> txt(R.string.delete_warning)
                else -> txt(R.string.sign_out_info)
            } + if (game.savedGuest) txt(R.string.restore_guest) else "") },
            dismissButton = { TextButton(onClick = close) { Text(txt(R.string.cancel)) } },
            confirmButton = {
                Button(enabled = !game.busy, colors = ButtonDefaults.buttonColors(
                    containerColor = if (delete || guest) Color(0xFFA02332) else Ink
                ), onClick = {
                    close()
                    game.leaveAccount(delete)
                }) { Text(if (delete) txt(R.string.action_delete) else txt(R.string.sign_out)) }
            },
        )
    }
}

@Composable
internal fun AccountSignIn(game: Game, destination: AfterLogin) {
    LaunchedEffect(game.origin) { game.loadProviders() }
    val friends = destination == AfterLogin.Friends
    val quizzes = destination == AfterLogin.MyQuizzes
    val joining = destination == AfterLogin.JoinDuel || game.inviteCode.isNotEmpty()
    if (friends) TabHeading(txt(R.string.friends))
    else Header(txt(if (quizzes) R.string.my_quizzes else R.string.duel), game::home)
    FeatureRow(if (friends) Lavender else if (quizzes) Pink else Mint, {
        GameArt(when {
            friends -> R.drawable.friends
            quizzes -> R.drawable.sofa
            joining -> R.drawable.code
            else -> R.drawable.duel
        }, it)
    }) {
        Title(txt(when {
            friends -> R.string.account_for_friends
            quizzes -> R.string.quiz_sign_in
            else -> R.string.account_for_duels
        }), 26)
    }
    Tile {
        if (game.retryLogin) RetryLogin(game)
        else {
            Copy(txt(when {
                friends -> R.string.friends_login_prompt
                quizzes -> R.string.quiz_account_prompt
                else -> R.string.duels_login_prompt
            }), size = 17)
            if (joining && game.inviteCode.isNotEmpty()) Title(txt(R.string.invite_code, game.inviteCode), 17, Accent, style = QuizType.label)
            ProviderOptions(game)
        }
    }
    Copy(txt(R.string.play_as_guest_hint), centered = true, size = 15)
    AccountLinks()
}

@Composable
internal fun AccountCollision(game: Game) {
    val dismiss = { game.resolveCollision(false) }
    AlertDialog(
        onDismissRequest = dismiss,
        title = { Title(txt(R.string.account_exists), 23) },
        text = { Copy(txt(R.string.continue_existing), Ink) },
        dismissButton = { TextButton(onClick = dismiss) { Text(txt(R.string.cancel)) } },
        confirmButton = { Button(onClick = { game.resolveCollision(true) }) { Text(txt(R.string.sign_in)) } },
    )
}
