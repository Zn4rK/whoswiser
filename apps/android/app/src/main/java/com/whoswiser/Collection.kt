package com.whoswiser

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CollectionButton(game: Game, correct: Int) {
    var open by rememberSaveable { mutableStateOf(false) }
    val avatarPress = remember { IconPress() }
    Tile(action = { avatarPress.play(); open = true }, padding = Space.item, horizontalPadding = Space.group, radius = ShapeSize.action) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Space.item)) {
            ProfileAvatar(game.avatar, 48, avatarPress)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
                Title(txt(R.string.collection), 18)
                Copy(txt(R.string.next_level, 10 - correct % 10, Collectibles.level(correct) + 1), size = 14)
            }
            RowIndicator()
        }
    }
    if (!open) return
    ModalBottomSheet(
        onDismissRequest = { open = false },
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = CanvasColor,
        dragHandle = null,
    ) {
        Column(Modifier.fillMaxWidth().background(GameBackground)
            .padding(horizontal = pageInset(), vertical = Space.item)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Title(txt(R.string.collection), 26, modifier = Modifier.weight(1f).semantics { heading() })
                TextButton(onClick = { open = false }) { Title(txt(R.string.done), 17, Accent) }
            }
            Column(Modifier.verticalScroll(rememberScrollState()).padding(vertical = Space.item),
                verticalArrangement = Arrangement.spacedBy(Space.section)) {
                Copy(txt(R.string.unlock_hint, correct))
                Title(txt(R.string.my_avatar), 22)
                val press = remember { IconPress() }
                Column(verticalArrangement = Arrangement.spacedBy(Space.item)) {
                    Collectibles.avatars.entries.chunked(3).forEach { choices ->
                        Row(horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                            choices.forEach { (name, threshold) ->
                                Collectible(topicName(name), threshold, correct, selected = game.avatar == name,
                                    select = { press.play(name); game.customize(name, false) }) {
                                    TopicIcon(name, 44, press.progress(name))
                                }
                            }
                            repeat(3 - choices.size) { Spacer(Modifier.weight(1f)) }
                        }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Title(txt(R.string.my_owl), 22, modifier = Modifier.weight(1f))
                    key(game.accessory) { Owl(96.dp, accessory = game.accessory) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
                    Collectibles.accessories.forEach { (id, threshold) ->
                        val label = when (id) { "bloom" -> txt(R.string.flower); "crown" -> txt(R.string.crown); else -> txt(R.string.none) }
                        Collectible(label, threshold, correct, (game.accessory ?: "none") == id,
                            select = { game.customize(id, true) }) { Title(label, 16, centered = true, style = QuizType.action) }
                    }
                }
                Copy(txt(R.string.device_only), size = 14)
            }
        }
    }
}

@Composable
private fun RowScope.Collectible(
    label: String, threshold: Int, correct: Int, selected: Boolean, select: () -> Unit,
    content: @Composable () -> Unit,
) {
    val unlocked = correct >= threshold
    val shape = RoundedCornerShape(ShapeSize.field.dp)
    Column(Modifier.weight(1f).tilePress(if (unlocked) select else null)
        .semantics(mergeDescendants = true) {
            contentDescription = label
            this.selected = selected
            if (!unlocked) {
                disabled()
                stateDescription = txt(R.string.unlock_at, threshold)
            }
        }
        .surfaceFace(if (selected) SelectedTab else Color.White, shape,
            if (selected) BorderStroke(2.dp, Accent) else faceBorder(Color.White))
        .padding(vertical = Space.item),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Space.tight)) {
        content()
        if (!unlocked) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                Icon(Icons.Rounded.Lock, null, tint = Accent, modifier = Modifier.size(13.dp))
                Title(txt(R.string.num_correct, threshold), 14, Accent, centered = true, style = QuizType.action)
            }
        } else if (selected) {
            Icon(Icons.Rounded.Check, null, tint = Accent, modifier = Modifier.size(17.dp))
        } else Spacer(Modifier.height(17.dp))
    }
}
