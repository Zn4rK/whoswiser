package com.whoswiser

import android.app.Application
import android.net.Uri
import android.os.SystemClock
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.*
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.*
import java.io.IOException

sealed interface Screen {
    data object Welcome : Screen
    data class Account(val destination: AfterLogin) : Screen
    data object Home : Screen
    data object Friends : Screen
    data class Chat(val id: String) : Screen
    data object Join : Screen
    data class Challenge(val invite: Invite, val fromChat: Chat? = null) : Screen
    data class Match(val duel: Duel) : Screen
    // Each visit has its own identity so a late reply cannot overwrite a later visit.
    class Browse(initial: Pool?) : Screen {
        var pool by mutableStateOf(initial)
            internal set
        var failed by mutableStateOf(false)
            internal set
    }
    data class Ready(val ticket: Ticket) : Screen
    data class Result(val result: PoolResult, val fromHome: Boolean = false) : Screen
    data class PlayerProfile(val profile: Profile, val nameIssue: Int? = null) : Screen
    data class Couch(
        val room: Room, val deadline: Long?, val pendingChoice: Int? = null,
        val start: Long? = room.question?.let { deadline?.minus(it.timeLimitMs) },
        val hosting: Boolean = true,
        val draftPin: MapPin? = null, val pendingPin: MapPin? = null,
    ) : Screen {
        // A reveal can be the first snapshot after a reconnect. Never replay its entrance.
        val introStart get() = start?.takeIf { room.phase == "question" } ?: 0L

        private fun open(now: Long) = room.canAnswer && start != null && now >= start &&
            deadline != null && now < deadline

        fun accepts(index: Int, now: Long) = open(now) && room.map == null &&
            index in 0..3 && (pendingChoice == null || pendingChoice == index)

        fun accepts(pin: MapPin, now: Long) = open(now) && room.map != null && pin.valid &&
            (pendingPin == null || pendingPin == pin)

        fun canCancel(request: Room) = hosting && request.canCancel && room.canCancel && room.sameTurn(request)
        fun canKick(request: Room, name: String) =
            hosting && room.sameTurn(request) && request.canRemove(name) && room.canRemove(name)

        fun updated(next: Room, now: Long): Couch {
            if (!room.acceptsUpdate(next)) return this
            // Neither a pending answer nor its timer belongs to a later question or game.
            val same = room.sameTurn(next)
            val clock = next.deadline(now)?.let { time ->
                if (same && deadline != null) minOf(time, deadline) else time
            }
            // A new count may shorten the remaining deadline, never shift an ongoing entrance.
            if (!same) return Couch(next, clock, hosting = hosting)
            return copy(room = next, deadline = clock, pendingChoice = pendingChoice.takeIf { next.canAnswer },
                draftPin = draftPin.takeIf { next.canAnswer }, pendingPin = pendingPin.takeIf { next.canAnswer })
        }
    }
    data class Play(
        val route: String, val question: Question, val start: Long, val opponent: String?,
        val choice: Int? = null, val answer: Answer? = null, val report: Report? = null,
        val reportIssue: String? = null,
        val locked: Boolean = false, val pick: CategoryPick? = null, val fromHome: Boolean = false,
    ) : Screen
}

internal fun Screen.canPlan(category: String?) = this is Screen.Browse ||
    (this is Screen.PlayerProfile && profile.categories.any { it.category == category }) ||
    (this is Screen.Result && result.category == category)

class Game(app: Application) : AndroidViewModel(app) {
    // Keep review requests bound to a separate client for its entire lifetime.
    private val regularApi = Api(app)
    private var api by mutableStateOf(regularApi)
    val reviewing get() = api.isReview
    internal val answerRuns = AnswerRuns()
    private var cachedPool: Pool? = null
    private var questionLanguage = QuestionLanguage.current

    // Counts, resume tickets and which sets can be played depend on the language.
    // Keep an active timed question and its answer order intact across a locale change.
    internal fun languageChanged() {
        if (questionLanguage == QuestionLanguage.current) return
        questionLanguage = QuestionLanguage.current
        progressRequest++
        progress = null
        cachedPool = null
        if (screen is Screen.Browse) show(Screen.Browse(null))
    }

    internal var progress by mutableStateOf<PlayerProgress?>(null)
        private set
    internal var progressFailed by mutableStateOf(false)
        private set
    private var progressRequest = 0
    private val cosmetics = app.getSharedPreferences("player-style", Application.MODE_PRIVATE)
    private val styleKey get() = "$origin/$profileId"
    var avatar by mutableStateOf(Collectibles.avatars.keys.first())
        private set
    var accessory by mutableStateOf<String?>(null)
        private set
    val origin get() = api.origin
    var screen by mutableStateOf<Screen>(Screen.Welcome)
        private set
    var name by mutableStateOf("")
        private set
    var duels by mutableStateOf<List<Duel>>(emptyList())
        private set
    var busy by mutableStateOf(false)
        private set
    var advancing by mutableStateOf(false)
        private set
    private var pickTask: Job? = null
    var pendingPick by mutableStateOf<CategoryPick?>(null)
        private set
    var pendingHome by mutableStateOf<HomeAction?>(null)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    var disconnected by mutableStateOf(false)
        private set

    var inviteCode by mutableStateOf("")
        private set
    internal var sofaPrompt by mutableStateOf<String?>(null)
        private set
    private var seats by mutableStateOf<GuestSeats?>(null)
    internal val lastGuestRoom get() = seats?.recent?.code
    internal val lastHostRoom get() = api.room
    internal fun guestName(code: String) = seats?.get(code)?.name

