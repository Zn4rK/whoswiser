import SwiftUI

enum AccountIntent: Hashable {
    case start, join(String), existing(String), friends, quizzes
}

enum MainTab { case play, friends, profile }

enum Screen: Hashable {
    case account(AccountIntent)
    case friends, chat(String, challenge: Bool)
    case duel(String), pool, profile, join(String), host, guest(String), quizzes, results(String)
    case play(path: String, opponent: String?, opening: OpeningQuestion?, press: TopicPress?)
}

@MainActor @Observable
final class Game {
    var tokens = Credential.load()
    var api: API { API(token: tokens?.active) }
    var player: Player? {
        didSet {
            if player?.id != oldValue?.id {
                guestRoom = nil
                roomSeats = player.map { RoomSeats(origin: api.origin, player: $0.id,
                                                   persistent: !api.isReview && !Settings.testing) }
                answerRuns = AnswerRuns()
                progress = nil
                progressFailed = false
                progressRequest += 1
                avatar = Collectibles.avatars.first { $0.0 == UserDefaults.standard.string(forKey: styleKey + "/avatar") }?.0
                    ?? Collectibles.avatars[0].0
                accessory = Collectibles.accessories.first { $0.0 == UserDefaults.standard.string(forKey: styleKey + "/hat") }?.0
            }
            // Renaming a player must keep their chat socket and pending messages.
            if let player, player.provider != nil, social?.belongs(to: player.id, api: api) == true { return }
            social?.invalidate()
            social = nil
            if let player, player.provider != nil {
                social = Social(userID: player.id, api: api) { [weak self] in
                    self?.handle(Failure("unauthorized"))
                }
            }
        }
    }
    private(set) var social: Social?
    private(set) var progress: PlayerProgress?
    private(set) var progressFailed = false
    private(set) var avatar = Collectibles.avatars[0].0
    private(set) var accessory: String?
    private var styleKey: String { "style.\(api.origin.absoluteString)/\(player?.id ?? "")" }
    @ObservationIgnored private var progressRequest = 0
    @ObservationIgnored var answerRuns = AnswerRuns()

    func customize(_ choice: String, hat: Bool, correct: Int) {
        let options = hat ? Collectibles.accessories : Collectibles.avatars
        guard let item = options.first(where: { $0.0 == choice }), correct >= item.1 else { return }
        if hat {
            accessory = choice == "none" ? nil : choice
            UserDefaults.standard.set(accessory, forKey: styleKey + "/hat")
        } else {
            avatar = choice
            UserDefaults.standard.set(choice, forKey: styleKey + "/avatar")
        }
    }

    func clearAppearance() {
        UserDefaults.standard.removeObject(forKey: styleKey + "/hat")
        UserDefaults.standard.removeObject(forKey: styleKey + "/avatar")
    }

    func changeQuestionLanguage() {
        // An older request may still be in flight. A resumed set or daily
        // shortcut must belong to the newly selected pool.
        progressRequest += 1
        progress = nil
        Task { await refreshProgress() }
    }

    func refreshProgress() async {
        guard let id = player?.id else { return }
        progressRequest += 1
        let request = progressRequest
        progressFailed = false
        do {
            let next: PlayerProgress = try await api.get("progress")
            guard request == progressRequest, id == player?.id, !Task.isCancelled else { return }
            progress = next
        } catch {
            guard request == progressRequest, id == player?.id, !Task.isCancelled else { return }
            progressFailed = true
            if (error as? Failure)?.code == "unauthorized" { handle(error) }
        }
    }

    func openTicket(_ ticket: PoolNext.Ticket) {
        guard let progress, path.isEmpty else { return }
        let id = ticket.setId
        if id == progress.daily.ticket.setId && progress.daily.completed {
            path = [.results(id)]
            return
        }
        let route = "pool/sets/\(id)"
        choose(ticket.category) {
            do {
                let question: OpeningQuestion = try await self.api.post("\(route)/reveal")
                try Task.checkCancellation()
                self.play(path: route, opponent: nil, opening: question, from: [])
            } catch let error as Failure {
                try Task.checkCancellation()
                if error.code == "set_finished" { self.path = [.results(id)]; return }
                if error.code == "not_found" { await self.refreshProgress() }
                throw error
            }
        }
    }
    var registration: Registration?
    var existingAccount: Provider?
    var signedIn: Bool { player?.provider != nil }
    var path: [Screen] = [] {
        didSet {
            guard path != oldValue else { return }
            selectionTask?.cancel()
            selectionTask = nil
            // Hold the preview across the navigation handoff. PlayView releases
            // it as soon as the real question is mounted, including old servers.
            switch path.last {
            case .play: break
            default: selection = nil
            }
            if let duelPreview, !path.contains(.duel(duelPreview.id)) { self.duelPreview = nil }
            if let guestRoom, !path.contains(.guest(guestRoom.seat.code)) { self.guestRoom = nil }
        }
    }
    /// Only the root screens share the dock. A guest signing in for Vänner
    /// stays on that tab before and after authentication.
    var activeTab: MainTab? {
        guard player != nil, !restoring, path.count <= 1 else { return nil }
        switch path.first {
        case nil: return .play
        case .friends, .account(.friends): return .friends
        case .profile: return .profile
        default: return nil
        }
    }

