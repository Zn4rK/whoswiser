package com.whoswiser

import android.animation.ValueAnimator
import android.content.Context
import android.content.res.Resources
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
import java.nio.ByteBuffer
import java.nio.ByteOrder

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

internal data class RigAnimation(
    val clip: Int = 0, val trigger: Int = 0, val hat: String? = null,
    val idle: Boolean = false, val reduced: Boolean = false, val pieceDelayMs: Long? = null,
    val progress: Float? = null,
)

/** An EGL context and its texture belong to one worker, even during rapid detach/reattach. */
private class RigSession(val texture: SurfaceTexture, resources: Resources, model: Int, width: Int, height: Int) {
    private val worker = HandlerThread("GameRig").apply { start() }
    private val loop = Handler(worker.looper)
    private var graphics: RigGL? = null // Only accessed on this worker.
    @Volatile private var generation = 0L

    init {
        loop.post {
            val renderer = RigGL()
            try {
                renderer.attach(texture, resources, model)
                renderer.resize(width, height)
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
        var clip = spec.clip
        var began = 0L
        var waiting = spec.pieceDelayMs
        val task = object : Runnable {
            override fun run() {
                if (ticket != generation) return
                val device = graphics ?: return
                val now = SystemClock.uptimeMillis()
                // Show the actual rest pose while waiting for this piece's turn.
                // No drawing or decoding occurs between gestures.
                val reduced = spec.reduced || !ValueAnimator.areAnimatorsEnabled()
                if (waiting != null || reduced) {
                    if (!device.draw(clip, 1f, spec.hat) || reduced) return
                    waiting?.let { schedule(this, ticket, now + it) }
                    waiting = null
                    return
                }
                if (began == 0L) began = now
                val length = if (spec.pieceDelayMs != null) 1500 else when (clip) {
                    3 -> 2450
                    6 -> 3500
                    4, 5 -> 1450
                    else -> 1870
                }
                val t = ((now - began) / length.toFloat()).coerceIn(0f,1f)
                if (!device.draw(clip, t, spec.hat)) return
                val delay = when {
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

private class RigGL {
    private var display = EGL_NO_DISPLAY
    private var context = EGL_NO_CONTEXT
    private var surface = EGL_NO_SURFACE
    private lateinit var mesh: RigMesh
    private var joints = 0
    private lateinit var pose: FloatArray

    fun attach(texture: SurfaceTexture, res: Resources, model: Int) {
        mesh = RigMesh.get(res, model)
        pose = FloatArray(mesh.bones * 16)
        display = eglGetDisplay(EGL_DEFAULT_DISPLAY)
        check(eglInitialize(display, null, 0, null, 0))
        val config = arrayOfNulls<EGLConfig>(1)
        val attributes = intArrayOf(EGL_SURFACE_TYPE,EGL_WINDOW_BIT,EGL_RENDERABLE_TYPE,EGL_OPENGL_ES2_BIT,
            EGL_RED_SIZE,8,EGL_GREEN_SIZE,8,EGL_BLUE_SIZE,8,EGL_ALPHA_SIZE,8,EGL_DEPTH_SIZE,16,EGL_NONE)
        check(eglChooseConfig(display, attributes, 0, config, 0, 1, IntArray(1), 0) && config[0] != null)
        context = eglCreateContext(display, config[0], EGL_NO_CONTEXT, intArrayOf(EGL_CONTEXT_CLIENT_VERSION,2,EGL_NONE), 0)
        surface = eglCreateWindowSurface(display, config[0], texture, intArrayOf(EGL_NONE), 0)
        check(eglMakeCurrent(display, surface, surface, context))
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
        val raw = mesh.bytes.duplicate()
        glBindBuffer(GL_ARRAY_BUFFER, buffers[0])
        glBufferData(GL_ARRAY_BUFFER, mesh.vertexSize, raw.position(32), GL_STATIC_DRAW)
        glBindBuffer(GL_ELEMENT_ARRAY_BUFFER, buffers[1])
        glBufferData(GL_ELEMENT_ARRAY_BUFFER, mesh.flower * 2, raw.position(32 + mesh.vertexSize), GL_STATIC_DRAW)
        for ((i, name) in listOf("point", "direction", "pigment").withIndex()) {
            val location = glGetAttribLocation(program, name)
            glEnableVertexAttribArray(location)
            glVertexAttribPointer(location, 4, GL_FLOAT, false, 48, i * 16)
        }
        glEnable(GL_DEPTH_TEST)
        glClearColor(0f,0f,0f,0f)
    }

    fun resize(width: Int, height: Int) {
        val side = minOf(width, height)
        glViewport((width-side)/2, (height-side)/2, side, side)
    }

    fun draw(clip: Int, progress: Float, hat: String?): Boolean {
        mesh.interpolate(clip, progress, pose)
        glUniformMatrix4fv(joints, mesh.bones, false, pose, 0)
        glClear(GL_COLOR_BUFFER_BIT or GL_DEPTH_BUFFER_BIT)
        glDrawElements(GL_TRIANGLES, if (hat == "crown") mesh.crown else mesh.body, GL_UNSIGNED_SHORT, 0)
        if (hat == "bloom") glDrawElements(GL_TRIANGLES, mesh.flower - mesh.crown, GL_UNSIGNED_SHORT, mesh.crown*2)
        return eglSwapBuffers(display, surface)
    }

    fun close() {
        if (display == EGL_NO_DISPLAY) return
        eglMakeCurrent(display, EGL_NO_SURFACE, EGL_NO_SURFACE, EGL_NO_CONTEXT)
        if (surface != EGL_NO_SURFACE) eglDestroySurface(display, surface)
        if (context != EGL_NO_CONTEXT) eglDestroyContext(display, context)
        eglReleaseThread()
        eglTerminate(display)
    }
}
