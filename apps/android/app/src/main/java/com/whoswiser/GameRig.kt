package com.whoswiser

import android.animation.ValueAnimator
import android.content.Context
import android.content.res.Resources
import android.graphics.Bitmap
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.opengl.EGL14.*
import android.opengl.EGLConfig
import android.opengl.GLES20.*
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import android.util.LruCache
import android.view.TextureView
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit

/** OWL1 contains one bind mesh and a variable number of joint matrices per pose.
 * The owl has optional index ranges for accessories. The other models use one range. */
internal class RigMesh(data: ByteArray) {
    val bytes = ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN)
    val vertexSize = bytes.getInt(4) * 48
    val body = bytes.getInt(8)
    val crown = bytes.getInt(12)
    val flower = bytes.getInt(16)
    val bones = bytes.getInt(20)
    private val frames = bytes.getInt(24)
    private val length = bytes.getInt(28)
    private val stride = bones * 16
    private val poses: FloatArray
    init {
        require(bytes.getInt(0) == 0x314c574f && bytes.getInt(4) in 1..65535)
        require(bones in 1..16 && length == 36 && frames in setOf(36, 252))
        require(body > 0 && body <= crown && crown <= flower)
        val offset = 32 + vertexSize + ((flower * 2L + 3) and -4L)
        require(offset + frames * stride * 4 == data.size.toLong())
        poses = FloatArray(frames * stride)
        bytes.position(offset.toInt())
        bytes.asFloatBuffer().get(poses)
    }

    fun interpolate(clip: Int, progress: Float, out: FloatArray) {
        val frame = progress.coerceIn(0f, 1f) * (length - 1)
        val index = frame.toInt()
        val a = (clip * length + index) * stride
        val b = if (index == length - 1) a else a + stride
        val t = frame - index
        for (i in 0 until stride) out[i] = poses[a + i] * (1f - t) + poses[b + i] * t
    }

    companion object {
        // A long mixed quiz must not retain every topic in addition to the home models.
        private val meshes by lazy {
            object : LruCache<Int, RigMesh>(5 * 1024 * 1024) {
                override fun sizeOf(key: Int, value: RigMesh) = value.bytes.capacity() + value.poses.size * 4
            }
        }

        fun get(res: Resources, model: Int): RigMesh {
            meshes.get(model)?.let { return it }
            val mesh = RigMesh(res.openRawResource(model).use { it.readBytes() })
            meshes.put(model, mesh)
            return mesh
        }
    }
}

/** One press owns the spin through the last buffer swap. Repeated presses
 * keep the same identity, so Compose never posts another animation to EGL. */
internal class OwlSpin private constructor() {
    @Volatile var finished = false
        private set

    fun finish() { finished = true }

    companion object {
        const val CLIP = 1
        const val DURATION_MS = 1160
        fun request(current: OwlSpin?) = current?.takeUnless { it.finished } ?: OwlSpin()
    }
}

internal data class RigAnimation(
    val clip: Int = 0, val spin: OwlSpin? = null, val hat: String? = null,
    val idle: Boolean = false, val reduced: Boolean = false, val pieceDelayMs: Long? = null,
    val progress: Float? = null,
)

/** An EGL context and its texture belong to one worker, even during rapid detach/reattach. */
private class RigSession(val texture: SurfaceTexture, resources: Resources, model: Int, width: Int, height: Int) {
    private val worker = HandlerThread("GameRig").apply { start() }
    private val loop = Handler(worker.looper)
    private var graphics: RigGL? = null // Only accessed on this worker.
    private var activeSpin: OwlSpin? = null
    @Volatile private var generation = 0L

    init {
        loop.post {
            val renderer = RigGL()
            try {
                renderer.attach(resources, texture, width, height)
                renderer.bind(resources, model)
                graphics = renderer
            } catch (e: Exception) {
                Log.w("GameRig", "Using the still image for model $model", e)
                renderer.close()
            }
        }
    }