    @ObservationIgnored private var selectionTask: Task<Void, Never>?
    private(set) var selection: TopicPress?
    var duelPreview: Duel?
    var pendingCode = ""
    var pendingRoomCode = ""
    var showRoomMenu = false
    private(set) var roomSeats: RoomSeats?
    var guestRoom: (seat: RoomGuest, snapshot: Room)?
    var restoring = true
    var busy = false
    var error: String?
    var failedRestore = false
    var roomKey: String { (api.isReview ? "demo.room." : "room.") + (player?.id ?? "") }

    func restore() async {
        let current = api
        defer { if current.token == api.token { restoring = false } }
        failedRestore = false
        guard current.token != nil else { return }
        do {
            let restored: Player = try await current.get("me")
            guard api.token == current.token else { return }
            player = restored
            openInvite()
        } catch {
            guard api.token == current.token else { return }
            handle(error)
            failedRestore = api.token == current.token
        }
    }

    func createGuest(_ name: String) {
        perform {
            let session: Session = try await self.api.post("users", ["name": name])
            try await self.accept(session)
        }
    }

    func openInvite() {
        if player != nil, !pendingRoomCode.isEmpty, path.isEmpty {
            showRoomMenu = true
            return
        }
        guard player != nil, !pendingCode.isEmpty else { return }
        openFeature(.join(pendingCode))
        if signedIn { pendingCode = "" }
    }

    /// The Worker enforces this too. Retain the requested destination during sign-in.
    func openFeature(_ intent: AccountIntent) {
        guard signedIn else {
            path = [.account(intent)]
            return
        }
        switch intent {
        case .start:
            perform { try await self.startDuel() }
        case .join(let code):
            path = [.join(code)]
        case .existing(let id):
            path = [.duel(id)]
        case .friends:
            path = [.friends]
        case .quizzes:
            path = [.quizzes]
        }
    }

    func startDuel() async throws {
        guard signedIn else { throw Failure("account_required") }
        showDuel(try await api.post("duels"))
    }

    func showDuel(_ duel: Duel) {
        guard signedIn else { openFeature(.existing(duel.id)); return }
        duelPreview = duel
        path = [.duel(duel.id)]
    }

    func handle(_ problem: Error) {
        guard !Task.isCancelled, !(problem is CancellationError), (problem as? URLError)?.code != .cancelled else { return }
        if (problem as? Failure)?.code == "unauthorized" {
            resetSession()
        }
        error = (problem as? Failure)?.errorDescription ?? Failure("network").errorDescription
    }

    func perform(_ job: @escaping @MainActor () async throws -> Void) {
        guard !busy, selection == nil else { return }
        busy = true
        Task {
            defer { busy = false }
            do { try await job() }
            catch { handle(error) }
        }
    }

    /// Lock only the choice. Leaving this screen cancels its request and a
    /// late response can never move the player out of their new screen.
    func choose(_ choice: String?, _ job: @escaping @MainActor () async throws -> Void) {
        guard !busy, selection == nil else { return }
        selection = TopicPress(choice)
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        selectionTask = Task {
            defer {
                if !Task.isCancelled {
                    selection = nil
                    selectionTask = nil
                }
            }
            do {
                try Task.checkCancellation()
                try await job()
            }
            catch { handle(error) }
        }
    }

    func cancelSelection() {
        guard selection != nil else { return }
        selectionTask?.cancel()
        selectionTask = nil
        selection = nil
        if case .play = path.last { path.removeLast() }
    }

    func finishSelection(path expected: String) {
        guard case .play(let current, _, _, _) = path.last, current == expected else { return }
        selection = nil
    }

    func startSet(_ category: String?) {
        choose(category) {
            var request: [String: Any] = ["open": true]
            request["category"] = category
            let plan: PoolNext = try await self.api.post("pool/next", request)
            try Task.checkCancellation()
            guard let ticket = plan.ticket else { throw Failure("set_finished") }
            self.play(path: "pool/sets/\(ticket.setId)", opponent: nil, opening: plan.question, from: [.pool])
        }
    }

    func play(path: String, opponent: String?, opening: OpeningQuestion?, from screens: [Screen]) {
        // NavigationStack may construct the destination after the preview has
        // been dismissed. The route owns the original tap across that handoff.
        let press = selection
        let destination = Screen.play(path: path, opponent: opponent, opening: opening, press: press)
        var transition = Transaction()
        transition.disablesAnimations = opening != nil || press != nil
        withTransaction(transition) { self.path = screens + [destination] }
    }
}