    internal fun chooseSofa() { if (!busy) sofaPrompt = "" }
    internal fun dismissSofa() { if (!busy) sofaPrompt = null }
    val hasSession get() = api.token != null
    val savedGuest get() = api.hasGuest
    val guest get() = !provider.isPlayerAccount()
    internal val canUseDemo get() = sessionReady && screen == Screen.Welcome && profileId == null &&
        !awaitingName && !retryLogin && !browserOpen && browserUrl == null && api.canReview
    internal var social by mutableStateOf<Social?>(null)
        private set

    var provider by mutableStateOf<String?>(null)
        private set
    internal var providers by mutableStateOf<Providers?>(null)
        private set
    var checkingProviders by mutableStateOf(false)
        private set
    var awaitingName by mutableStateOf(false)
        private set
    var sessionReady by mutableStateOf(false)
        private set
    var retryLogin by mutableStateOf(false)
        private set
    var browserUrl by mutableStateOf<String?>(null)
        private set
    var existingAccount by mutableStateOf<String?>(null)
        private set
    private var browserOpen = false
    private var opened = false
    internal var profileId: String? = null
        private set

    /** Custom Tabs can return to this ViewModel or launch a completely fresh process. */
    fun open(uri: Uri?) {
        // App links and OAuth callbacks belong to the regular account flow.
        if (reviewing) return
        val result = uri?.let { parseBrowserResult(it.toString()) }
        val invite = uri?.takeIf { it.isHierarchical }?.let { inviteCodeFrom(it.scheme, it.host, it.pathSegments) }
        uri?.let { roomDeepLink(it.toString()) }?.let { code ->
            // Prefill only. Keep an active quiz on screen until the player confirms.
            if ((screen as? Screen.Couch)?.room?.code != code) {
                if (name.isEmpty()) inviteCode = ""
                sofaPrompt = code
            }
        }
        if (!opened) {
            opened = true
            if (invite != null) receiveInvite(invite)
            resumeSession(result)
        } else if (result != null && api.pending?.matches(result, System.currentTimeMillis()) == true) {
            browserOpen = false
            perform { acceptBrowserResult(result) }
        } else if (invite != null) {
            receiveInvite(invite)
        }
    }

    private fun resetPlayer() {
        answerRuns.clear()
        social?.close()
        social = null
        roomConnection = null
        seats = null
        sofaPrompt = null
        if (reviewing) {
            inviteCode = ""
            api = regularApi
        }
        avatar = Collectibles.avatars.keys.first()
        accessory = null
        cachedPool = null
        name = ""
        provider = null
        profileId = null
        progress = null
        progressFailed = false
        progressRequest++
        duels = emptyList()
        awaitingName = false
        retryLogin = false
        browserOpen = false
        browserUrl = null
        existingAccount = null
        show(Screen.Welcome)
    }

    internal suspend fun languages() = api.languages()

    suspend fun loadProviders() {
        if (reviewing || checkingProviders) return
        val origin = api.origin
        checkingProviders = true
        try {
            val result = api.providers()
            if (origin == api.origin) providers = result
        } catch (_: IOException) {
            providers = null
        } catch (_: SerializationException) {
            providers = null
        } finally {
            checkingProviders = false
        }
    }

    fun receiveInvite(input: String) {
        if (reviewing) return
        val code = input.uppercase()
        if (!code.matches(invitationCode)) return
        sofaPrompt = null
        inviteCode = code
        if (!busy && name.isNotEmpty()) {
            join()
            if (screen == Screen.Join) lookup(code)
        }
    }

    fun dismissInvite() {
        if (!busy && screen == Screen.Welcome) inviteCode = ""
    }

    internal fun resumeSession(result: BrowserResult? = null) = perform {
        if (reviewing) return@perform
        sessionReady = false
        api.restore()
        sessionReady = true
        val login = api.pending
        if (login != null) {
            val fresh = login.alive(System.currentTimeMillis()) && (!login.linking || hasSession)
            if (fresh && (result?.state == login.state || login.code != null)) {
                if (inviteCode.isEmpty()) inviteCode = login.invite
                if (login.code != null) {
                    if (login.needsName) awaitingName = true
                    else finishLogin(login)
                } else acceptBrowserResult(requireNotNull(result))
                if (name.isNotEmpty() || awaitingName || retryLogin) return@perform
            } else api.saveLogin(null)
        }
        if (hasSession) enter(api.call("me"))
    }

    internal fun signInDemo(username: String, password: String) = perform {
        if (!canUseDemo || username.isBlank() || password.isEmpty()) throw ApiError("demo_failed")
        val review = ReviewAccount.signIn(username, password)
        currentCoroutineContext().ensureActive()
        if (!canUseDemo) throw ApiError("demo_failed")
        // Discard any production invitation, including links received during sign-in.
        inviteCode = ""
        sofaPrompt = null
        api = Api(getApplication(), review)
        enter(review.user)
    }

    private suspend fun enter(user: User, destination: AfterLogin = AfterLogin.Home) {
        if (reviewing != (user.provider == ReviewAccount.PROVIDER)) throw ApiError("auth_failed")
        if (profileId != user.id) {
            // A damaged room record must not prevent login or affect other game modes.
            seats = try { api.seats(user.id) } catch (_: IOException) { null }
            answerRuns.clear()
            cachedPool = null
            progress = null
            duels = emptyList()
            progressFailed = false
            progressRequest++
        }
        profileId = user.id
        avatar = (if (reviewing) null else cosmetics.getString("$styleKey/avatar", null))
            ?.takeIf { it in Collectibles.avatars } ?: Collectibles.avatars.keys.first()
        accessory = if (reviewing) null else cosmetics.getString("$styleKey/hat", null)
            ?.takeIf { it in Collectibles.accessories }
        name = user.name
        provider = user.provider
        social?.close()
        val client = api
        social = if (guest) null else Social(
            user.id, SocialApi(client.origin, requireNotNull(client.token)), viewModelScope
        ) {
            if (client === api && profileId == user.id && !busy) perform { throw ApiError("unauthorized") }
        }
        show(user.nextScreen(inviteCode, destination))
        if (guest) {
            duels = emptyList()
        } else if (inviteCode.isNotEmpty()) {
            // Show who sent the link after sign-in. Joining still requires an explicit acceptance.
            previewInvite(inviteCode)
        } else if (destination == AfterLogin.CreateDuel) {
            show(Screen.Match(api.call("duels", emptyBody)))
        } else if (destination == AfterLogin.MyQuizzes) {
            openQuizzes()
        }
    }

