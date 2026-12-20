package com.whoswiser

import androidx.compose.runtime.*
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.SerializationException
import java.io.IOException

internal class Conversation(val id: String) {
    var history by mutableStateOf<History?>(null)
    var loadingOlder by mutableStateOf(false)
    var problem by mutableStateOf<String?>(null)
    var draft by mutableStateOf("")
    var readThrough = 0L
    val historyLock = Mutex()
}

internal data class PendingSend(val outgoing: Outgoing, val failure: String? = null)

/** This state exists only in memory and belongs to one signed-in identity. */
internal class Social(
    val viewer: String, private val api: SocialApi, parent: CoroutineScope,
    private val expired: () -> Unit,
) {
    private val scope = CoroutineScope(parent.coroutineContext + SupervisorJob(parent.coroutineContext[Job]))
    private val boardLock = Mutex()
    private val deliveries = mutableStateMapOf<String, PendingSend>()
    var board by mutableStateOf<Friends?>(null)
        private set
    var chat by mutableStateOf<Conversation?>(null)
        private set
    var notice by mutableStateOf<String?>(null)
        private set
    var syncError by mutableStateOf<String?>(null)
        private set
    var offline by mutableStateOf(false)
        private set
    var acting by mutableStateOf(false)
        private set

    fun close() {
        scope.cancel()
        deliveries.clear()
        board = null
        chat = null
        notice = null
        syncError = null
    }

    private fun install(next: Friends) {
        if (!scope.isActive) return
        board = next
        syncError = null
        if (chat?.let { next.friend(it.id) == null || !next.agreed } == true) chat = null
        deliveries.keys.filter { next.friend(it) == null }.forEach { deliveries.remove(it) }
    }

    private fun error(e: Exception): String {
        if (e !is IOException && e !is SerializationException) throw e
        if (scope.isActive && e is ApiError) when (e.code) {
            "unauthorized" -> expired()
            "social_suspended" -> board?.let { install(it.copy(suspended = true, people = emptyList())) }
            "social_rules" -> board?.let { install(it.copy(agreed = false)) }
        }
        return socialError(e)
    }

    // Only while a social surface is visible. Coalesce invalidations and reconnect with backoff.
    suspend fun watch() {
        var failures = 0
        while (scope.isActive && currentCoroutineContext().isActive) {
            var first = true
            val connectedAt = System.nanoTime()
            try {
                api.changes().collect {
                    offline = false
                    refresh(forceChat = first)
                    first = false
                }
            } catch (_: IOException) {
                if (!scope.isActive) return
                offline = true
                if (first && failures == 0) refresh(forceChat = true)
            }
            if (System.nanoTime() - connectedAt >= 30_000_000_000L) failures = 0
            delay(retryDelay(failures++))
        }
    }

    private suspend fun refresh(forceChat: Boolean) {
        if (!scope.isActive) return
        val before = board
        try {
            boardLock.withLock { install(api.overview()) }
        } catch (e: Exception) {
            syncError = error(e)
            return
        }
        val room = chat ?: return
        if (forceChat || before?.friend(room.id) != board?.friend(room.id)) load(room)
    }

    fun retry() { scope.launch { refresh(forceChat = true) } }
    fun dismiss() { notice = null }

    private fun action(success: String, task: suspend () -> Unit) {
        if (acting || board?.suspended != false || !scope.isActive) return
        acting = true
        notice = null
        scope.launch {
            try {
                boardLock.withLock { task() }
                notice = success
            } catch (e: Exception) {
                notice = error(e)
                if (e is ApiError && e.code in listOf("social_conflict", "not_found")) refresh(false)
            } finally {
                acting = false
            }
        }
    }

    fun agree() = action("Du har godkänt spelreglerna.") { install(api.agree()) }

    fun request(input: String, onSent: () -> Unit = {}) {
        val code = friendCode(input) ?: return
        if (board?.agreed != true) return
        action("Vänförfrågan skickad.") {
            install(api.request(code))
            onSent()
        }
    }

    fun change(person: Person, move: String) {
        val current = board ?: return
        if (current.people.none { it.id == person.id && it.relation == person.relation }) return
        if (move == "accept" && !current.agreed) return
        val success = when (move) {
            "accept" -> "Ni är vänner!"
            "decline" -> "Förfrågan avböjd."
            "cancel" -> "Förfrågan återkallad."
            "remove" -> "Vänskapen är borttagen."
            "block" -> "Spelaren är blockerad."
            "unblock" -> "Blockeringen är hävd."
            else -> return
        }
        action(success) { install(api.action(person.id, move)) }
    }

    fun report(person: Person, message: ChatMessage?, reason: String) {
        if (person.id == viewer || (message != null && message.sender != person.id)) return
        action("Tack. Din anmälan har skickats för granskning.") {
            if (!api.report(person.id, message?.id, reason)) throw IOException()
        }
    }

    fun open(id: String): Boolean {
        if (board?.agreed != true || board?.friend(id) == null) return false
        val room = Conversation(id)
        chat = room
        notice = null
        scope.launch { load(room) }
        return true
    }

    fun leaveChat() { chat = null }

    private suspend fun load(room: Conversation, older: Boolean = false) {
        room.historyLock.withLock {
            if (chat !== room) return
            val current = room.history
            val before = if (older) current?.messages?.firstOrNull()?.id ?: return else null
            try {
                val page = api.messages(room.id, before)
                if (chat !== room) return
                room.history = when {
                    current == null -> page
                    older -> current.merge(page.messages, page.more)
                    else -> current.refreshed(page)
                }
                room.problem = null
            } catch (e: Exception) {
                room.problem = error(e)
            }
        }
    }

    fun older(room: Conversation) {
        if (room.loadingOlder || room.history?.more != true || room !== chat) return
        room.loadingOlder = true
        scope.launch {
            try { load(room, older = true) } finally { room.loadingOlder = false }
        }
    }

    // Called with the last incoming message actually visible on the resumed screen.
    suspend fun read(room: Conversation, through: Long) {
        if (room !== chat || through <= room.readThrough) return
        boardLock.withLock {
            val current = board ?: return
            val person = current.friend(room.id) ?: return
            if (room !== chat || person.unread <= 0 || through <= room.readThrough) return
            val messages = room.history?.messages ?: return
            if (messages.none { it.sender == room.id && it.id == through }) return
            try {
                if (!api.read(room.id, through)) throw IOException()
                room.readThrough = through
                if (messages.lastOrNull()?.at == person.at && messages.none { it.sender == room.id && it.id > through }) {
                    install(current.copy(people = current.people.map { if (it.id == room.id) it.copy(unread = 0) else it }))
                }
            } catch (e: Exception) {
                syncError = error(e)
            }
        }
    }

    fun pending(id: String): PendingSend? = deliveries[id]

    fun send(room: Conversation, text: String?) {
        if (deliveries.containsKey(room.id) || (text != null && !text.canSend())) return
        deliver(room, Outgoing(text?.trim()))
    }

    fun retrySend(room: Conversation) {
        val failed = deliveries[room.id]?.takeIf { it.failure != null } ?: return
        deliver(room, failed.outgoing)
    }

    fun discard(room: Conversation) {
        val failed = deliveries[room.id]?.takeIf { it.failure != null } ?: return
        failed.outgoing.text?.let { room.draft = it }
        deliveries.remove(room.id)
    }

    private fun deliver(room: Conversation, outgoing: Outgoing) {
        val id = room.id
        if (room !== chat || board?.agreed != true || board?.friend(id) == null) return
        val pending = PendingSend(outgoing)
        deliveries[id] = pending
        if (outgoing.text != null) room.draft = ""
        scope.launch {
            try {
                val message = api.send(id, outgoing)
                if (deliveries[id] !== pending) return@launch
                deliveries.remove(id)
                val visible = chat?.takeIf { it.id == id } ?: return@launch
                visible.historyLock.withLock {
                    if (chat === visible) {
                        val history = visible.history ?: History(emptyList(), true)
                        visible.history = history.merge(listOf(message))
                    }
                }
            } catch (e: Exception) {
                val reason = error(e)
                if (deliveries[id] === pending) deliveries[id] = pending.copy(failure = reason)
                if (e is ApiError && e.code in listOf("social_conflict", "not_found")) refresh(false)
            }
        }
    }
}
