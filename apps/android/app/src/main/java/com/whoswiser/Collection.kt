package com.whoswiser

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp

@Composable
internal fun CollectionButton(game: Game, correct: Int) {
    var open by rememberSaveable { mutableStateOf(false) }
    val avatarPress = remember { IconPress() }
    Tile(action = { avatarPress.play(); open = true }, padding = Space.item, horizontalPadding = Space.group, radius = ShapeSize.action) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            ProfileAvatar(game.avatar, 48, avatarPress)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title("Min samling", 18)
                Copy("${10 - correct % 10} rätt till nivå ${Collectibles.level(correct) + 1}", size = 14)
            }
            HomeIcon(HomeSymbol.Arrow, 18)
        }
    }
    if (!open) return
    AlertDialog(
        onDismissRequest = { open = false },
        containerColor = CanvasColor,
        title = { Title("Min samling", 24) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(Space.item)) {
                Copy("Du har $correct rätt i Mot alla och dueller. Spela vidare för att låsa upp fler val.", size = 15)
                Title("Min avatar", 18)
                val press = remember { IconPress() }
                Collectibles.avatars.entries.chunked(3).forEach { choices ->
                    Row(horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                        choices.forEach { (name, threshold) ->
                            Collectible(name, threshold, correct, selected = game.avatar == name,
                                select = { press.play(name); game.customize(name, false) }) {
                                TopicIcon(name, 32, press.progress(name))
                            }
                        }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Title("Min uggla", 18, modifier = Modifier.weight(1f))
                    key(game.accessory) { Owl(84.dp, accessory = game.accessory) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    Collectibles.accessories.forEach { (id, threshold) ->
                        val label = when (id) { "bloom" -> "Blomma"; "crown" -> "Krona"; else -> "Ingen" }
                        Collectible(label, threshold, correct, (game.accessory ?: "none") == id,
                            select = { game.customize(id, true) }) { Title(label, 14, centered = true, style = QuizType.action) }
                    }
                }
                Copy("Dina val syns på den här enheten.", size = 14)
            }
        },
        confirmButton = { TextButton(onClick = { open = false }) { Title("Klar", 17, Accent) } },
    )
}

@Composable
private fun RowScope.Collectible(
    label: String, threshold: Int, correct: Int, selected: Boolean, select: () -> Unit,
    content: @Composable () -> Unit,
) {
    val unlocked = correct >= threshold
    val shape = RoundedCornerShape(ShapeSize.field.dp)
    Column(Modifier.weight(1f).tilePress(select, unlocked)
        .semantics(mergeDescendants = true) {
            contentDescription = label
            this.selected = selected
            if (!unlocked) stateDescription = "Låses upp vid $threshold rätt"
        }
        .background(if (selected) SelectedTab else Mist, shape)
        .then(if (selected) Modifier.border(2.dp, Accent, shape) else Modifier)
        .padding(vertical = Space.tight),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Space.micro)) {
        content()
        if (!unlocked) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                Icon(Icons.Rounded.Lock, null, tint = Ink, modifier = Modifier.size(13.dp))
                Title("$threshold rätt", 13, centered = true)
            }
        } else if (selected) {
            Icon(Icons.Rounded.Check, null, tint = Accent, modifier = Modifier.size(17.dp))
        } else Spacer(Modifier.height(17.dp))
    }
}