@main
struct WhosWiserApp: App {
    @UIApplicationDelegateAdaptor(DisplayAppDelegate.self) private var appDelegate
    @State private var game = Game()
    @State private var scrollRequest = 0
    @Environment(\.scenePhase) private var phase
    init() { Cast.configure() }

    var body: some Scene {
        WindowGroup {
            @Bindable var game = game
            NavigationStack(path: $game.path) {
                Group {
                    if game.restoring {
                        BrandTitle(size: 42)
                    } else if let player = game.player {
                        HomeView(player: player, scrollRequest: scrollRequest).id(player.id)
                    } else if game.failedRestore {
                        RetryView { await game.restore() }
                    } else {
                        WelcomeView()
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(LinearGradient.gameBackground.ignoresSafeArea())
                .navigationDestination(for: Screen.self) { screen in
                    switch screen {
                    case .account(let intent): AccountGate(intent: intent)
                    case .friends:
                        if let social = game.social {
                            FriendsView(social: social).id(social.session)
                        } else { AccountGate(intent: .friends) }
                    case .chat(let id, let challenge):
                        if let social = game.social {
                            ChatView(social: social, id: id, challenge: challenge).id(social.session)
                        } else { AccountGate(intent: .friends) }
                    case .duel(let id):
                        if game.signedIn { DuelView(id: id, preview: game.duelPreview) }
                        else { AccountGate(intent: .existing(id)) }
                    case .pool: PoolView()
                    case .profile: ProfileView().id(game.player?.id)
                    case .join(let code):
                        if game.signedIn { JoinView(code: code) }
                        else { AccountGate(intent: .join(code)) }
                    case .host: LiveRoom()
                    case .quizzes:
                        if game.signedIn { RoomQuizzes().id(game.player?.id) }
                        else { AccountGate(intent: .quizzes) }
                    case .guest(let code):
                        if let guest = game.guestRoom, guest.seat.code == code {
                            LiveRoom(guest: guest.seat, initial: guest.snapshot)
                        }
                    case .results(let id): ResultsView(id: id)
                    case .play(let path, let opponent, let opening, let press):
                        if !game.signedIn && path.hasPrefix("duels/") {
                            AccountGate(intent: .existing(String(path.dropFirst("duels/".count))))
                        } else { PlayView(path: path, opponent: opponent, opening: opening, press: press) }
                    }
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if let tab = game.activeTab {
                    GameTabs(active: tab) { scrollRequest += 1 }
                }
            }
            .allowsHitTesting(game.selection == nil)
            .accessibilityHidden(game.selection != nil)
            .overlay {
                if let selection = game.selection {
                    CategoryPreview(press: selection, cancel: game.cancelSelection)
                }
            }
            .environment(\.owlAccessory, game.accessory)
            .externalTelevision()
            .environment(game)
            .font(.gameBody)
            .foregroundStyle(Color.ink)
            .tint(.accentPlum)
            .preferredColorScheme(.light)
            .environment(\.locale, AppLanguage.current.locale)
            .disabled(game.busy)
            .task { await game.restore() }
            .task(id: phase == .active ? game.social?.session : nil) {
                if phase == .active, let social = game.social { await social.listen() }
            }
            .onOpenURL { url in
                guard url.scheme?.lowercased() == "whoswiser" else { return }
                if url.host == "home" {
                    if game.path.isEmpty && !game.showRoomMenu {
                        game.pendingCode = ""
                        game.pendingRoomCode = ""
                    }
                    return
                }
                if url.host?.lowercased() == "play" {
                    guard game.path.isEmpty, game.selection == nil, !game.showRoomMenu,
                          !game.busy, !game.api.isReview,
                          let code = RoomLink.parse(url.absoluteString, origin: game.api.origin) else { return }
                    game.pendingCode = ""
                    game.pendingRoomCode = code
                    game.openInvite()
                    return
                }
                guard url.host == "join", !game.api.isReview,
                      !game.showRoomMenu, game.guestRoom == nil, !game.path.contains(.host),
                      let code = Invite.parse(url.absoluteString, origin: game.api.origin) else { return }
                game.pendingRoomCode = ""
                game.pendingCode = code
                game.openInvite()
            }
            .alert("Hoppsan!", isPresented: Binding(get: { game.error != nil }, set: { if !$0 { game.error = nil } })) {
                Button("Okej") { game.error = nil }
            } message: { Text(game.error ?? "") }
            .alert("Du har redan ett konto", isPresented: Binding(
                get: { game.existingAccount != nil },
                set: { if !$0 { game.existingAccount = nil } }
            ), presenting: game.existingAccount) { provider in
                Button("Avbryt", role: .cancel) {}
                Button("Logga in") { game.authenticate(provider, switching: true) }
            } message: { provider in
                Text(String(localized: "Vill du logga in på ditt befintliga konto med \(provider.title)? Din gästprofil sparas separat på den här enheten och kommer tillbaka när du loggar ut."))
            }
        }
    }
}
