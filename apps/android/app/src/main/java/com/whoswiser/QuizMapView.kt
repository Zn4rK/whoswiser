package com.whoswiser

import android.annotation.SuppressLint
import android.content.Context
import android.view.MotionEvent
import android.view.ViewGroup
import android.webkit.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

private const val MAP_ORIGIN = "https://whoswiser.com"

/** An isolated public map. The native room connection owns all timing, scoring and submissions. */
@SuppressLint("SetJavaScriptEnabled")
private class QuizMapView(context: Context, private val url: String, val failed: () -> Unit) : WebView(context) {
    private var ready = false
    private var state: String? = null
    var onPin: ((MapPin) -> Unit)? = null

    init {
        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setGeolocationEnabled(false)
        }
        webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
                !request.isForMainFrame || request.url.toString() != url

            override fun onPageFinished(view: WebView, loaded: String) {
                if (loaded != url || view.url != url) return
                ready = true
                render()
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) failed()
            }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame) failed()
            }
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(this, "QuizMap", setOf(url.substringBefore("/map?"))) { view, message, _, main, _ ->
                if (main && view.url == url && ready && message.type == androidx.webkit.WebMessageCompat.TYPE_STRING)
                    message.data?.let(::readPin)?.let { onPin?.invoke(it) }
            }
            loadUrl(url)
        } else failed()
    }

    fun show(payload: String) {
        if (state == payload) return
        state = payload
        render()
    }

    private fun render() {
        val payload = state ?: return
        if (!ready || getUrl() != url) return
        evaluateJavascript("typeof window.setQuizMap === 'function' && (window.setQuizMap($payload), true)") {
            if (ready && it != "true") failed()
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        // Let OpenFreeMap handle drag and pinch instead of scrolling the surrounding quiz.
        if (onPin == null) return false
        parent?.requestDisallowInterceptTouchEvent(event.actionMasked != MotionEvent.ACTION_UP &&
            event.actionMasked != MotionEvent.ACTION_CANCEL)
        return super.onTouchEvent(event)
    }

    fun release() {
        onPin = null
        state = null
        ready = false
        stopLoading()
        destroy()
    }
}

@Composable
internal fun QuizMap(game: Game, page: Screen.Couch, turn: RoomTurn, shared: Boolean, modifier: Modifier) {
    val room = page.room
    val enabled = turn.canAnswer && room.canAnswer && page.pendingPin == null && !game.busy
    val haptic = LocalHapticFeedback.current
    val origin = if (BuildConfig.DEBUG && game.origin in listOf("http://10.0.2.2:8787", "http://127.0.0.1:8787"))
        game.origin else MAP_ORIGIN
    val url = pageLink("$origin/map")
    var failed by remember { mutableStateOf(false) }
    Box(modifier.clip(RoundedCornerShape(ShapeSize.action.dp)), contentAlignment = Alignment.Center) {
        if (failed) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Copy(txt(R.string.map_failed))
                TextButton(onClick = { failed = false }) { Text(txt(R.string.retry)) }
            }
        } else key(url, room.code, room.game, room.index) {
            AndroidView(modifier = Modifier.fillMaxSize(), factory = { QuizMapView(it, url) { failed = true } },
                onRelease = { it.release() }, update = { web ->
                    web.onPin = if (!enabled) null else { pin ->
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        game.dropPin(room, pin)
                    }
                    web.show(page.mapPayload(shared, enabled).toString())
                })
        }
    }
}
