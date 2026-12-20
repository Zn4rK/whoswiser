package com.whoswiser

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
import android.view.TextureView
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** The same OWL1 bind mesh and world transforms as Metal and WebGL. No image sequences. */
private class OwlMesh(private val res: Resources) {
    fun raw(id: Int) = res.openRawResource(id).use { it.readBytes() }
    val vert = raw(R.raw.owl_vert).decodeToString()
    val frag = raw(R.raw.owl_frag).decodeToString()
    val bytes = ByteBuffer.wrap(raw(R.raw.owl_bin)).order(ByteOrder.LITTLE_ENDIAN)
    val vertexSize = bytes.getInt(4) * 48
    val body = bytes.getInt(8)
    val crown = bytes.getInt(12)
    val flower = bytes.getInt(16)
    val poses = FloatArray(252 * 256)
    init {
        check(bytes.getInt(0) == 0x314c574f && bytes.getInt(20) == 16 && bytes.getInt(24) == 252)
        bytes.position(32 + vertexSize + (flower * 2 + 3 and -4))
        bytes.asFloatBuffer().get(poses)
    }
    companion object {
        @Volatile private var shared: OwlMesh? = null
        fun get(res: Resources) = shared ?: synchronized(this) { shared ?: OwlMesh(res).also { shared = it } }
    }
}

private data class Gesture(val clip: Int, val repeat: Int, val hat: String?, val idle: Boolean, val reduced: Boolean)

/** An EGL context and its texture belong to one worker, even during rapid detach/reattach. */
private class OwlSession(val texture: SurfaceTexture, resources: Resources, width: Int, height: Int) {
    private val worker = HandlerThread("Owl").apply { start() }
    private val loop = Handler(worker.looper)
    private var graphics: OwlGL? = null // Only accessed on this worker.
    @Volatile private var generation = 0L

    init {
        loop.post {
            val renderer = OwlGL()
            try {
                renderer.attach(texture, resources)
                renderer.resize(width, height)
                graphics = renderer
            } catch (e: RuntimeException) {
                Log.w("Owl", "Using the still mascot", e)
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

    fun play(spec: Gesture?) {
        val ticket = stop()
        if (spec == null) return
        var clip = spec.clip
        var began = 0L
        val task = object : Runnable {
            override fun run() {
                if (ticket != generation) return
                val device = graphics ?: return
                val now = SystemClock.uptimeMillis()
                if (began == 0L) began = now
                val length = when (clip) { 3 -> 2450; 6 -> 3500; 4,5 -> 1450; else -> 1870 }
                val t = if (spec.reduced) 1f else ((now - began) / length.toFloat()).coerceIn(0f,1f)
                if (!device.draw(clip, t, spec.hat)) return
                val delay = when {
                    spec.reduced -> return
                    t < 1f -> 33L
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

internal class OwlSurface(context: Context, private val ready: (Boolean) -> Unit) :
    TextureView(context), TextureView.SurfaceTextureListener {
    private var session: OwlSession? = null
    private var announced = false
    private var current: Gesture? = null

    init {
        isOpaque = false
        surfaceTextureListener = this
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    fun show(clip: Int, trigger: Int, accessory: String?, idle: Boolean, reduced: Boolean, active: Boolean) {
        val next = if (active) Gesture(clip, trigger, accessory, idle, reduced) else null
        if (next == current) return
        current = next
        session?.play(next)
    }

    override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
        session = OwlSession(texture, resources, width, height).also { it.play(current) }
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

private class OwlGL {
    private var display = EGL_NO_DISPLAY
    private var context = EGL_NO_CONTEXT
    private var surface = EGL_NO_SURFACE
    private lateinit var mesh: OwlMesh
    private var joints = 0
    private val pose = FloatArray(256)

    fun attach(texture: SurfaceTexture, res: Resources) {
        mesh = OwlMesh.get(res)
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
        fun shader(type: Int, code: String) {
            val part = glCreateShader(type)
            glShaderSource(part, code)
            glCompileShader(part)
            glAttachShader(program, part)
            glDeleteShader(part)
        }
        shader(GL_VERTEX_SHADER, mesh.vert)
        shader(GL_FRAGMENT_SHADER, mesh.frag)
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
        val frame = progress * 35
        val a = (clip * 36 + frame.toInt()) * 256
        val b = if (frame >= 35) a else a+256
        val t = frame - frame.toInt()
        for (i in pose.indices) pose[i] = mesh.poses[a+i]*(1-t) + mesh.poses[b+i]*t
        glUniformMatrix4fv(joints, 16, false, pose, 0)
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
