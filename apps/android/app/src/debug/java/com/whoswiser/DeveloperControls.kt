package com.whoswiser

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp

@Composable
internal fun LocalAccountOption(game: Game) {
    if (game.canTestAccount) TextButton(onClick = game::linkLocalAccount, enabled = !game.busy) {
        Text(txt(R.string.local_link))
    }
}

@Composable
internal fun ServerSettings(game: Game) {
    var open by remember { mutableStateOf(false) }
    var url by remember { mutableStateOf(game.origin) }
    TextButton(onClick = { url = game.origin; open = true }) {
        Icon(Icons.Rounded.Settings, null, modifier = Modifier.size(16.dp))
        Text(txt(R.string.switch_server))
    }
    if (open) AlertDialog(
        onDismissRequest = { open = false },
        title = { Title(txt(R.string.game_server), 24) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(Space.item)) {
                Copy(txt(R.string.enter_address))
                OutlinedTextField(url, { url = it }, singleLine = true, label = { Text(txt(R.string.address)) },
                    shape = RoundedCornerShape(ShapeSize.field.dp),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
            }
        },
        confirmButton = {
            val value = url.trim().trimEnd('/')
            TextButton(onClick = { open = false; game.switchServer(value) }, enabled = validOrigin(value) && !game.busy) {
                Text(txt(R.string.use))
            }
        },
        dismissButton = { TextButton(onClick = { open = false }) { Text(txt(R.string.cancel)) } },
    )
}
