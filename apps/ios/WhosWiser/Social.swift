import Foundation
import Observation

enum FriendCommand: Equatable {
    case agree, request(String), action(String, FriendAction), report(String, Int64?, ReportReason)
}

struct SocialNotice: Identifiable {
    let id = UUID()
    let title: String
    let message: String
    var retry: FriendCommand?
}

/// One account owns this state and foreground socket. No chat or code is written to disk.
@MainActor @Observable
final class Social {
    let userID: String
    let session = UUID()
    private let api: API
    private let unauthorized: () -> Void
    private(set) var snapshot: FriendsSnapshot?
    private(set) var offline = false
    private(set) var loadError: String?
    private(set) var pending: FriendCommand?
    private(set) var revision = 0
    private(set) var outbox: [String: ChatAttempt] = [:]
    private(set) var sent: [String: ChatMessage] = [:]
    var notice: SocialNotice?

    @ObservationIgnored private var active = true
    @ObservationIgnored private var fetchID = 0

    init(userID: String, api: API, unauthorized: @escaping () -> Void) {
        self.userID = userID
        self.api = api
        self.unauthorized = unauthorized
    }

    func belongs(to userID: String, api: API) -> Bool {
        active && self.userID == userID && self.api.token == api.token
    }

    func invalidate() {
        active = false
        snapshot = nil
        notice = nil
        outbox = [:]
        sent = [:]
        pending = nil
    }

    func friend(_ id: String) -> Friend? {
        guard active, let snapshot, !snapshot.suspended, snapshot.agreed else { return nil }
        return snapshot.people.first { $0.id == id && $0.relation == .friend }
    }

    private func apply(_ value: FriendsSnapshot) {
        snapshot = value
        loadError = nil
        revision += 1
        let live = Set(value.people.filter { $0.relation == .friend }.map(\.id))
        if value.suspended || !value.agreed {
            outbox.removeAll()
            sent.removeAll()
        } else {
            outbox = outbox.filter { live.contains($0.key) }
            sent = sent.filter { live.contains($0.key) }
        }
    }

    /// The socket carries only invalidations. Start it before fetching the first
    /// snapshot and reconcile again on every foreground transition or reconnect.
    func listen() async {
        struct Change: Decodable { let type: String }
        var delay = 1
        while active && !Task.isCancelled {
            let since = ContinuousClock.now
            do {
                let socket = try api.friendsSocket()
                socket.resume()
                defer { socket.cancel(with: .normalClosure, reason: nil) }
                try await withTaskCancellationHandler {
                    await refresh()
                    guard active, !Task.isCancelled else { return }
                    if snapshot?.suspended == true { return }
                    while active && !Task.isCancelled {
                        let data: Data
                        switch try await socket.receive() {
                        case .string(let value): data = Data(value.utf8)
                        case .data(let bytes): data = bytes
                        @unknown default: continue
                        }
                        guard !Task.isCancelled, active else { return }
                        offline = false
                        guard (try? JSONDecoder().decode(Change.self, from: data).type) == "changed" else { continue }
                        await refresh()
                    }
                } onCancel: { socket.cancel(with: .goingAway, reason: nil) }
                return
            } catch {
                guard active, !Task.isCancelled else { return }
                offline = true
                if since.duration(to: .now) > .seconds(30) { delay = 1 }
                try? await Task.sleep(for: .seconds(delay))
                delay = min(delay * 2, 30)
            }
        }
    }

    func refresh() async {
        guard active, !Task.isCancelled else { return }
        fetchID += 1
        let requested = fetchID
        do {
            let value: FriendsSnapshot = try await api.get("friends")
            guard active, requested == fetchID, !Task.isCancelled else { return }
            apply(value)
            offline = false
        } catch {
            guard active, requested == fetchID, !Task.isCancelled else { return }
            loadError = explain(error)
        }
    }