    private fun show(next: Screen) {
        disconnected = false
        if (next !is Screen.Couch || !next.hosting || next.room.phase != "lobby" || !onTurn(next.room))
            quizLibrary = null
        if (screen is Screen.Chat && next !is Screen.Chat) social?.leaveChat()
        screen = next
    }

    fun clearError() { error = null }

    private fun perform(homeAction: HomeAction? = null, action: suspend () -> Unit) {
        if (busy) return
        busy = true
        pendingHome = homeAction
        clearError()
        viewModelScope.launch {
            try {
                action()
            } catch (e: ApiError) {
                ensureActive()
                if (e.code == "unauthorized") {
                    val wasDemo = reviewing
                    resetPlayer()
                    try {
                        if (!wasDemo) api.replaceSession(null)
                    } catch (_: IOException) {
                        error = ApiError("credential_store").message
                        return@launch
                    }
                }
                error = e.message
            } catch (_: IOException) {
                ensureActive()
                error = txt(R.string.connection_failed)
            } catch (_: SerializationException) {
                ensureActive()
                error = txt(R.string.invalid_response)
            } finally {
                // A dismissed request may finish after a new pick started.
                if (isActive) {
                    pendingPick = null
                    pickTask = null
                    pendingHome = null
                    busy = false
                }
            }
        }
    }

    fun switchServer(url: String) {
        if (busy || reviewing) return
        api.configure(url)
        resetPlayer()
        providers = null
        clearError()
        resumeSession()
    }

    fun register(nick: String) = perform {
        if (reviewing) return@perform
        val session = api.call<Session>("users", buildJsonObject { put("name", nick.trim()) })
        if (session.user.provider != null) throw ApiError("auth_failed")
        api.replaceSession(session.token)
        enter(session.user)
    }

    internal val canTestAccount get() = BuildConfig.DEBUG && guest && hasSession && localTestOrigin(api.origin)

    internal fun linkLocalAccount() = perform {
        if (!BuildConfig.DEBUG || !canTestAccount) return@perform
        val destination = (screen as? Screen.Account)?.destination ?: AfterLogin.Home
        val session = api.call<Session>("auth/test-account", emptyBody)
        if (session.user.id != profileId || !session.user.provider.isLoginProvider()) throw ApiError("auth_failed")
        api.replaceSession(session.token, keepRoom = true)
        enter(session.user, destination)
    }

    internal fun startLogin(provider: String, switch: Boolean = false) = perform {
        if (reviewing) return@perform
        // A previously verified collision can be restored before the provider list has loaded.
        if (!provider.isLoginProvider() || (!switch && providers?.supports(provider) != true)) throw ApiError("auth_unavailable")
        val linking = hasSession && !switch
        if (linking && (profileId == null || this.provider != null)) throw ApiError("auth_failed")
        val destination = (screen as? Screen.Account)?.destination ?: AfterLogin.Home
        val verifier = newVerifier()
        val result = api.loginRequest<BrowserStart>("start", startRequest(provider, verifier, linking), linking)
        if (!result.validFor(api.origin)) throw ApiError("auth_failed")
        api.saveLogin(PendingLogin(result.state, verifier, provider, linking, inviteCode, System.currentTimeMillis(),
            destination = destination))
        browserUrl = result.url
    }

    fun resolveCollision(switch: Boolean) {
        val choice = existingAccount ?: return
        existingAccount = null
        if (switch) startLogin(choice, switch = true)
    }

    fun browserStarted() {
        browserUrl = null
        browserOpen = true
    }

    fun browserReturned(unavailable: Boolean = false) {
        if (!browserOpen) return
        browserOpen = false
        cancelLogin()
        if (unavailable) error = txt(R.string.browser_missing)
    }

    private suspend fun acceptBrowserResult(result: BrowserResult) {
        val login = api.pending ?: return
        if (!login.matches(result, System.currentTimeMillis())) return
        if (result.code == null) {
            api.saveLogin(null)
            if (result.error != "cancelled") error = ApiError("auth_failed").message
            return
        }
        val verified = login.copy(code = result.code)
        api.saveLogin(verified)
        finishLogin(verified)
    }

    fun completeLogin(name: String? = null) = perform {
        val login = api.pending ?: throw ApiError("auth_failed")
        finishLogin(login, name)
    }

