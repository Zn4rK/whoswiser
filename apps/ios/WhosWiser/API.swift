import Foundation
import Security

enum Settings {
    static var testing: Bool {
        #if DEBUG && targetEnvironment(simulator)
        ProcessInfo.processInfo.arguments.contains("--local-smoke-test")
        #else
        false
        #endif
    }
    static let title = Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "Who’s Wiser?"
    static var castID: String {
        guard !testing, let id = Bundle.main.object(forInfoDictionaryKey: "CastAppID") as? String else { return "" }
        if id == "DF92C4B2" && origin.absoluteString != "https://whoswiser.com" { return "" }
        return id
    }
    static let origin = testing ? URL(string: "http://127.0.0.1:8787")! :
        URL(string: Bundle.main.object(forInfoDictionaryKey: "APIOrigin") as! String)!
    static var isLoopback: Bool { ["127.0.0.1", "localhost", "::1"].contains(origin.host) }
}

/// Follow the app language until a player explicitly chooses a different question language.
/// The Worker picks the text per player, so opponents can read the same question in different languages.
struct QuestionLanguage: Decodable, Hashable, Identifiable {
    let id: String
    let name: String

    static let key = "questionLanguage"
    static let header = "X-Question-Language"
    static let automatic = ""
    /// Shown until the Worker's own list has loaded, or when it can't be reached.
    static let builtIn = [QuestionLanguage(id: "sv", name: "Svenska"), QuestionLanguage(id: "en", name: "English")]
    static var current: String {
        let saved = UserDefaults.standard.string(forKey: key) ?? automatic
        return saved == automatic ? AppLanguage.current.rawValue : saved
    }
}

struct Failure: LocalizedError {
    let code: String
    init(_ code: String) { self.code = code }
    var errorDescription: String? {
        switch code {
        case "app_required": String(localized: "Uppdatera appen för att leda soffquizet.")
        case "unauthorized": String(localized: "Din spelsession har gått ut. Logga in igen.")
        case "account_required": String(localized: "Båda spelarna behöver ett konto. Logga in med Apple eller Google för att fortsätta.")
        case "account_exists": String(localized: "Du har redan ett konto med den inloggningen. Din gästprofil finns kvar.")
        case "auth_unavailable": String(localized: "Den här inloggningen är inte tillgänglig än.")
        case "auth_failed": String(localized: "Inloggningen kunde inte slutföras. Försök igen.")
        case "not_found": String(localized: "Spelet hittades inte. Kontrollera koden.")
        case "duel_full": String(localized: "Duellen är redan full.")
        case "duel_finished": String(localized: "Den här duellen är avslutad.")
        case "not_your_turn": String(localized: "Det är inte din tur just nu.")
        case "set_finished": String(localized: "Du har spelat alla omgångar här!")
        case "invalid_category": String(localized: "Det här ämnet är inte tillgängligt just nu.")
        case "no_open_question", "wrong_question": String(localized: "Frågan är redan stängd.")
        case "bad_request": String(localized: "Kontrollera uppgifterna och försök igen.")
        case "keychain": String(localized: "Kunde inte spara spelaren på din enhet.")
        default: String(localized: "Kunde inte nå spelet. Kontrollera anslutningen och försök igen.")
        }
    }
}

struct DeviceSecret {
    let account: String
    private var query: [String: Any] { [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: Bundle.main.bundleIdentifier!,
        kSecAttrAccount as String: account
    ] }
    func load() throws -> Data? {
        var parameters = query
        parameters[kSecReturnData as String] = true
        var item: CFTypeRef?
        let status = SecItemCopyMatching(parameters as CFDictionary, &item)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = item as? Data else { throw Failure("keychain") }
        return data
    }
    func save(_ bytes: Data) throws {
        let data = [kSecValueData as String: bytes] as [String: Any]
        let status = SecItemUpdate(query as CFDictionary, data as CFDictionary)
        if status == errSecSuccess { return }
        var values = query.merging(data) { _, rhs in rhs }
        values[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        guard status == errSecItemNotFound, SecItemAdd(values as CFDictionary, nil) == errSecSuccess
        else { throw Failure("keychain") }
    }
    func clear() { SecItemDelete(query as CFDictionary) }
}

// One credential per Worker origin. A local development build never reuses a production token.
enum Credential {
    private static let secret = DeviceSecret(account: Settings.origin.absoluteString)
    static func load() -> SessionTokens? {
        guard !Settings.testing, let data = try? secret.load() else { return nil }
        return SessionTokens.read(data)
    }
    static func save(_ value: SessionTokens) throws {
        if !Settings.testing { try secret.save(JSONEncoder().encode(value)) }
    }
    static func clear() { if !Settings.testing { secret.clear() } }
}

/// Keep preassigned demo accounts on their own Worker. Never reuse cookies,
/// saved credentials or redirected requests, including during sign-in.
enum ReviewAccount {
    static let origin = URL(string: "https://whoswiser-review.eagerpatch.workers.dev")!
    static let prefix = "review.ww."

