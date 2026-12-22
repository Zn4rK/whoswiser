import Foundation

struct FriendsSnapshot: Decodable {
    let code: String
    let agreed, suspended: Bool
    var people: [Friend]

    var badge: Int {
        guard !suspended else { return 0 }
        return people.reduce(0) { count, person in
            switch person.relation {
            case .incoming: count + 1
            case .friend: count + person.unread
            case .outgoing, .blocked: count
            }
        }
    }

    static func normalize(_ input: String) -> String? {
        let code = input.filter { $0 != "-" && $0 != " " }
        guard code.utf8.count == 8, code.utf8.allSatisfy({
            (65...90).contains($0) || (97...122).contains($0) || (48...57).contains($0)
        }) else { return nil }
        return code.uppercased()
    }
}

struct Friend: Decodable, Identifiable {
    enum Relation: String, Decodable { case friend, incoming, outgoing, blocked }
    let id, name: String
    let relation: Relation
    var unread: Int
    let latest: String?
    var latestDuel: Bool? = nil
    var preview: String? { latestDuel == true ? String(localized: "Duellinbjudan") : latest }
    let at: Double
}

enum FriendAction: String {
    case accept, decline, cancel, remove, block, unblock
}

enum ReportReason: String, CaseIterable {
    case harassment, spam, inappropriate, other

    var title: String {
        switch self {
        case .harassment: String(localized: "Trakasserier eller hot")
        case .spam: String(localized: "Spam")
        case .inappropriate: String(localized: "Olämpligt innehåll")
        case .other: String(localized: "Annat")
        }
    }
}

struct ChatMessage: Decodable, Equatable, Identifiable {
    let id: Int64
    let sender, text: String
    let at: Double
    let duelCode: String?

    static func validation(_ text: String) -> String? {
        if text.utf16.count > 500 { return String(localized: "Skriv högst 500 tecken.") }
        if text.components(separatedBy: "\n").count > 5 { return String(localized: "Skriv högst fem rader.") }
        return nil
    }
}

struct ChatPage: Decodable {
    let messages: [ChatMessage]
    let more: Bool
}

struct ChatHistory {
    private(set) var messages: [ChatMessage] = []
    private(set) var more = false

    mutating func update(_ page: ChatPage, older: Bool = false) {
        // A refresh may overlap a history fetch or a sent message. A gap after
        // reconnect needs a clean new page, so no messages get skipped.
        let overlap = !Set(messages.map(\.id)).isDisjoint(with: page.messages.map(\.id))
        if !older, !page.more || !overlap { messages = [] }
        let keptOlderRows = (messages.first?.id ?? .max) < (page.messages.first?.id ?? .min)
        if older || !keptOlderRows { more = page.more }
        var unique = Dictionary(uniqueKeysWithValues: messages.map { ($0.id, $0) })
        for message in page.messages { unique[message.id] = message }
        messages = Array(unique.values.sorted { $0.id < $1.id }.suffix(200))
        if messages.count == 200 { more = false }
    }

    mutating func include(_ sent: ChatMessage) {
        guard !messages.contains(where: { $0.id == sent.id }) else { return }
        messages.append(sent)
        messages.sort { $0.id < $1.id }
        if messages.count > 200 { messages.removeFirst(); more = false }
    }
}

struct ChatAttempt: Equatable {
    enum Content: Equatable { case text(String), challenge }
    let nonce = UUID().uuidString
    let content: Content
    var error: String?
}

func socialTime(_ milliseconds: Double, includeTime: Bool = false) -> String {
    let time = Date(timeIntervalSince1970: milliseconds / 1000)
    if Calendar.current.isDateInToday(time) { return time.formatted(date: .omitted, time: .shortened) }
    return time.formatted(date: .abbreviated, time: includeTime ? .shortened : .omitted)
}