    private suspend fun finishLogin(login: PendingLogin, nickname: String? = null) {
        val user = try {
            if (!login.alive(System.currentTimeMillis()) || (login.linking && !hasSession) || login.code == null) {
                throw ApiError("auth_failed")
            }
            val result = api.loginRequest<AuthReply>("finish", login.finishRequest(nickname), login.linking)
            if (result.nameRequired && !hasSession && result.token == null && result.user == null) {
                api.saveLogin(login.copy(needsName = true))
                awaitingName = true
                retryLogin = false
                return
            }
            val session = result.session(login.provider)
            if (login.linking && profileId != null && session.user.id != profileId) throw ApiError("auth_failed")
            api.replaceSession(session.token, keepRoom = login.linking, saveGuest = !login.linking && hasSession)
            retryLogin = false
            awaitingName = false
            session.user
        } catch (e: ApiError) {
            if (e.code == "bad_request" && awaitingName) throw e
            api.saveLogin(null)
            retryLogin = false
            awaitingName = false
            if (login.linking && e.code == "account_exists") {
                if (name.isEmpty()) enter(api.call("me"), login.destination)
                existingAccount = login.provider
                return
            }
            throw e
        } catch (e: IOException) {
            // Retry the same one-time exchange after a dropped connection, never replay a different login.
            retryLogin = api.pending?.code != null && !awaitingName
            throw e
        }
        // Loading or creating a duel can fail independently of an already committed sign-in.
        enter(user, login.destination)
    }

    fun cancelLogin() = perform {
        if (reviewing) return@perform
        api.saveLogin(null)
        retryLogin = false
        awaitingName = false
        if (hasSession && name.isEmpty()) enter(api.call("me"))
    }

    fun leaveAccount(delete: Boolean) = perform {
        val result = api.call<Acknowledgement>(if (delete) "auth/delete" else "auth/logout", emptyBody)
        if (!result.ok) throw ApiError("auth_failed")
        if (!reviewing) {
            if (delete) {
                cosmetics.edit().remove("$styleKey/avatar").remove("$styleKey/hat").apply()
                profileId?.let(api::clearSeats)
            }
            api.replaceSession(null)
        }
        inviteCode = ""
        resetPlayer()
        if (hasSession) enter(api.call("me"))
    }

    fun home() {
        if (busy) return
        if (retryLogin) cancelLogin()
        inviteCode = ""
        show(Screen.Home)
    }

    fun back() {
        pendingPick?.let { return dismissPick(it) }
        if (busy) return
        when (val page = screen) {
            is Screen.Chat -> friends()
            is Screen.Play -> when {
                page.route.startsWith("duels/") -> match(page.route.substringAfter('/'))
                page.fromHome -> home()
                else -> browse()
            }
            is Screen.Result -> if (page.fromHome) home() else browse()
            is Screen.Ready -> browse()
            is Screen.Challenge -> {
                val chat = page.fromChat
                if (chat == null) show(Screen.Join)
                else if (social?.open(chat.id) == true) show(chat)
                else friends()
            }
            else -> home()
        }
    }

    fun profile() = perform(HomeAction.Profile) {
        val profile = api.call<Profile>("profile")
        name = profile.name
        show(Screen.PlayerProfile(profile))
    }

    internal fun rename(page: Screen.PlayerProfile, input: ProfileName) = perform {
        if (reviewing || screen !== page) return@perform
        val body = input.request(page.profile.name) ?: return@perform
        val id = profileId ?: return@perform
        val client = api
        val token = client.token ?: return@perform
        fun current() = client === api && token == client.token && id == profileId && screen === page
        try {
            val user = client.call<User>("profile", body)
            if (!current()) return@perform
            // A rename updates only the visible name. Keep the session, room, friends and progress intact.
            val profile = page.profile.renamed(user, id, provider)
            name = profile.name
            screen = Screen.PlayerProfile(profile)
        } catch (e: IOException) {
            if (!current()) return@perform
            if (e is ApiError && e.code == "unauthorized") throw e
            screen = page.copy(nameIssue = nameError((e as? ApiError)?.code))
        } catch (_: SerializationException) {
            if (current()) screen = page.copy(nameIssue = R.string.invalid_response)
        }
    }

    fun friends() {
        if (busy) return
        show(if (guest) Screen.Account(AfterLogin.Friends) else Screen.Friends)
    }

    internal fun chat(id: String) {
        if (!busy && !guest && social?.open(id) == true) show(Screen.Chat(id))
    }
    private fun canDuel(destination: AfterLogin): Boolean {
        if (guest) show(Screen.Account(destination))
        return !guest
    }

    fun join() { if (!busy && canDuel(AfterLogin.JoinDuel)) show(Screen.Join) }
    fun lookup(code: String) = perform { previewInvite(code) }
    private suspend fun previewInvite(code: String) {
        if (!canDuel(AfterLogin.JoinDuel) || !invitationCode.matches(code)) return
        val invite = api.call<Invite>("invites/${Uri.encode(code)}")
        if (invite.yours) show(Screen.Match(api.call("duels/${invite.duelId}")))
        else show(Screen.Challenge(invite, screen as? Screen.Chat))
    }
    fun accept(code: String) = perform {
        if (!canDuel(AfterLogin.JoinDuel) || (screen as? Screen.Challenge)?.invite?.code != code) return@perform
        show(Screen.Match(api.call("invites/$code/join", emptyBody)))
    }
    fun create() = perform(HomeAction.Duel) {
        if (canDuel(AfterLogin.CreateDuel)) show(Screen.Match(api.call("duels", emptyBody)))
    }
    fun match(id: String) = perform {
        if (canDuel(AfterLogin.Home)) show(Screen.Match(api.call("duels/$id")))
    }
    fun rematch(d: Duel) = perform {
        if (!canDuel(AfterLogin.Home)) return@perform
        show(Screen.Match(if (d.rematchId != null) api.call("duels/${d.rematchId}")
            else api.call("duels/${d.id}/rematch", emptyBody)))
    }
    private suspend fun beginPick(category: String) {
        pickTask = currentCoroutineContext().job
        pendingPick = CategoryPick(category, SystemClock.elapsedRealtime())
    }

