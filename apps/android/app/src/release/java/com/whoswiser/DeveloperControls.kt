package com.whoswiser

import androidx.compose.runtime.Composable

// Keep test account and server selection UI entirely out of the store bundle.
@Composable
internal fun LocalAccountOption(game: Game) = Unit

@Composable
internal fun ServerSettings(game: Game) = Unit