    fun resize(width: Int, height: Int) {
        loop.post { graphics?.resize(width, height) }
    }

    // Stopping a gesture and scheduling its next frame must be mutually exclusive.
    // The renderer itself never holds this lock, including during eglSwapBuffers.
    @Synchronized
    private fun stop(): Long {
        generation++
        activeSpin?.finish()
        activeSpin = null
        loop.removeCallbacksAndMessages(this)
        return generation
    }

    @Synchronized
    private fun schedule(frame: Runnable, ticket: Long, at: Long) {
        if (generation == ticket) loop.postAtTime(frame, this, at)
    }

    fun play(spec: RigAnimation?) {
        val ticket = stop()
        if (spec == null) return
        // Topics follow the existing intro clock. A later frame supersedes pending work
        // during EGL startup and the final transform stays resident until the next question.
        spec.progress?.let { progress ->
            schedule(Runnable {
                if (ticket == generation) graphics?.draw(spec.clip, progress, spec.hat)
            }, ticket, SystemClock.uptimeMillis())
            return
        }
        // A resumed or resized surface must not replay a consumed tap.
        val spin = spec.spin?.takeUnless { it.finished }
        activeSpin = spin
        var clip = if (spin != null) OwlSpin.CLIP else spec.clip
        var began = 0L
        var waiting = spec.pieceDelayMs
        val task = object : Runnable {
            override fun run() {
                if (ticket != generation) return
                val device = graphics ?: run { spin?.finish(); return }
                val now = SystemClock.uptimeMillis()
                // Show the actual rest pose while waiting for this piece's turn.
                // No drawing or decoding occurs between gestures.
                val reduced = spec.reduced || !ValueAnimator.areAnimatorsEnabled()
                if (waiting != null || reduced) {
                    if (reduced) spin?.finish()
                    if (!device.draw(clip, 1f, spec.hat) || reduced) return
                    waiting?.let { schedule(this, ticket, now + it) }
                    waiting = null
                    return
                }
                if (began == 0L) began = now
                val length = if (spec.pieceDelayMs != null) 1500 else when (clip) {
                    OwlSpin.CLIP -> OwlSpin.DURATION_MS
                    3 -> 2450
                    6 -> 3500
                    4, 5 -> 1450
                    else -> 1870
                }
                val t = ((now - began) / length.toFloat()).coerceIn(0f,1f)
                val drawn = device.draw(clip, t, spec.hat)
                if (clip == OwlSpin.CLIP && (!drawn || t >= 1f)) spin?.finish()
                if (!drawn) return
                val delay = when {
                    t < 1f && clip == OwlSpin.CLIP -> minOf(16L, began + length - now)
                    t < 1f -> 33L
                    spec.pieceDelayMs != null -> { began = 0; 7000L }
                    spec.idle && clip < 2 -> { clip = 2; began = 0; 4400L }
                    spec.idle && clip == 2 -> { clip = 3; began = 0; 14000L }
                    else -> return
                }
                schedule(this, ticket, now + delay)
            }
        }
        schedule(task, ticket, SystemClock.uptimeMillis())
    }

    fun close() {
        stop()
        // Drop queued initialization and resize work too. An in-flight draw or attach
        // finishes before cleanup on this same thread, without blocking the UI.
        loop.removeCallbacksAndMessages(null)
        loop.post {
            try {
                graphics?.close()
            } finally {
                texture.release()
                worker.quitSafely()
            }
        }
    }
}

internal class RigSurface(context: Context, private val model: Int, private val ready: (Boolean) -> Unit) :
    TextureView(context), TextureView.SurfaceTextureListener {
    private var session: RigSession? = null
    private var announced = false
    private var current: RigAnimation? = null

    init {
        isOpaque = false
        surfaceTextureListener = this
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    fun show(next: RigAnimation?) {
        if (next == current) return
        current = next
        session?.play(next)
    }

    override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
        session = RigSession(texture, resources, model, width, height).also { it.play(current) }
    }

    override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) {
        val currentSession = session?.takeIf { it.texture === texture } ?: return
        currentSession.resize(width, height)
        currentSession.play(current)
    }

    override fun onSurfaceTextureUpdated(texture: SurfaceTexture) {
        if (session?.texture === texture && !announced) { announced = true; ready(true) }
    }

    override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean {
        val old = session?.takeIf { it.texture === texture } ?: return true
        session = null
        old.close()
        announced = false
        ready(false)
        return false
    }
}