    fun dismissPick(pick: CategoryPick) {
        if (pendingPick !== pick) return
        // Stop waiting locally. A committed server question still keeps its original start time.
        pickTask?.cancel()
        pickTask = null
        pendingPick = null
        busy = false
    }

    fun pick(id: String, category: String) = perform {
        val current = (screen as? Screen.Match)?.duel ?: return@perform
        if (current.id != id || current.action != "pick" || category !in current.categoryChoices) return@perform
        if (!canDuel(AfterLogin.Home)) return@perform
        beginPick(category)
        val duel = api.call<Duel>("duels/$id/category", openRequest(category))
        if (duel.action != "play") return@perform show(Screen.Match(duel))
        // Only a successful explicit pick starts a round. Passive refresh never opens a timed question.
        try {
            openQuestion("duels/$id", duel.other, duel.question)
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            currentCoroutineContext().ensureActive()
            show(Screen.Match(duel)) // Resume at the existing "Spela fråga" button on a dropped reveal.
            throw e
        }
    }

    internal fun customize(choice: String, hat: Boolean) {
        val current = (screen as? Screen.PlayerProfile)?.profile ?: return
        val options = if (hat) Collectibles.accessories else Collectibles.avatars
        if (!Collectibles.available(options, choice, current.correct)) return
        if (hat) {
            accessory = choice.takeUnless { it == "none" }
            if (!reviewing) cosmetics.edit().putString("$styleKey/hat", accessory).apply()
        } else {
            avatar = choice
            if (!reviewing) cosmetics.edit().putString("$styleKey/avatar", choice).apply()
        }
    }

    suspend fun refreshProgress() {
        val id = profileId ?: return
        val request = ++progressRequest
        progressFailed = false
        try {
            val next = api.call<PlayerProgress>("progress")
            currentCoroutineContext().ensureActive()
            if (request == progressRequest && id == profileId) progress = next
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            if (request != progressRequest || profileId != id) return
            progressFailed = true
            if (e is ApiError && e.code == "unauthorized" && !busy) perform { throw e }
        }
    }

    internal fun openTicket(ticket: Ticket) = perform {
        val snapshot = progress ?: return@perform
        if (screen != Screen.Home || ticket != snapshot.resume && ticket != snapshot.daily.ticket) return@perform
        val route = "pool/sets/${Uri.encode(ticket.setId)}"
        if (ticket == snapshot.daily.ticket && snapshot.daily.completed) {
            show(Screen.Result(api.call("$route/result"), fromHome = true))
        } else {
            beginPick(ticket.category ?: MIXED)
            try {
                openQuestion(route, null, fromHome = true)
            } catch (e: ApiError) {
                if (e.code == "not_found") viewModelScope.launch { refreshProgress() }
                throw e
            }
        }
    }

    fun browse() {
        if (!busy) show(Screen.Browse(cachedPool))
    }

    suspend fun refreshPool(page: Screen.Browse) {
        if (screen !== page) return
        val result = try {
            api.call<Pool>("pool")
        } catch (e: ApiError) {
            if (e.code == "unauthorized" && screen === page && !busy) {
                perform { throw e }
                return
            }
            null
        } catch (_: IOException) {
            null
        } catch (_: SerializationException) {
            null
        }
        if (screen !== page) return
        if (result != null) {
            cachedPool = result
            page.pool = result
        }
        page.failed = result == null
    }
    fun plan(category: String?) = perform {
        if (!screen.canPlan(category)) return@perform
        beginPick(category ?: MIXED)
        val plan = api.call<Plan>("pool/next", openRequest(category))
        val ticket = plan.ticket
        if (ticket == null) {
            error = txt(R.string.pool_finished)
            return@perform
        }
        try {
            openQuestion("pool/sets/${Uri.encode(ticket.setId)}", null, plan.question)
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            currentCoroutineContext().ensureActive()
            show(Screen.Ready(ticket)) // Allow a retry against this exact set if the reveal failed.
            throw e
        }
    }

    fun reveal(route: String, opponent: String? = null) = perform {
        if (route.startsWith("duels/")) {
            val current = (screen as? Screen.Match)?.duel ?: return@perform
            if (route != "duels/${current.id}" || current.action != "play") return@perform
        }
        openQuestion(route, opponent)
    }

    private suspend fun openQuestion(
        route: String, opponent: String?, first: Question? = null, fromHome: Boolean = false,
    ) {
        if (route.startsWith("duels/") && !canDuel(AfterLogin.Home)) return
        try {
            val q = first ?: api.call<Question>("$route/reveal", emptyBody)
            show(Screen.Play(route, q, q.startTime(SystemClock.elapsedRealtime()), opponent, pick = pendingPick, fromHome = fromHome))
        } catch (e: ApiError) {
            currentCoroutineContext().ensureActive()
            when (e.code) {
                "set_finished" -> show(Screen.Result(api.call("$route/result"), fromHome))
                "duel_finished", "not_your_turn" -> show(Screen.Match(api.call(route)))
                else -> throw e
            }
        }
    }

    fun answer(page: Screen.Play, choice: Int?) {
        if (screen !== page || page.answer != null || busy) return
        if (SystemClock.elapsedRealtime() < page.start) return
        if (page.route.startsWith("duels/") && !canDuel(AfterLogin.Home)) return
        // Keep the first choice while retrying. The server answers retries idempotently.
        val locked = if (page.locked) page else page.copy(locked = true, choice = choice)
        screen = locked
        perform {
            val body = buildJsonObject {
                put("round", page.question.round)
                put("index", page.question.index)
                put("choice", locked.choice)
            }
            // Only the verdict blocks input. A late stats frame never owns navigation or busy state.
            val committed = CompletableDeferred<Unit>()
            viewModelScope.launch {
                try {
                    val stats = api.submit(page.route, body) { answer ->
                        if (screen === locked) {
                            answerRuns.record(page.route, page.question.round, page.question.index, answer.correct, SystemClock.elapsedRealtime())
                            screen = locked.copy(answer = answer)
                        }
                        committed.complete(Unit)
                    }
                    val current = screen as? Screen.Play
                    if (stats != null && current != null && current.question === page.question && current.answer != null) {
                        screen = current.copy(answer = current.answer.copy(stats = stats))
                    }
                } catch (e: Exception) {
                    if (e is CancellationException) throw e
                    committed.completeExceptionally(e) // no effect after the first frame
                }
            }
            committed.await()
        }
    }

