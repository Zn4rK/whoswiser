package com.whoswiser

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.*
import kotlinx.coroutines.delay

private val pillGap = 6.dp
private val nameStyle = QuizType.label.copy(fontSize = 14.sp, lineHeight = 1.2.em)
private fun pillColor(onColor: Boolean) = if (onColor) Color.White else Mist

/** The phone scrolls, so allow every name and the user's chosen font size to wrap freely. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun VoterPills(voters: List<AnswerVoter>, onColor: Boolean = false) {
    FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(pillGap),
        verticalArrangement = Arrangement.spacedBy(Space.micro)) {
        voters.forEach { voter ->
            val fill = if (voter.mine) Accent else pillColor(onColor)
            Text(voter.label, Modifier.background(fill, CircleShape)
                .padding(horizontal = Space.tight, vertical = 3.dp),
                color = if (voter.mine) Color.White else Ink, style = nameStyle)
        }
    }
}

@Composable
internal fun UnansweredVoters(room: Room, shared: Boolean = false) {
    val voters = room.votersFor(null, shared)
    if (voters.isEmpty()) return
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.tight)) {
        Text(txt(R.string.no_answer), color = Muted, style = QuizType.label)
        VoterPills(voters)
    }
}

/** Pack whole pills, not initials or joined strings. One oversized name gets a row of its own. */
internal fun namePages(widths: List<Int>, available: Int, gap: Int, rowsPerPage: Int): List<List<IntRange>> {
    val rows = mutableListOf<IntRange>()
    var start = 0
    var used = 0
    widths.forEachIndexed { index, width ->
        if (index > start && used + gap + width > available) {
            rows += start until index
            start = index
            used = 0
        }
        used += width + if (index == start) 0 else gap
    }
    if (widths.isNotEmpty()) rows += start..widths.lastIndex
    return rows.chunked(rowsPerPage)
}

/** The mirror has a fixed answer grid. Reserve the same height through all pages, and
 * expose everyone at once to screen readers and in the scrollable Allas svar view. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun MirroredNames(names: List<String>, big: Boolean, onColor: Boolean, lobby: Boolean = false) {
    if (names.isEmpty()) return
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val style = nameStyle.copy(color = Ink, fontSize = if (lobby) 17.sp else if (big) 15.sp else 14.sp)
    BoxWithConstraints(Modifier.fillMaxWidth().clearAndSetSemantics {
        contentDescription = names.joinToString(", ")
    }) {
        val width = constraints.maxWidth
        val rowHeight = if (maxHeight < 54.dp) 19.dp else if (big) 25.dp else 23.dp
        val limit = if (maxHeight >= (if (lobby) 56.dp else 110.dp)) 2 else 1
        val widths = remember(names, measurer, style, density) {
            val padding = with(density) { Space.tight.roundToPx() * 2 }
            names.map { name -> measurer.measure(name, style, softWrap = false, maxLines = 1).size.width + padding }
        }
        val pages = remember(widths, width, limit, density) {
            namePages(widths, width, with(density) { pillGap.roundToPx() }, limit)
        }
        var page by remember(pages, names) { mutableIntStateOf(0) }
        if (pages.size > 1) LaunchedEffect(pages, names) {
            while (true) {
                delay(3_000)
                page = (page + 1) % pages.size
            }
        }
        val rows = pages.first().size
        Column(Modifier.padding(top = 2.dp).height(rowHeight * rows + Space.micro * (rows - 1)),
            verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            for (row in pages[page]) {
                Row(Modifier.fillMaxWidth().height(rowHeight),
                    horizontalArrangement = Arrangement.spacedBy(pillGap, if (lobby) Alignment.CenterHorizontally else Alignment.Start)) {
                    for (i in row) {
                        val span = with(density) { minOf(widths[i], width).toDp() }
                        val color = if (lobby) lobbyColor(names[i]) else pillColor(onColor)
                        Box(Modifier.width(span).fillMaxHeight().background(color, CircleShape)
                            .padding(horizontal = Space.tight), contentAlignment = Alignment.Center) {
                            BasicText(names[i], style = style, softWrap = false, maxLines = 1,
                                autoSize = TextAutoSize.StepBased(4.sp, style.fontSize, .5.sp))
                        }
                    }
                }
            }
        }
    }
}