/** Render each model's rest pose once for all list rows, including reduced motion.
 * The worker owns a single pbuffer and shader. After a burst of cache misses it
 * releases the GL context and then the thread, keeping only the small bitmaps. */
internal object RigIcons {
    const val SIDE = 144
    const val BUDGET = 3 * 1024 * 1024
    private val cache = object : LruCache<Int, Bitmap>(BUDGET) {
        override fun sizeOf(key: Int, value: Bitmap) = value.allocationByteCount
    }
    private val executor = ScheduledThreadPoolExecutor(1) { task -> Thread(task, "GameRigIcons") }.apply {
        removeOnCancelPolicy = true
        setKeepAliveTime(5, TimeUnit.SECONDS)
        allowCoreThreadTimeOut(true)
    }
    private val worker = executor.asCoroutineDispatcher()
    // Access only on worker. A request can be cancelled by scrolling past a row.
    private var renderer: RigGL? = null
    private var release: ScheduledFuture<*>? = null
    private var retryAt = 0L

    fun cached(model: Int): Bitmap? = cache.get(model)

    private fun close() {
        renderer?.close()
        renderer = null
        release = null
    }

    suspend fun load(res: Resources, model: Int): Bitmap? = withContext(worker) {
        cached(model)?.let { return@withContext it }
        if (SystemClock.elapsedRealtime() < retryAt) return@withContext null
        release?.cancel(false)
        try {
            val gl = renderer ?: RigGL().also {
                renderer = it
                // If this driver cannot allocate a pbuffer, avoid trying once
                // per visible row. A future screen may retry a transient failure.
                retryAt = SystemClock.elapsedRealtime() + 30_000L
                it.attach(res, null, SIDE, SIDE)
                retryAt = 0L
            }
            gl.bind(res, model)
            gl.restPose().also {
                cache.put(model, it)
                release = executor.schedule({ close() }, 2, TimeUnit.SECONDS)
            }
        } catch (e: Exception) {
            close()
            Log.w("GameRig", "Using bundled art for model $model", e)
            null
        }
    }
}

/** Prefer coverage samples over shading every fragment four times. Limit
 * the fallback to small surfaces, including the shared icon pbuffer. */
internal enum class RigSampling(val samples: Int) {
    MSAA4(4), MSAA2(2), SUPERSAMPLE(0), NATIVE(0);

    fun scale(width: Int, height: Int): Int =
        if (this == SUPERSAMPLE && maxOf(width, height) <= 640) 2 else 1

    companion object {
        fun choose(width: Int, height: Int, open: (RigSampling) -> Boolean): RigSampling =
            entries.first { (it != SUPERSAMPLE || it.scale(width, height) > 1) && open(it) }
    }
}

private class RigGL {
    private var display = EGL_NO_DISPLAY
    private var context = EGL_NO_CONTEXT
    private var surface = EGL_NO_SURFACE
    private lateinit var mesh: RigMesh
    private var joints = 0
    private lateinit var pose: FloatArray

    private var window: SurfaceTexture? = null
    private lateinit var sampling: RigSampling
    private var checkSize = false

