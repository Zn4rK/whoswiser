import SwiftUI

enum DuelIntent: Hashable {
    case start, join(String), existing(String)
}

enum Screen: Hashable {
    case account(DuelIntent)
    case duel(String), pool, profile, join(String), host, results(String)
    case play(path: String, opponent: String?, opening: OpeningQuestion?)
}

@MainActor @Observable
final class Game {
    var api = API(token: Credential.load())
    var player: Player?
    var registration: Registration?
    var signedIn: Bool { player?.provider != nil }
    var path: [Screen] = []
    var pendingCode = ""
    var restoring = true
    var busy = false
    var error: String?
    var failedRestore = false
    var roomKey: String { "room.\(player?.id ?? "")" }

    func restore() async {
        defer { restoring = false }
        failedRestore = false
        guard api.token != nil else { return }
        do {
            player = try await api.get("me")
            openInvite()
        } catch {
            handle(error)
            failedRestore = api.token != nil
        }
    }

    func createGuest(_ name: String) {
        perform {
            let session: Session = try await self.api.post("users", ["name": name])
            try await self.accept(session)
        }
    }

    func openInvite() {
        guard player != nil, !pendingCode.isEmpty else { return }
        requestDuel(.join(pendingCode))
        if signedIn { pendingCode = "" }
    }

    /// The Worker enforces this too. Retain the requested destination during sign-in.
    func requestDuel(_ intent: DuelIntent) {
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
        }
    }

    func startDuel() async throws {
        guard signedIn else { throw Failure("account_required") }
        let duel: Duel = try await api.post("duels")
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
        guard !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do { try await job() }
            catch { handle(error) }
        }
    }

    func startSet(_ category: String?) {
        perform {
            var request: [String: Any] = ["open": true]
            request["category"] = category
            let plan: PoolNext = try await self.api.post("pool/next", request)
            guard let ticket = plan.ticket else { throw Failure("set_finished") }
            self.play(path: "pool/sets/\(ticket.setId)", opponent: nil, opening: plan.question, from: [.pool])
        }
    }

    func play(path: String, opponent: String?, opening: OpeningQuestion?, from screens: [Screen]) {
        // A push animation would cover the first half of a running introduction.
        var transition = Transaction()
        transition.disablesAnimations = opening != nil
        withTransaction(transition) {
            self.path = screens + [.play(path: path, opponent: opponent, opening: opening)]
        }
    }
}

@main
struct WhosWiserApp: App {
    @State private var game = Game()
    init() { Cast.configure() }

    var body: some Scene {
        WindowGroup {
            @Bindable var game = game
            NavigationStack(path: $game.path) {
                Group {
                    if game.restoring {
                        ProgressView()
                    } else if let player = game.player {
                        HomeView(player: player)
                    } else if game.failedRestore {
                        RetryView { await game.restore() }
                    } else {
                        WelcomeView()
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color.paper.ignoresSafeArea())
                .navigationDestination(for: Screen.self) { screen in
                    switch screen {
                    case .account(let intent): DuelGate(intent: intent)
                    case .duel(let id):
                        if game.signedIn { DuelView(id: id) }
                        else { DuelGate(intent: .existing(id)) }
                    case .pool: PoolView()
                    case .profile: ProfileView()
                    case .join(let code):
                        if game.signedIn { JoinView(code: code) }
                        else { DuelGate(intent: .join(code)) }
                    case .host: HostView()
                    case .results(let id): ResultsView(id: id)
                    case .play(let path, let opponent, let opening):
                        if !game.signedIn && path.hasPrefix("duels/") {
                            DuelGate(intent: .existing(String(path.dropFirst("duels/".count))))
                        } else { PlayView(path: path, opponent: opponent, opening: opening) }
                    }
                }
            }
            .environment(game)
            .fontDesign(.rounded)
            .foregroundStyle(Color.ink)
            .tint(.violet)
            .preferredColorScheme(.light)
            .environment(\.locale, Locale(identifier: "sv_SE"))
            .overlay {
                if game.busy {
                    Color.black.opacity(0.08).ignoresSafeArea()
                        .overlay { ProgressView().padding(24).background(.regularMaterial, in: Circle()) }
                }
            }
            .task { await game.restore() }
            .onOpenURL { url in
                guard url.scheme?.lowercased() == "whoswiser" else { return }
                if url.host == "home" {
                    // Opening the app is safe. Only the Soffquiz button creates a room.
                    if game.path.isEmpty { game.pendingCode = "" }
                    return
                }
                guard url.host == "join",
                      let code = inviteCode(url.lastPathComponent) else { return }
                game.pendingCode = code
                game.openInvite()
            }
            .alert("Hoppsan!", isPresented: Binding(get: { game.error != nil }, set: { if !$0 { game.error = nil } })) {
                Button("Okej") { game.error = nil }
            } message: { Text(game.error ?? "") }
        }
    }
}

func inviteCode(_ input: String) -> String? {
    let code = (input.split(separator: "/").last.map(String.init) ?? "").trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
    return code.range(of: "^[A-HJKMNP-Z2-9]{5}$", options: .regularExpression) == nil ? nil : code
}