    fun report(page: Screen.Play, reason: String, note: String) {
        val current = screen as? Screen.Play ?: return
        if (busy || current.question !== page.question) return
        val body = current.reportPayload(reason, note) ?: return
        screen = current.copy(reportIssue = null)
        perform {
            // Merge with any later statistics frame for this question. Keep network
            // errors in the sheet so the player's choice and comment survive a retry.
            fun finish(result: Report?, issue: String?) {
                val latest = screen as? Screen.Play ?: return
                if (latest.question === page.question) screen = latest.copy(report = result, reportIssue = issue)
            }
            try {
                finish(api.call<Report>("reports", body), null)
            } catch (e: IOException) {
                if (e is ApiError && e.code == "unauthorized") throw e
                finish(null, txt(R.string.report_failed))
            } catch (_: SerializationException) {
                finish(null, txt(R.string.report_unconfirmed))
            }
        }
    }

    fun next(page: Screen.Play) {
        if (page.answer?.done != true) perform { openQuestion(page.route, page.opponent, fromHome = page.fromHome) }
        else if (page.route.startsWith("duels/")) match(page.route.substringAfter('/'))
        else perform { show(Screen.Result(api.call("${page.route}/result"), page.fromHome)) }
    }

    private var roomConnection: RoomConnection? = null

    private fun showRoom(room: Room, hosting: Boolean) {
        // A slower fallback request can finish after a newer server push.
        val current = (screen as? Screen.Couch)?.takeIf { it.room.code == room.code && it.hosting == hosting }
        val now = SystemClock.elapsedRealtime()
        val next = current?.updated(room, now) ?: Screen.Couch(room, room.deadline(now), hosting = hosting)
        if (next === current) return
        if (room.playing && room.question != null && room.choice != null) {
            val correct = room.yourAnswerCorrect ?: if (room.phase == "reveal") room.choice == room.correctChoice else null
            if (correct != null) {
                val submitted = current != null && current.room.sameTurn(room) &&
                    (if (room.map != null) current.pendingPin != null else current.pendingChoice == room.choice)
                answerRuns.record(room.runKey, 0, room.index, correct, now.takeIf { submitted })
            }
        }
        // Keep the podium resumable so leaving the app never forces a new QR code.
        if (hosting && api.room != room.code) api.room = room.code
        if (!hosting && current != null && current.room.game != room.game && room.you != null) {
            val book = seats
            val seat = book?.get(room.code)
            if (seat != null) viewModelScope.launch {
                try {
                    book.confirm(seat, room.you)
                } catch (_: IOException) {
                    if (seats === book) error = txt(R.string.credential_store)
                }
            }
        }
        show(next)
    }

    internal fun joinRoom(code: String, nickname: String, issue: (Int) -> Unit) = perform(HomeAction.Sofa) {
        if (screen != Screen.Home || !roomCodePattern.matches(code)) return@perform
        if (code == lastHostRoom) return@perform issue(R.string.own_room)
        val book = seats ?: throw ApiError("credential_store")
        val nick = ProfileName(nickname)
        if (nick.issue != null) return@perform issue(nick.issue)
        val seat = book.acquire(code)
        val room = try {
            if (seat.name == null) seat.join(origin, nick.text) else seat.request(origin)
        } catch (e: ApiError) {
            if (e.endsRoom() || e.code in listOf("bad_request", "duel_full", "not_your_turn"))
                book.retire(seat, e)
            return@perform issue(roomIssue(e.code))
        } catch (_: IOException) {
            return@perform issue(R.string.connection_failed)
        }
        book.confirm(seat, requireNotNull(room.you))
        sofaPrompt = null
        showRoom(room, hosting = false)
    }

    private fun endGuestRoom(seat: GuestSeat, reason: ApiError? = null) {
        val book = seats ?: return
        val current = screen as? Screen.Couch ?: return
        if (current.hosting || current.room.code != seat.code || !seat.matches(book[seat.code])) return
        show(Screen.Home)
        if (reason != null && reason.code != "seat_left") error = txt(roomIssue(reason.code))
        viewModelScope.launch {
            try {
                book.retire(seat, reason)
            } catch (_: IOException) {
                if (seats === book) error = txt(R.string.credential_store)
            }
        }
    }

    internal fun leaveRoom(room: Room) = perform {
        val page = screen as? Screen.Couch ?: return@perform
        if (page.hosting || !page.room.sameTurn(room)) return@perform
        val seat = seats?.get(room.code) ?: return@perform
        try {
            seat.request(origin, "leave", buildJsonObject { put("game", room.game) })
            endGuestRoom(seat)
        } catch (e: IOException) {
            // The socket may have confirmed the departure before the HTTP response.
            if (!onTurn(room)) return@perform
            if (e is ApiError && e.endsRoom()) endGuestRoom(seat, e)
            else {
                roomConnection?.reconnect()
                throw e
            }
        }
    }

    fun roomNetworkChanged() { roomConnection?.reconnect() }