    // Choose separately for window and offscreen surfaces. A driver may
    // advertise a format that it cannot use with a translucent TextureView.
    private fun connect(mode: RigSampling, width: Int, height: Int): Boolean {
        val request = mode.samples
        val config = arrayOfNulls<EGLConfig>(1)
        val count = IntArray(1)
        val target = if (window == null) EGL_PBUFFER_BIT else EGL_WINDOW_BIT
        val attributes = intArrayOf(EGL_SURFACE_TYPE,target,EGL_RENDERABLE_TYPE,EGL_OPENGL_ES2_BIT,
            EGL_RED_SIZE,8,EGL_GREEN_SIZE,8,EGL_BLUE_SIZE,8,EGL_ALPHA_SIZE,8,EGL_DEPTH_SIZE,16,
            EGL_SAMPLE_BUFFERS,if (request > 0) 1 else 0,EGL_SAMPLES,request,EGL_NONE)
        if (!eglChooseConfig(display, attributes, 0, config, 0, 1, count, 0) || count[0] == 0) return false
        val format = config[0] ?: return false
        // EGL_SAMPLES is a minimum. Don't retry a rejected 4x format at 2x.
        if (!eglGetConfigAttrib(display, format, EGL_SAMPLES, count, 0) || count[0] != request) return false
        val factor = mode.scale(width, height)
        context = eglCreateContext(display, format, EGL_NO_CONTEXT, intArrayOf(EGL_CONTEXT_CLIENT_VERSION,2,EGL_NONE), 0)
        if (context == EGL_NO_CONTEXT) return false
        surface = window?.let {
            it.setDefaultBufferSize(width * factor, height * factor)
            eglCreateWindowSurface(display, format, it, intArrayOf(EGL_NONE), 0)
        } ?: eglCreatePbufferSurface(display, format,
            intArrayOf(EGL_WIDTH, width * factor, EGL_HEIGHT, height * factor, EGL_NONE), 0)
        if (surface != EGL_NO_SURFACE && eglMakeCurrent(display, surface, surface, context)) {
            glGetIntegerv(GL_SAMPLES, count, 0)
            if (count[0] >= request) return true
        }
        disconnect()
        return false
    }

