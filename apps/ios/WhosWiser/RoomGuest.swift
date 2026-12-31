import Foundation
import Security

enum RoomLink {
    private static func code(_ value: String) -> String? {
        guard value.utf8.count == 6, value.utf8.allSatisfy({ $0 < 128 }) else { return nil }
        let upper = value.uppercased()
        return upper.range(of: "^[A-HJKMNP-Z2-9]{6}$", options: .regularExpression) == nil ? nil : upper
    }

    /// The link supplies only a code. It can never set a server, identity or ticket.
    static func parse(_ input: String, origin: URL) -> String? {
        let value = input.trimmingCharacters(in: .whitespacesAndNewlines)
        if let room = code(value) { return room }
        guard let link = URLComponents(string: value),
              link.user == nil, link.password == nil, link.query == nil, link.fragment == nil else { return nil }
        let path = link.percentEncodedPath
        if link.scheme?.lowercased() == "whoswiser", link.host?.lowercased() == "play",
           link.port == nil, path.hasPrefix("/") {
            return code(String(path.dropFirst()))
        }
        guard link.scheme?.lowercased() == origin.scheme, link.host?.lowercased() == origin.host,
              link.port == origin.port, path.hasPrefix("/play/") else { return nil }
        return code(String(path.dropFirst("/play/".count)))
    }
}

/// A guest never owns or sends the account token. Use the same stateless,
/// redirect-free transport as demo requests, always pinned to the current origin.
struct RoomGuest: Equatable {
    let origin: URL
    let code: String
    fileprivate let ticket: String

    static func randomTicket() throws -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else {
            throw Failure("keychain")
        }
        return bytes.map { String(format: "%02x", $0) }.joined()
    }

    func socketRequest() throws -> URLRequest {
        let endpoint = origin.appending(path: "api/rooms/\(code)/ws")
        var parts = URLComponents(url: endpoint, resolvingAgainstBaseURL: false)
        parts?.scheme = origin.scheme == "https" ? "wss" : "ws"
        parts?.queryItems = [URLQueryItem(name: "role", value: "guest")]
        guard let url = parts?.url else { throw Failure("network") }
        var request = URLRequest(url: url, timeoutInterval: 12)
        request.setValue(QuestionLanguage.current, forHTTPHeaderField: QuestionLanguage.header)
        return request
    }

    func socket() throws -> URLSessionWebSocketTask {
        ReviewAccount.network.webSocketTask(with: try socketRequest())
    }

    func identify() throws -> URLSessionWebSocketTask.Message {
        let fields: [String: Any] = ["type": "guest", "ticket": ticket, "mapSupport": true]
        let data = try JSONSerialization.data(withJSONObject: fields)
        return .string(String(decoding: data, as: UTF8.self))
    }

    enum Action {
        case join(String), snapshot, answer(RoomMove), vote(game: Int, categories: [String], count: Int?), leave(game: Int)
    }

    func request(_ action: Action) throws -> URLRequest {
        var path = "rooms/\(code)"
        var fields: [String: Any]?
        switch action {
        case .join(let name):
            path += "/join"
            fields = ["name": name, "mapSupport": true]
        case .snapshot: break
        case .answer(let move):
            guard move.code == code, move.isAnswer else { throw Failure("wrong_question") }
            path += "/\(move.action)"
            fields = move.fields
        case .vote(let game, let categories, let count):
            path += "/vote"
            fields = ["game": game, "categories": categories, "count": count.map { $0 as Any } ?? NSNull()]
        case .leave(let game):
            path += "/leave"
            fields = ["game": game]
        }
        let body = try fields.map { try JSONSerialization.data(withJSONObject: $0) }
        var request = API.request(origin: origin, token: nil, path: path, body: body)
        request.setValue(ticket, forHTTPHeaderField: "X-Room-Ticket")
        request.timeoutInterval = 5
        return request
    }

    func send(_ action: Action) async throws -> Room {
        let (data, response) = try await ReviewAccount.network.data(for: request(action))
        guard let http = response as? HTTPURLResponse else { throw Failure("network") }
        switch http.statusCode {
        case 200: break
        case 401, 403: throw Failure("guest_removed")
        case 404: throw Failure("not_found")
        case 400..<500:
            let failure = try? JSONDecoder().decode(API.ErrorBody.self, from: data)
            let code = failure?.error.code
            throw Failure(code == "unauthorized" ? "guest_removed" : code ?? "network")
        default: throw Failure("network")
        }
        let snapshot = try JSONDecoder().decode(Room.self, from: data)
        guard snapshot.code == code else { throw Failure("network") }
        if case .leave = action { return snapshot }
        guard snapshot.you != nil else { throw Failure("not_found") }
        return snapshot
    }
}

/// Save the ticket *before* joining. If that reply is lost, the next attempt
/// uses the same seat. A kick hides the shortcut but preserves the retired
/// ticket. Only an explicit leave or expiration should allow a new ticket.
@MainActor
final class RoomSeats {
    private struct Entry: Codable {
        let code, ticket: String
        var joined: Date?
    }

    private let origin: URL
    private let secret: DeviceSecret?
    private var entries: [Entry] = []
    private var loaded = false

    init(origin: URL, player: String, persistent: Bool) {
        self.origin = origin
        secret = persistent ? DeviceSecret(account: "room-seats/\(origin.absoluteString)/\(player)") : nil
    }

    private func load() throws {
        if !loaded {
            if let data = try secret?.load() {
                entries = try JSONDecoder().decode([Entry].self, from: data)
            }
            loaded = true
        }
    }

    private func save() throws {
        if entries.isEmpty { secret?.clear() }
        else { try secret?.save(JSONEncoder().encode(entries)) }
    }

    var recent: String? {
        try? load()
        // A rematch can extend a room's lifetime. Hide older shortcuts, but
        // keep their tickets for a player who enters the same code again.
        let cutoff = Date().addingTimeInterval(-4 * 3600)
        return entries.last { ($0.joined ?? .distantPast) >= cutoff }?.code
    }

    func canResume(_ code: String) -> Bool {
        try? load()
        return entries.contains { $0.code == code && $0.joined != nil }
    }

    func seat(for code: String) throws -> RoomGuest {
        guard RoomLink.parse(code, origin: origin) == code else { throw Failure("bad_request") }
        try load()
        if let saved = entries.first(where: { $0.code == code }) {
            return RoomGuest(origin: origin, code: code, ticket: saved.ticket)
        }
        let entry = try Entry(code: code, ticket: RoomGuest.randomTicket())
        let previous = entries
        entries.append(entry)
        if entries.count > 32 { entries.removeFirst() }
        do { try save() }
        catch { entries = previous; throw error }
        return RoomGuest(origin: origin, code: code, ticket: entry.ticket)
    }

    enum Status { case joined, removed, left }

    func update(_ seat: RoomGuest, _ status: Status, at date: Date = Date()) {
        guard let index = entries.firstIndex(where: { $0.code == seat.code && $0.ticket == seat.ticket }) else { return }
        var entry = entries.remove(at: index)
        entry.joined = status == .joined ? date : nil
        if status != .left { entries.append(entry) }
        try? save()
    }

    func clear() {
        entries.removeAll()
        secret?.clear()
    }
}