    suspend fun watchRoom(code: String) {
        val page = screen as? Screen.Couch ?: return
        if (page.room.code != code) return
        val client = api
        val server = client.origin
        val seat = if (page.hosting) null else seats?.get(code) ?: return
        val path = "rooms/$code"
        lateinit var link: RoomConnection
        fun current() = (screen as? Screen.Couch)?.takeIf {
            roomConnection === link && api === client && it.room.code == code && it.hosting == page.hosting
        }
        link = RoomConnection(
            open = { seat?.socket(server) ?: RoomSocket(server, code, requireNotNull(client.token)) },
            read = { seat?.request(server) ?: client.call(path) },
            post = { action, body -> seat?.request(server, action, body) ?: client.call("$path/$action", body) },
            current = ::current,
            accept = { if (current() != null && it.code == code) showRoom(it, page.hosting) },
            interrupted = { if (current() != null) disconnected = true },
        )
        roomConnection = link
        try {
            link.watch()
        } catch (e: ApiError) {
            if (current() != null && seat != null) endGuestRoom(seat, e)
            else if (current() != null) {
                client.room = null
                show(Screen.Home)
                error = if (e.code == "not_found") txt(R.string.room_closed) else e.message
            }
        } finally {
            if (roomConnection === link) roomConnection = null
        }
    }

    fun sofa(fresh: Boolean = false) = perform(HomeAction.Sofa) {
        if (screen != Screen.Home && (screen as? Screen.Couch)?.hosting != true) return@perform
        val last = api.room
        if (!fresh && last != null) {
            try {
                showRoom(api.call("rooms/$last"), hosting = true)
                sofaPrompt = null
                return@perform
            } catch (e: ApiError) {
                if (e.code != "not_found") throw e
                api.room = null
                error = txt(R.string.room_closed)
                return@perform
            }
        }
        showRoom(api.call("rooms", buildJsonObject { put("play", true) }), hosting = true)
        sofaPrompt = null
    }

    private fun onTurn(room: Room) = (screen as? Screen.Couch)?.room?.sameTurn(room) == true

    private suspend fun roomPost(room: Room, action: String, body: JsonObject): Boolean {
        val path = "rooms/${room.code}"
        val page = screen as? Screen.Couch ?: return false
        if (!page.hosting && action != "vote") return false
        val seat = if (page.hosting) null else seats?.get(room.code) ?: return false
        val updated = try {
            seat?.request(origin, action, body) ?: api.call<Room>("$path/$action", body)
        } catch (e: IOException) {
            // A reset may already have arrived over the socket while HTTP was in flight.
            if (!onTurn(room)) return false
            if (seat != null && e is ApiError && e.endsRoom()) {
                endGuestRoom(seat, e)
                return false
            }
            if (!e.refreshRoom()) throw e
            // The refreshed room will settle the outcome. Never replay a
            // vote, name change, removal or reset on a transport error.
            disconnected = true
            roomConnection?.reconnect()
            return false
        }
        if (!onTurn(room) || updated.code != room.code) return false
        showRoom(updated, page.hosting)
        return true
    }

    fun participate(room: Room, play: Boolean, nickname: String? = null, saved: () -> Unit = {}) = perform {
        val current = (screen as? Screen.Couch)?.room ?: return@perform
        if (!current.sameTurn(room) || current.phase != "lobby" || (current.playing == play && nickname == null)) return@perform
        try {
            if (roomPost(room, "participation", buildJsonObject {
                put("game", room.game)
                put("play", play)
                if (nickname != null) put("name", nickname.trim())
            })) saved()
        } catch (e: ApiError) {
            if (e.code != "bad_request" || nickname == null) throw e
            error = txt(R.string.invalid_name)
        }
    }

    fun vote(room: Room, ballot: RoomVote, saved: () -> Unit) = perform {
        if (!onTurn(room) || room.phase != "lobby" || room.quiz != null || !room.playing) return@perform
        if (roomPost(room, "vote", ballot.payload(room.game))) saved()
    }

    fun mapQuestions(room: Room, enabled: Boolean) = perform {
        val page = screen as? Screen.Couch ?: return@perform
        if (!page.hosting || !page.room.sameTurn(room) || !page.room.canToggleMaps || page.room.maps == enabled) return@perform
        roomPost(room, "maps", buildJsonObject { put("game", room.game); put("enabled", enabled) })
    }

    internal var quizLibrary by mutableStateOf<QuizLibrary?>(null)
        private set

    internal fun closeQuizzes() { if (!busy) quizLibrary = null }

    internal fun openQuizzes() {
        val page = screen
        if (page != Screen.Home && !(page is Screen.Couch && page.hosting && page.room.phase == "lobby")) return
        sofaPrompt = null
        if (guest && page == Screen.Home) return signInForQuizzes()
        val library = QuizLibrary((page as? Screen.Couch)?.room)
        quizLibrary = library
        if (guest) return // Built-in sets and voting need no account or private data.
        viewModelScope.launch {
            try {
                library.saved = api.call<List<CustomQuiz>>("rooms/quizzes")
            } catch (e: IOException) {
                library.failed = true
                if (e is ApiError && e.code == "unauthorized" && quizLibrary === library) perform { throw e }
            } catch (_: SerializationException) {
                library.failed = true
            }
        }
    }

    internal fun signInForQuizzes() {
        if (!busy && guest) show(Screen.Account(AfterLogin.MyQuizzes))
    }

    private fun quizAction(action: suspend (QuizLibrary) -> Unit) = perform {
        val library = quizLibrary ?: return@perform
        try {
            action(library)
        } catch (e: ApiError) {
            error = txt(when (e.code) {
                "social_content" -> R.string.quiz_content
                "account_required" -> R.string.quiz_sign_in
                "bad_request" -> R.string.quiz_invalid
                "not_found" -> R.string.quiz_missing
                else -> throw e
            })
        }
    }