    fun attach(res: Resources, texture: SurfaceTexture?, width: Int, height: Int) {
        display = eglGetDisplay(EGL_DEFAULT_DISPLAY)
        check(eglInitialize(display, null, 0, null, 0))
        window = texture
        sampling = RigSampling.choose(width, height) { connect(it, width, height) }
        if (BuildConfig.DEBUG && Log.isLoggable("GameRig", Log.DEBUG)) {
            Log.d("GameRig", "${if (texture == null) "Icon" else "View"} ${width}x$height $sampling")
        }
        updateViewport()
        val program = glCreateProgram()
        fun shader(type: Int, resource: Int) {
            val code = res.openRawResource(resource).use { it.readBytes().decodeToString() }
            val part = glCreateShader(type)
            glShaderSource(part, code)
            glCompileShader(part)
            glAttachShader(program, part)
            glDeleteShader(part)
        }
        shader(GL_VERTEX_SHADER, R.raw.owl_vert)
        shader(GL_FRAGMENT_SHADER, R.raw.owl_frag)
        glLinkProgram(program)
        val status = IntArray(1)
        glGetProgramiv(program, GL_LINK_STATUS, status, 0)
        check(status[0] == GL_TRUE) { glGetProgramInfoLog(program) }
        glUseProgram(program)
        joints = glGetUniformLocation(program, "joints[0]")
        val buffers = IntArray(2)
        glGenBuffers(2, buffers, 0)
        glBindBuffer(GL_ARRAY_BUFFER, buffers[0])
        glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, buffers[1])
        for ((i, name) in listOf("point", "direction", "pigment").withIndex()) {
            val location = glGetAttribLocation(program, name)
            glEnableVertexAttribArray(location)
            glVertexAttribPointer(location, 4, GL_FLOAT, false, 48, i * 16)
        }
        glEnable(GL_DEPTH_TEST)
        glClearColor(0f,0f,0f,0f)
    }

    fun bind(res: Resources, model: Int) {
        mesh = RigMesh.get(res, model)
        pose = FloatArray(mesh.bones * 16)
        val raw = mesh.bytes.duplicate()
        glBufferData(GL_ARRAY_BUFFER, mesh.vertexSize, raw.position(32), GL_STATIC_DRAW)
        glBufferData(GL_ELEMENT_ARRAY_BUFFER, mesh.flower * 2, raw.position(32 + mesh.vertexSize), GL_STATIC_DRAW)
    }

    fun resize(width: Int, height: Int) {
        val factor = sampling.scale(width, height)
        window?.setDefaultBufferSize(width * factor, height * factor)
        updateViewport()
        // The new buffer may not arrive until the first swap after a resize.
        checkSize = true
    }

    private var viewportWidth = 0
    private var viewportHeight = 0
    private fun updateViewport(): Boolean {
        val size = IntArray(2)
        if (!eglQuerySurface(display, surface, EGL_WIDTH, size, 0) ||
            !eglQuerySurface(display, surface, EGL_HEIGHT, size, 1)) return false
        if (viewportWidth == size[0] && viewportHeight == size[1]) return false
        viewportWidth = size[0]
        viewportHeight = size[1]
        val side = minOf(viewportWidth, viewportHeight)
        glViewport((viewportWidth - side) / 2, (viewportHeight - side) / 2, side, side)
        return true
    }

    fun draw(clip: Int, progress: Float, hat: String?): Boolean {
        render(clip, progress, hat)
        if (!eglSwapBuffers(display, surface)) return false
        if (checkSize) {
            checkSize = false
            // Even a still pose must fill the replacement buffer before resting.
            if (updateViewport()) {
                render(clip, progress, hat)
                return eglSwapBuffers(display, surface)
            }
        }
        return true
    }

    // Allocate these only for the offscreen renderer. The same scratch space
    // handles the whole list and is released with the idle pbuffer.
    private val iconSide get() = RigIcons.SIDE * sampling.scale(RigIcons.SIDE, RigIcons.SIDE)
    private val rgba by lazy { ByteBuffer.allocateDirect(iconSide * iconSide * 4) }
    private val rawImage by lazy { Bitmap.createBitmap(iconSide, iconSide, Bitmap.Config.ARGB_8888) }

    // Read back only on a cache miss. Live gestures always render straight to the display.
    fun restPose(): Bitmap {
        val size = iconSide
        render(0, 1f, null)
        rgba.rewind()
        glReadPixels(0, 0, size, size, GL_RGBA, GL_UNSIGNED_BYTE, rgba)
        check(glGetError() == GL_NO_ERROR)
        rawImage.copyPixelsFromBuffer(rgba)
        // Resolve the fallback and flip GL's bottom-first scanlines in one pass.
        val ratio = RigIcons.SIDE.toFloat() / size
        val flip = Matrix().apply { setScale(ratio, -ratio) }
        return Bitmap.createBitmap(rawImage, 0, 0, size, size, flip, ratio < 1f)
    }

    private fun render(clip: Int, progress: Float, hat: String?) {
        mesh.interpolate(clip, progress, pose)
        glUniformMatrix4fv(joints, mesh.bones, false, pose, 0)
        glClear(GL_COLOR_BUFFER_BIT or GL_DEPTH_BUFFER_BIT)
        glDrawElements(GL_TRIANGLES, if (hat == "crown") mesh.crown else mesh.body, GL_UNSIGNED_SHORT, 0)
        if (hat == "bloom") glDrawElements(GL_TRIANGLES, mesh.flower - mesh.crown, GL_UNSIGNED_SHORT, mesh.crown*2)
    }

    private fun disconnect() {
        eglMakeCurrent(display, EGL_NO_SURFACE, EGL_NO_SURFACE, EGL_NO_CONTEXT)
        if (surface != EGL_NO_SURFACE) eglDestroySurface(display, surface)
        if (context != EGL_NO_CONTEXT) eglDestroyContext(display, context)
        surface = EGL_NO_SURFACE
        context = EGL_NO_CONTEXT
    }

    fun close() {
        if (display == EGL_NO_DISPLAY) return
        disconnect()
        eglReleaseThread()
        eglTerminate(display)
    }
}