    func submit(_ command: FriendCommand) {
        guard active, pending == nil, snapshot?.suspended != true else { return }
        pending = command
        Task {
            guard active else { return }
            defer { pending = nil }
            do {
                let result: FriendsSnapshot
                switch command {
                case .agree:
                    result = try await api.post("friends/agree", ["accept": true])
                case .request(let code):
                    result = try await api.post("friends/request", ["code": code])
                case .action(let id, let action):
                    result = try await api.post("friends/\(id)/action", ["action": action.rawValue])
                case .report(let id, let messageID, let reason):
                    var body: [String: Any] = ["reason": reason.rawValue]
                    if let messageID { body["messageId"] = messageID }
                    let reply: Confirmation = try await api.post("friends/\(id)/report", body)
                    guard active else { return }
                    guard reply.ok else { throw Failure("network") }
                    notice = SocialNotice(title: String(localized: "Anmälan skickad"), message: String(localized: "Tack för att du hjälper oss att hålla spelet tryggt."))
                    return
                }
                guard active else { return }
                fetchID += 1
                apply(result)
            } catch {
                guard active else { return }
                let description = explain(error)
                guard active else { return }
                let code = (error as? Failure)?.code ?? "network"
                notice = SocialNotice(title: String(localized: "Det gick inte"), message: description, retry: code == "network" ? command : nil)
                if ["social_conflict", "social_rules", "social_suspended", "not_found"].contains(code) { await refresh() }
            }
        }
    }

    func history(_ id: String, before: Int64? = nil) async throws -> ChatPage {
        guard friend(id) != nil else { throw CancellationError() }
        let page = try await api.chatHistory(id, before: before)
        guard friend(id) != nil, !Task.isCancelled else { throw CancellationError() }
        return page
    }

    func read(_ id: String, through messageID: Int64) async throws {
        guard let person = friend(id), person.unread > 0 else { return }
        let version = revision
        let response: Confirmation = try await api.post("friends/\(id)/read", ["through": messageID])
        guard response.ok else { throw Failure("network") }
        guard active, !Task.isCancelled, version == revision,
              let index = snapshot?.people.firstIndex(where: { $0.id == id }) else { return }
        snapshot?.people[index].unread = 0
    }

    func send(_ content: ChatAttempt.Content, to id: String) {
        guard outbox[id] == nil else { return }
        dispatch(ChatAttempt(content: content), to: id)
    }

    func retry(_ id: String) {
        guard var attempt = outbox[id], attempt.error != nil else { return }
        attempt.error = nil
        dispatch(attempt, to: id)
    }

    func discard(_ id: String) {
        if outbox[id]?.error != nil { outbox[id] = nil }
    }

    private func dispatch(_ attempt: ChatAttempt, to id: String) {
        guard friend(id) != nil else { return }
        outbox[id] = attempt
        Task {
            guard active, outbox[id]?.nonce == attempt.nonce, friend(id) != nil else { return }
            do {
                let message: ChatMessage
                switch attempt.content {
                case .text(let text):
                    message = try await api.post("friends/\(id)/messages", ["text": text, "nonce": attempt.nonce])
                case .challenge:
                    message = try await api.post("friends/\(id)/challenge", ["nonce": attempt.nonce])
                }
                guard active, outbox[id]?.nonce == attempt.nonce, friend(id) != nil else { return }
                outbox[id] = nil
                sent[id] = message
                if offline { await refresh() }
            } catch {
                guard active, outbox[id]?.nonce == attempt.nonce else { return }
                let description = explain(error)
                guard active else { return }
                outbox[id]?.error = description
                if let failure = error as? Failure, ["social_conflict", "social_rules", "social_suspended", "not_found"].contains(failure.code) {
                    await refresh()
                }
            }
        }
    }

    func explain(_ error: Error) -> String {
        switch (error as? Failure)?.code {
        case "unauthorized":
            if active { unauthorized() }
            return String(localized: "Logga in igen.")
        case "account_required": return String(localized: "Logga in för att använda Vänner.")
        case "social_rules": return String(localized: "Du behöver först godkänna reglerna för Vänner.")
        case "social_suspended": return String(localized: "Ditt konto har inte tillgång till Vänner och chatt.")
        case "social_content": return String(localized: "Ändra texten. Undvik länkar, kontaktuppgifter och olämpligt innehåll.")
        case "social_conflict": return String(localized: "Kontrollera vänlistan och koden. Du kan inte lägga till dig själv eller samma vän två gånger.")
        case "social_limit": return String(localized: "Du har nått gränsen just nu. Försök igen senare.")
        case "not_found": return String(localized: "Spelaren eller meddelandet är inte tillgängligt. Kontrollera vänkoden.")
        case "bad_request": return String(localized: "Kontrollera uppgifterna och försök igen.")
        default: return String(localized: "Kunde inte nå spelet. Kontrollera anslutningen.")
        }
    }

    private struct Confirmation: Decodable { let ok: Bool }
}