    private final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask,
                        willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest,
                        completionHandler: @escaping (URLRequest?) -> Void) {
            completionHandler(nil)
        }
    }

    static let network: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.urlCredentialStorage = nil
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.urlCache = nil
        return URLSession(configuration: config, delegate: NoRedirects(), delegateQueue: nil)
    }()

    static func request(username: String, password: String) throws -> URLRequest {
        let body = try JSONEncoder().encode(["username": username, "password": password])
        return API.request(origin: origin, token: nil, path: "review/login", body: body)
    }

    static func login(username: String, password: String) async throws -> Session {
        let (data, response) = try await network.data(for: request(username: username, password: password))
        guard let http = response as? HTTPURLResponse else { throw Failure("network") }
        guard http.statusCode == 200 else {
            throw Failure([400, 401, 403].contains(http.statusCode) ? "auth_failed" : "network")
        }
        let session = try JSONDecoder().decode(Session.self, from: data)
        guard valid(session) else { throw Failure("auth_failed") }
        return session
    }

    static func valid(_ session: Session) -> Bool {
        session.user.provider == .review && session.token.hasPrefix(prefix) &&
            session.token.utf8.count == prefix.utf8.count + 43 &&
            session.token.dropFirst(prefix.count).range(of: "^[A-Za-z0-9_-]{43}$", options: .regularExpression) != nil
    }
}

struct API {
    let token: String?
    var isReview: Bool { token?.hasPrefix(ReviewAccount.prefix) == true }
    var origin: URL { isReview ? ReviewAccount.origin : Settings.origin }
    var castAvailable: Bool { !isReview && !Settings.castID.isEmpty }
    private var network: URLSession { isReview ? ReviewAccount.network : .shared }

    func invite(_ code: String) -> URL { origin.appending(path: "join").appending(component: code) }
    // Some share extensions drop the separate message field of a URL.
    // Send instructions, code and clickable URL as one text item.
    func duelInvitation(_ code: String, language: AppLanguage = .current) -> String {
        let instructions = String(localized: "Jag utmanar dig i \(Settings.title)\nÖppna länken på mobilen och ladda ner appen om du saknar den. Logga in med Apple eller Google och ange duellkoden \(code).",
                                  bundle: language.bundle)
        return instructions + "\n" + invite(code).absoluteString
    }

    func guest(_ code: String) -> URL { origin.appending(path: "play").appending(component: code) }

    func get<T: Decodable>(_ path: String) async throws -> T {
        try await request(path, body: nil)
    }

    func post<T: Decodable>(_ path: String, _ json: [String: Any] = [:]) async throws -> T {
        try await request(path, body: JSONSerialization.data(withJSONObject: json))
    }

    /// Only duel and pool answers negotiate NDJSON. Older Workers return a single JSON verdict.
    func answer(_ path: String, round: Int, index: Int, choice: Int?,
                receive: @MainActor (Verdict) -> Void) async throws {
        let shown: Any = choice.map { $0 as Any } ?? NSNull()
        let body = try JSONSerialization.data(withJSONObject: ["round": round, "index": index, "choice": shown])
        var request = makeRequest("\(path)/answer", body: body)
        request.setValue("application/x-ndjson", forHTTPHeaderField: "Accept")
        let (bytes, response) = try await network.bytes(for: request)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200,
              http.mimeType?.lowercased() == "application/x-ndjson" else {
            var data = Data()
            for try await byte in bytes { data.append(byte) }
            let verdict: Verdict = try decode(data, response)
            await receive(verdict)
            return
        }

        var lines = bytes.lines.makeAsyncIterator()
        let decoder = JSONDecoder()
        guard let first = try await lines.next() else { throw Failure("network") }
        let verdict = try decoder.decode(Verdict.self, from: Data(first.utf8))
        await receive(verdict)

        // The answer is final. A missing, malformed or interrupted statistics frame
        // must never prompt the player to submit the answer again.
        guard !Task.isCancelled, let second = try? await lines.next(),
              let enriched = try? decoder.decode(Verdict.self, from: Data(second.utf8)),
              enriched.questionId == verdict.questionId, enriched.stats != nil else { return }
        await receive(enriched)
    }

