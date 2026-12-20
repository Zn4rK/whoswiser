package com.whoswiser

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.unit.dp

internal enum class HomeSymbol { Play, Friends, Profile, Hash, Arrow, Copy, Chat, Timer, Flag }

/** One 24-unit grid for navigation and actions. Each icon sits inside a labelled target. */
@Composable
internal fun HomeIcon(symbol: HomeSymbol, side: Int, tint: Color = Ink) {
    Canvas(Modifier.size(side.dp)) {
        scale(size.width / 24f, size.height / 24f, Offset.Zero) {
            val stroke = Stroke(width = 1.8f, cap = StrokeCap.Round, join = StrokeJoin.Round)
            val path = Path()
            when (symbol) {
                HomeSymbol.Timer -> {
                    drawCircle(tint, 8.3f, Offset(12f, 13.5f), style = stroke)
                    path.moveTo(9f, 2f)
                    path.lineTo(15f, 2f)
                    path.moveTo(12f, 2f)
                    path.lineTo(12f, 5f)
                    path.moveTo(18f, 7.5f)
                    path.lineTo(20f, 5.5f)
                    path.moveTo(12f, 13.5f)
                    path.lineTo(15f, 10.5f)
                    drawCircle(tint, 1.4f, Offset(12f, 13.5f))
                }
                HomeSymbol.Flag -> {
                    path.moveTo(5f, 21f)
                    path.lineTo(5f, 4f)
                    path.cubicTo(10f, -.6f, 15f, 7.5f, 20f, 3f)
                    path.lineTo(20f, 13f)
                    path.cubicTo(15f, 17.5f, 10f, 9.4f, 5f, 14f)
                }
                HomeSymbol.Play -> {
                    path.moveTo(2.5f, 10.5f)
                    path.quadraticTo(2.5f, 9.5f, 4f, 8f)
                    path.lineTo(10f, 2.8f)
                    path.quadraticTo(12f, 1f, 14f, 2.8f)
                    path.lineTo(20f, 8f)
                    path.quadraticTo(21.5f, 9.5f, 21.5f, 10.5f)
                    path.lineTo(21.5f, 18f)
                    path.quadraticTo(21.5f, 22f, 17.5f, 22f)
                    path.lineTo(6.5f, 22f)
                    path.quadraticTo(2.5f, 22f, 2.5f, 18f)
                    path.close()
                    drawPath(path, tint)
                    drawLine(SelectedTab, Offset(9f, 17f), Offset(15f, 17f), 2f, StrokeCap.Round)
                    return@scale
                }
                HomeSymbol.Friends -> {
                    drawCircle(tint, 4f, Offset(9f, 7f), style = stroke)
                    path.moveTo(1.7f, 20f)
                    path.cubicTo(1.7f, 12f, 16.3f, 12f, 16.3f, 20f)
                    path.moveTo(16.2f, 3.8f)
                    path.cubicTo(20f, 4.2f, 20f, 10f, 16.2f, 10.4f)
                    path.moveTo(17.5f, 14.2f)
                    path.quadraticTo(22f, 15.6f, 22f, 20f)
                }
                HomeSymbol.Profile -> {
                    drawCircle(tint, 4.8f, Offset(12f, 7f), style = stroke)
                    path.moveTo(3.8f, 21f)
                    path.cubicTo(3.8f, 12f, 20.2f, 12f, 20.2f, 21f)
                }
                HomeSymbol.Hash -> {
                    path.moveTo(9.8f, 2f); path.lineTo(6.5f, 22f)
                    path.moveTo(17.5f, 2f); path.lineTo(14.2f, 22f)
                    path.moveTo(3.5f, 8f); path.lineTo(22f, 8f)
                    path.moveTo(2f, 16f); path.lineTo(20.5f, 16f)
                }
                HomeSymbol.Copy -> {
                    drawRoundRect(tint, Offset(8f, 7f), Size(12f, 15f), CornerRadius(3f), style = stroke)
                    path.moveTo(15f, 3f)
                    path.quadraticTo(14.5f, 2f, 13f, 2f)
                    path.lineTo(6f, 2f)
                    path.quadraticTo(3f, 2f, 3f, 5f)
                    path.lineTo(3f, 14f)
                    path.quadraticTo(3f, 16f, 4f, 16f)
                }
                HomeSymbol.Chat -> {
                    path.moveTo(7f, 3f)
                    path.lineTo(16f, 3f)
                    path.quadraticTo(21f, 3f, 21f, 8f)
                    path.lineTo(21f, 13f)
                    path.quadraticTo(21f, 18f, 16f, 18f)
                    path.lineTo(11f, 18f)
                    path.lineTo(5f, 22f)
                    path.lineTo(5f, 17f)
                    path.quadraticTo(2f, 16f, 2f, 13f)
                    path.lineTo(2f, 8f)
                    path.quadraticTo(2f, 3f, 7f, 3f)
                    path.close()
                }
                HomeSymbol.Arrow -> {
                    path.moveTo(6f, 18f); path.lineTo(18f, 6f)
                    path.moveTo(6f, 6f); path.lineTo(18f, 6f); path.lineTo(18f, 18f)
                }
            }
            drawPath(path, tint, style = stroke)
        }
    }
}
