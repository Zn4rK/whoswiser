package com.whoswiser

import android.animation.ValueAnimator
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt

@Composable
internal fun countedScore(value: Int): Int {
    if (value <= 0 || !ValueAnimator.areAnimatorsEnabled()) return value
    val count = remember(value) { Animatable(0f) }
    LaunchedEffect(value) {
        count.animateTo(value.toFloat(), tween(760, easing = LinearOutSlowInEasing))
    }
    return count.value.roundToInt()
}

@Composable
internal fun RoomWinner(room: Room, modifier: Modifier = Modifier) {
    val first = room.players.firstOrNull()
    Row(
        modifier.fillMaxWidth().arrive().featurePanel(leadingArt = true).padding(Space.group),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.item),
    ) {
        Box(Modifier.size(82.dp)) {
            Owl(82.dp, mood = "cheer")
            GameArt(R.drawable.trophy, 40, Modifier.align(Alignment.BottomEnd))
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.micro)) {
            Title("Slutresultat", 15, style = QuizType.label)
            Title(room.winnerTitle, 27, modifier = Modifier.semantics { heading() })
            if (first != null) {
                Copy("${countedScore(first.score)} av ${room.total} rätt", Ink,
                    modifier = Modifier.clearAndSetSemantics {
                        contentDescription = "${first.score} av ${room.total} rätt"
                    })
            }
        }
    }
}

@Composable
internal fun ScorePodium(room: Room, modifier: Modifier = Modifier) {
    if (room.players.isEmpty()) return
    val order = if (room.players.size >= 3) listOf(1, 0, 2) else room.players.indices.toList()
    Row(
        modifier.fillMaxWidth().padding(top = Space.group).semantics { isTraversalGroup = true },
        horizontalArrangement = Arrangement.spacedBy(Space.tight), verticalAlignment = Alignment.Bottom,
    ) {
        for (index in order) {
            val player = room.players[index]
            key(player.name) {
                val rank = room.rank(player)
                val color = when (rank) {
                    1 -> Sun
                    2 -> Lavender
                    else -> Color(0xFFFFE6CB)
                }
                val rise = remember { Animatable(if (ValueAnimator.areAnimatorsEnabled()) 0.48f else 1f) }
                LaunchedEffect(Unit) {
                    if (rise.value < 1f) {
                        rise.animateTo(1f, tween(460, delayMillis = (3 - rank) * 90,
                            easing = CubicBezierEasing(0.25f, 0.94f, 0.32f, 1.15f)))
                    }
                }
                Box(Modifier.weight(1f).graphicsLayer {
                    transformOrigin = TransformOrigin(0.5f, 1f)
                    scaleY = rise.value
                }.clearAndSetSemantics {
                    traversalIndex = rank.toFloat()
                    contentDescription = "Plats $rank, ${player.name}, ${player.score} av ${room.total} rätt"
                }) {
                    Column(
                        Modifier.fillMaxWidth().height((136 - 16 * rank).dp)
                            .surfaceFace(color, RoundedCornerShape(ShapeSize.field.dp))
                            .padding(start = Space.micro, end = Space.micro, top = Space.group),
                        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        FitText(player.name, Modifier.fillMaxWidth().height(40.dp), 18, style = QuizType.heading)
                        FitText("${countedScore(player.score)} / ${room.total}",
                            Modifier.fillMaxWidth().height(24.dp), 16, style = QuizType.number)
                    }
                    Box(Modifier.align(Alignment.TopCenter).offset(y = (-16).dp).size(32.dp)
                        .background(Ink, CircleShape), contentAlignment = Alignment.Center) {
                        FitText("$rank", Modifier.size(28.dp), 18, Color.White, style = QuizType.number)
                    }
                }
            }
        }
    }
}

@Composable
internal fun RoomAwards(room: Room, wide: Boolean = false) {
    if (room.phase != "finished" || room.awards.isEmpty()) return
    if (wide) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.tight)) {
            room.awards.forEach { AwardTile(it, Modifier.weight(1f)) }
        }
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(Space.tight)) {
            room.awards.forEach { AwardTile(it) }
        }
    }
}

@Composable
private fun AwardTile(award: RoomAward, modifier: Modifier = Modifier) {
    val fast = award.kind == "fastest"
    Row(modifier.fillMaxWidth().arrive(60).surfaceFace(Color.White, RoundedCornerShape(ShapeSize.action.dp))
        .padding(Space.item).clearAndSetSemantics {
            contentDescription = "${award.title}, ${award.names.joinToString()}, ${award.detail}"
        }, horizontalArrangement = Arrangement.spacedBy(Space.item), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(40.dp).background(if (fast) Butter else Lavender, CircleShape),
            contentAlignment = Alignment.Center) {
            if (fast) {
                Canvas(Modifier.size(22.dp)) {
                    val u = size.width / 22f
                    drawPath(Path().apply {
                        moveTo(13 * u, 0f)
                        lineTo(3 * u, 13 * u)
                        lineTo(10 * u, 13 * u)
                        lineTo(8 * u, 22 * u)
                        lineTo(19 * u, 9 * u)
                        lineTo(12 * u, 9 * u)
                        close()
                    }, Ink)
                }
            } else Symbol(Emblem.Spark, 22, Ink)
        }
        Column(Modifier.weight(1f)) {
            Title(award.title, 15, Muted, style = QuizType.label)
            Title(award.winners, 20)
            Copy(award.detail, size = 14)
        }
    }
}