    func roomSocket(_ code: String) throws -> URLSessionWebSocketTask {
        try socket("rooms/\(code)/ws")
    }

    func saveQuiz(_ quiz: SofaQuiz) async throws -> SofaQuiz {
        guard quiz.isValid else { throw Failure("bad_request") }
        let payload = SofaQuiz(id: quiz.id, title: quiz.trimmedTitle, questions: quiz.questions.map(\.trimmed))
        return try await request("rooms/quizzes", body: JSONEncoder().encode(payload))
    }

    static func quizFields(game: Int, id: String?, count: Int?) throws -> [String: Any] {
        let value: Any = id.map { $0 as Any } ?? NSNull()
        var fields: [String: Any] = ["game": game, "quizId": value]
        if id == YearQuiz.id {
            guard let count, YearQuiz.available.contains(count) else { throw Failure("bad_request") }
            fields["count"] = count
        }
        return fields
    }

    func selectQuiz(_ id: String?, in room: Room, count: Int? = nil) async throws -> Room {
        let fields = try Self.quizFields(game: room.gameNumber, id: id, count: count)
        return try await post("rooms/\(room.code)/quiz", fields)
    }

    // Keep recovery well within the timer. These operations are safe to retry.
    func roomSnapshot(_ code: String) async throws -> Room {
        try await roomRequest("rooms/\(code)", body: nil)
    }

    func send(_ move: RoomMove) async throws -> Room {
        try await roomRequest("rooms/\(move.code)/\(move.action)",
                              body: JSONSerialization.data(withJSONObject: move.fields))
    }

    private func roomRequest(_ path: String, body: Data?) async throws -> Room {
        var request = makeRequest(path, body: body)
        request.timeoutInterval = 4
        let (data, response) = try await network.data(for: request)
        if let status = (response as? HTTPURLResponse)?.statusCode, status >= 500 { throw Failure("network") }
        return try decode(data, response)
    }

    func friendsSocket() throws -> URLSessionWebSocketTask { try socket("friends/ws") }

    private func socket(_ path: String) throws -> URLSessionWebSocketTask {
        let endpoint = origin.appendingPathComponent("api/\(path)")
        var components = URLComponents(url: endpoint, resolvingAgainstBaseURL: false)
        components?.scheme = endpoint.scheme == "https" ? "wss" : "ws"
        guard let url = components?.url, let token else { throw Failure("unauthorized") }
        var request = URLRequest(url: url, timeoutInterval: 12)
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("ios", forHTTPHeaderField: "X-WhosWiser-Client")
        request.setValue(QuestionLanguage.current, forHTTPHeaderField: QuestionLanguage.header)
        return network.webSocketTask(with: request)
    }

    func chatHistory(_ id: String, before: Int64?) async throws -> ChatPage {
        var request = makeRequest("friends/\(id)/messages", body: nil)
        if let before {
            request.url = request.url?.appending(queryItems: [URLQueryItem(name: "before", value: String(before))])
        }
        let (data, response) = try await network.data(for: request)
        return try decode(data, response)
    }

    func makeRequest(_ path: String, body: Data?) -> URLRequest {
        Self.request(origin: origin, token: token, path: path, body: body)
    }

    static func request(origin: URL, token: String?, path: String, body: Data?) -> URLRequest {
        let endpoint = origin.appendingPathComponent("api").appendingPathComponent(path)
        var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12)
        request.httpMethod = body == nil ? "GET" : "POST"
        request.setValue("ios", forHTTPHeaderField: "X-WhosWiser-Client")
        request.setValue(QuestionLanguage.current, forHTTPHeaderField: QuestionLanguage.header)
        request.httpBody = body
        if body != nil { request.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        return request
    }

    private func request<T: Decodable>(_ path: String, body: Data?) async throws -> T {
        let (data, response) = try await network.data(for: makeRequest(path, body: body))
        return try decode(data, response)
    }

    private func decode<T: Decodable>(_ data: Data, _ response: URLResponse) throws -> T {
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            let error = try? JSONDecoder().decode(ErrorBody.self, from: data)
            throw Failure(error?.error.code ?? "network")
        }
        return try JSONDecoder().decode(T.self, from: data)
    }

    struct ErrorBody: Decodable {
        struct Detail: Decodable { let code: String }
        let error: Detail
    }
}