    private suspend fun selectQuiz(room: Room, id: String?, count: Int? = null): Boolean {
        val current = screen as? Screen.Couch ?: return false
        if (!current.hosting || current.room.phase != "lobby" || !onTurn(room)) return false
        if (guest && id != null && id != YEAR_QUIZ) return false
        return roomPost(room, "quiz", quizSelection(room.game, id, count))
    }

    internal fun chooseQuiz(room: Room, id: String?) = quizAction { library ->
        val count = if (id == YEAR_QUIZ) library.yearCount ?: return@quizAction else null
        if (selectQuiz(room, id, count)) quizLibrary = null
        else if (onTurn(room)) error = txt(R.string.quiz_not_confirmed)
    }

    internal fun saveQuiz(room: Room?) = quizAction { library ->
        val draft = library.draft ?: return@quizAction
        if (guest || !draft.valid || library.pending != null) return@quizAction
        val saved = api.call<CustomQuiz>("rooms/quizzes", draft.payload())
        val id = saved.id ?: throw SerializationException("Missing quiz id")
        if (quizLibrary !== library) return@quizAction
        // A failed selection is retried from the list, never by creating a second copy.
        library.saved = listOf(saved) + library.saved.orEmpty().filterNot { it.id == id }
        library.draft = null
        if (room != null) {
            if (selectQuiz(room, id)) quizLibrary = null
            else if (onTurn(room)) error = txt(R.string.quiz_not_confirmed)
        }
    }

    internal fun deleteQuiz(room: Room?) = quizAction { library ->
        val id = library.draft?.id ?: return@quizAction
        if (guest) return@quizAction
        if (room != null && room.quiz?.id == id && !selectQuiz(room, null)) {
            if (onTurn(room)) error = txt(R.string.quiz_not_confirmed)
            return@quizAction
        }
        if (!api.call<Acknowledgement>("rooms/quizzes/$id/delete", emptyBody).ok)
            throw SerializationException("Delete not confirmed")
        library.saved = library.saved.orEmpty().filterNot { it.id == id }
        library.draft = null
    }

    fun replay(room: Room) = perform {
        if (!onTurn(room) || room.phase != "finished") return@perform
        roomPost(room, "rematch", buildJsonObject { put("game", room.game) })
    }

    fun cancelQuiz(room: Room) = perform {
        val current = screen as? Screen.Couch ?: return@perform
        if (!current.canCancel(room)) return@perform
        roomPost(room, "cancel", buildJsonObject { put("game", room.game) })
    }

    fun kick(room: Room, player: String) = perform {
        val current = screen as? Screen.Couch ?: return@perform
        if (!current.canKick(room, player)) return@perform
        try {
            roomPost(room, "kick", buildJsonObject {
                put("game", room.game)
                put("name", player)
            })
        } catch (e: ApiError) {
            if (e.code != "not_found") throw e
            // The guest may have left independently while this command was in flight.
            if ((screen as? Screen.Couch)?.canKick(room, player) == true) {
                val latest = api.call<Room>("rooms/${room.code}")
                if (onTurn(room)) showRoom(latest, hosting = true)
            }
        }
    }

    fun answerRoom(room: Room, choice: Int) {
        val current = screen as? Screen.Couch ?: return
        if (busy || !current.room.sameTurn(room) ||
            !current.accepts(choice, SystemClock.elapsedRealtime())) return
        screen = current.copy(pendingChoice = choice)
        submitRoomAnswer(current, room, choice)
    }

    fun dropPin(room: Room, pin: MapPin) {
        val current = screen as? Screen.Couch ?: return
        if (!current.room.sameTurn(room) || current.pendingPin != null || !current.accepts(pin, SystemClock.elapsedRealtime())) return
        screen = current.copy(draftPin = pin)
    }

    fun lockPin(room: Room) {
        val current = screen as? Screen.Couch ?: return
        val pin = current.pendingPin ?: current.draftPin ?: return
        if (busy || !current.room.sameTurn(room) || !current.accepts(pin, SystemClock.elapsedRealtime())) return
        screen = current.copy(pendingPin = pin)
        submitRoomAnswer(current, room, pin = pin)
    }

    private fun submitRoomAnswer(current: Screen.Couch, room: Room, choice: Int? = null, pin: MapPin? = null) {
        perform {
            try {
                roomConnection?.move(room, choice, pin)
            } catch (e: ApiError) {
                val seat = if (current.hosting) null else seats?.get(room.code)
                if (seat == null || !e.endsRoom()) throw e
                endGuestRoom(seat, e)
            }
        }
    }

    fun advance(room: Room) = perform {
        if ((screen as? Screen.Couch)?.hosting != true || !onTurn(room) || room.phase !in listOf("lobby", "reveal")) return@perform
        advancing = true
        try {
            roomConnection?.move(room)
        } finally {
            advancing = false
        }
    }

    // Only the foreground screen polls. Never install an old snapshot over a newer user action.
    suspend fun refresh() {
        val page = screen
        if (busy || guest) return
        val client = api
        try {
            when (page) {
                Screen.Home -> {
                    val updated = client.call<List<Duel>>("duels")
                    if (api === client && !busy && screen === page) duels = updated
                }
                is Screen.Match -> {
                    val updated = client.call<Duel>("duels/${page.duel.id}")
                    if (api === client && !busy && screen === page) show(Screen.Match(updated))
                }
                else -> return
            }
            if (client === api) disconnected = false
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            if (client !== api || screen !== page || busy) return
            disconnected = true
        }
    }
}
