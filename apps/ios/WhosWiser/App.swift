import SwiftUI

enum Screen: Hashable {
    case duel(String), pool, profile, join(String), host, results(String)
    case play(path: String, opponent: String?)
}

@MainActor @Observable
final class Game {
    var api = API(token: Credential.load())
    var player: Player?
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

    func signUp(_ name: String) {
        perform {
            let session: Session = try await self.api.post("users", ["name": name])
            try Credential.save(session.token)
            self.api = API(token: session.token)
            self.player = session.user
            self.openInvite()
        }
    }

    func openInvite() {
        guard player != nil, !pendingCode.isEmpty else { return }
        path = [.join(pendingCode)]
        pendingCode = ""
    }

    func handle(_ problem: Error) {
        guard !Task.isCancelled, (problem as? URLError)?.code != .cancelled else { return }
        if (problem as? Failure)?.code == "unauthorized" {
            Credential.clear()
            api = API(token: nil)
            player = nil
            path = []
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
            let plan: PoolNext = try await self.api.post("pool/next", category.map { ["category": $0] } ?? [:])
            guard let ticket = plan.ticket else { throw Failure("set_finished") }
            self.path = [.pool, .play(path: "pool/sets/\(ticket.setId)", opponent: nil)]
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
                    case .duel(let id): DuelView(id: id)
                    case .pool: PoolView()
                    case .profile: ProfileView()
                    case .join(let code): JoinView(code: code)
                    case .host: HostView()
                    case .results(let id): ResultsView(id: id)
                    case .play(let path, let opponent): PlayView(path: path, opponent: opponent)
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
