import Foundation

/// iOS resolves the preferred app language, including the per-app setting.
/// A TV can use the room language independently of the phone’s interface.
enum AppLanguage: String {
    case sv, en
    static let current = AppLanguage(rawValue: Bundle.main.preferredLocalizations.first ?? "") ?? .sv
    var locale: Locale { Locale(identifier: self == .sv ? "sv_SE" : "en_GB") }

    private final class ResourceMarker {}
    private static let resources = Dictionary(uniqueKeysWithValues: [sv, en].map { language in
        let path = Bundle(for: ResourceMarker.self).path(forResource: language.rawValue, ofType: "lproj")
        return (language, path.flatMap(Bundle.init(path:)) ?? .main)
    })
    var bundle: Bundle { Self.resources[self] ?? .main }

    static func webPage(_ path: String) -> URL {
        URL(string: "https://whoswiser.com")!.appending(path: path)
            .appending(queryItems: [URLQueryItem(name: "lang", value: current.rawValue)])
    }
}

// Wire types follow packages/shared/src/contract.ts. Scores and winners use the player's seat.
struct Player: Decodable {
    let id, name: String
    let provider: Provider?
}
struct Session: Decodable { let user: Player; let token: String }
struct Invite: Decodable {
    let code, duelId, hostName: String
    let joinable, yours: Bool

    /// Accept a code, an app link, or the final URL from the shared invitation.
    /// Never change the API origin or interpret a Couch Quiz link as a duel.
    static func parse(_ input: String, origin: URL) -> String? {
        let value = input.trimmingCharacters(in: .whitespacesAndNewlines)
        let link = value.split(whereSeparator: \.isWhitespace).last.map(String.init) ?? ""
        let prefixes = ["whoswiser://join/", origin.appending(path: "join").absoluteString + "/"]
        let code = prefixes.first(where: { link.hasPrefix($0) }).map { String(link.dropFirst($0.count)) } ?? value
        guard code.utf8.count == 5, code.utf8.allSatisfy({ $0 < 128 }) else { return nil }
        let upper = code.uppercased()
        return upper.range(of: "^[A-HJKMNP-Z2-9]{5}$", options: .regularExpression) == nil ? nil : upper
    }
}

enum Winner: Decodable, Equatable {
    case draw, seat(Int)
    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let n = try? c.decode(Int.self) { self = .seat(n) }
        else if try c.decode(String.self) == "draw" { self = .draw }
        else { throw DecodingError.dataCorruptedError(in: c, debugDescription: "Invalid winner") }
    }
}

enum Mark: String, Decodable { case right, wrong }

struct Duel: Decodable, Identifiable {
    struct Slot: Decodable {
        let topic: String?
        let you, them: Mark?
    }
    struct Round: Decodable {
        let category: String
        let questions: [Slot]
    }
    enum Action: String, Decodable { case pick, play, wait, done }
    private enum CodingKeys: String, CodingKey {
        case id, code, status, players, you, round, totalRounds, rounds, scores, winner, forfeited
        case categoryChoices, deadline, rematchId, question, serverAction = "action"
    }
    let id, code, status: String
    private let serverAction: Action
    let players: [Player]
    let you, round, totalRounds: Int
    let rounds: [Round]
    let scores: [Int]
    let winner: Winner?
    let forfeited: Bool
    let categoryChoices: [String]
    let deadline: Double?
    let rematchId: String?
    let question: OpeningQuestion?
    // Older snapshots could allow the host to play alone. Keep invitations
    // out of “Your turn” and wait for an active, two-player snapshot.
    var awaitingOpponent: Bool { status != "finished" && (status != "active" || players.count != 2) }
    var action: Action { awaitingOpponent ? .wait : serverAction }
    var opponent: String? { players.count == 2 ? players[1 - you].name : nil }
    var score: String { "\(scores[you])–\(scores[1 - you])" }
    var mine: Bool { action == .play || action == .pick }
    var statusLine: String {
        switch action {
        case .pick, .play: String(localized: "Din tur")
        case .wait: awaitingOpponent ? String(localized: "Väntar på en vän") : String(localized: "Väntar på svar")
        case .done:
            switch winner {
            case .draw: String(localized: "Oavgjort")
            case .seat(let n): n == you ? String(localized: "Du vann!") : String(localized: "\(opponent ?? String(localized: "Din vän")) vann")
            case nil: String(localized: "Ingen gick med")
            }
        }
    }
}

struct Question: Decodable, Hashable {
    let round, index, total: Int
    let category, topic, question: String
    let options: [String]
    let startsAt, timeLimitMs, serverNow: Double
}

/// Capture the server offset when the response arrives, before navigation.
struct OpeningQuestion: Hashable, Decodable {
    let value: Question
    let start: ContinuousClock.Instant

    init(from decoder: Decoder) throws {
        value = try Question(from: decoder)
        start = ContinuousClock.now.advanced(by: .milliseconds(value.startsAt - value.serverNow))
    }
}

struct Verdict: Decodable {
    struct Source: Decodable { let title, url: String }
    struct Opponent: Decodable { let choice: Int? }
    struct Stats: Decodable { let correctShare: Double?; let difficulty: String }
    let questionId: String
    let correct, timedOut, done: Bool
    let correctChoice: Int
    let elapsedMs: Double
    let explanation: String?
    let source: Source?
    let opponent: Opponent?
    let stats: Stats?
}

struct ReportResult: Decodable { let accepted: Bool }
struct Pool: Decodable {
    struct Shelf: Decodable {
        let category: String?
        let setsPlayed, setsTotal: Int
    }
    let mixed: Shelf
    let categories: [Shelf]
    let resumeMixed: PoolNext.Ticket?
}
struct PoolNext: Decodable {
    struct Ticket: Decodable {
        let setId: String
        let number, answered, questionCount: Int
        let category: String?
    }
    let ticket: Ticket?
    let question: OpeningQuestion?
}
struct PlayerProgress: Decodable {
    let answered, correct: Int
    let daily: Daily
    let resume: PoolNext.Ticket?
    let best: Best?
    let rivals: [Rival]
    struct Daily: Decodable {
        let date: String
        let completed: Bool
        let ticket: PoolNext.Ticket
        var detail: String {
            if completed { return String(localized: "Klar · Visa resultat") }
            if ticket.answered > 0 { return String(localized: "Fortsätt · \(ticket.answered) av \(ticket.questionCount) svar") }
            return String(localized: "\(ticket.questionCount) frågor · Nytt quiz varje dag")
        }
    }
    struct Best: Decodable {
        let score, questionCount: Int
        let setId: String
        let category: String?
        let timeMs: Double
    }
    struct Rival: Decodable {
        let id: String
        let wins, draws, losses: Int
        var detail: String { String(localized: "Vinster \(wins)  ·  Oavgjorda \(draws)  ·  Förluster \(losses)") }
    }
    static func untilTomorrow(now: Date = .now) -> TimeInterval {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Stockholm")!
        let midnight = calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now))!
        return midnight.timeIntervalSince(now) + 1
    }
}

/// One match can produce several snapshots for the same answer.
struct AnswerRuns {
    struct Receipt {
        let round, index, count: Int
        let awardedAt: ContinuousClock.Instant?
    }
    private var last: [String: Receipt] = [:]
    private var recent: [String] = []

    mutating func record(_ path: String, round: Int, index: Int, correct: Bool,
                         submitted: Bool = true) -> Receipt? {
        let old = last[path]
        if let old {
            guard (round, index) >= (old.round, old.index) else { return nil }
            if round == old.round, index == old.index { return old }
        }
        let continued = old.map {
            (round == $0.round && index == $0.index + 1) || (round == $0.round + 1 && index == 0)
        } ?? false
        let count = !correct ? 0 : continued ? (old?.count ?? 0) + 1 : 1
        let receipt = Receipt(round: round, index: index, count: count,
                              awardedAt: correct && submitted ? .now : nil)
        last[path] = receipt
        recent.removeAll { $0 == path }
        recent.append(path)
        if recent.count > 64 { last.removeValue(forKey: recent.removeFirst()) }
        return receipt
    }
}

enum Collectibles {
    static let avatars = [("Djur", 0), ("Rymden", 0), ("Barn och unga", 0),
                          ("Spel", 3), ("Mat och dryck", 10), ("Mytologi och legender", 15)]
    static let accessories = [("none", 0), ("bloom", 5), ("crown", 20)]
    static func level(_ correct: Int) -> Int { 1 + correct / 10 }
}

struct Standing: Decodable {
    struct Entry: Decodable {
        let question, correctAnswer: String
        let category, topic, yourAnswer: String?
        let timedOut: Bool?
        let elapsedMs: Double?
        let explanation: String?
        let source: Verdict.Source?
        let you: Mark
        let correctShare: Double

        // Older results have a mark but no choice. A missing choice alone
        // does not imply a timeout.
        var mistake: String? {
            guard you == .wrong else { return nil }
            if timedOut == true { return String(localized: "Tiden gick ut") }
            return yourAnswer ?? String(localized: "Fel svar")
        }

        var answerTime: String? {
            guard timedOut != true, let elapsedMs, elapsedMs >= 0 else { return nil }
            return seconds(elapsedMs)
        }

        var note: String? {
            guard let text = explanation?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !text.isEmpty else { return nil }
            return text
        }

        var sourceURL: URL? {
            guard let source, let url = URL(string: source.url),
                  url.scheme == "https", url.host != nil else { return nil }
            return url
        }
    }
    let number, score, players, rank: Int
    let timeMs: Double
    let category: String?
    let percentile: Double?
    let distribution: [Int]
    let questions: [Entry]

    /// The filter keeps question numbers and open cards anchored to the round.
    var missed: [Int] { questions.indices.filter { questions[$0].you == .wrong } }
}
struct Profile: Decodable {
    struct Category: Decodable {
        let category: String
        let answered, correct, level: Int
        let skill, avgMs: Double
        let percentile: Double?
        var record: String {
            answered == 0 ? String(localized: "Nytt för dig") : String(localized: "\(percent(Double(correct) / Double(answered))) rätt • \(answered) svar")
        }
    }
    struct Tally: Decodable { let answered, correct: Int }
    struct Scopes: Decodable { let local, global: Tally }
    let name: String
    let answered, correct: Int
    let strongest, weakest: String?
    let categories: [Category]
    let scopes: Scopes
}
/// The account library is private. A room only receives QuizInfo, never a draft.
struct SofaQuiz: Codable, Equatable, Identifiable {
    struct Item: Codable, Equatable {
        var text = ""
        var choices = Array(repeating: "", count: 4)
        var correct = -1
        var explanation: String?

        var trimmed: Self {
            let detail = explanation?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            return Self(text: text.trimmingCharacters(in: .whitespacesAndNewlines),
                        choices: choices.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) },
                        correct: correct, explanation: detail.isEmpty ? nil : detail)
        }

        var issue: String? {
            let item = trimmed
            if !SofaQuiz.valid(item.text, limit: 180) {
                return String(localized: "Skriv en fråga med 1–180 tecken.")
            }
            if item.choices.count != 4 || !item.choices.allSatisfy({ SofaQuiz.valid($0, limit: 80) }) {
                return String(localized: "Fyll i fyra svar med högst 80 tecken var.")
            }
            let distinct = Set(item.choices.map {
                $0.precomposedStringWithCompatibilityMapping
                    .replacingOccurrences(of: #"[\s\p{Cf}]+"#, with: " ", options: .regularExpression)
                    .trimmingCharacters(in: .whitespaces).lowercased()
            })
            if distinct.count < 4 { return String(localized: "Alla fyra svar måste vara olika.") }
            if !item.choices.indices.contains(correct) { return String(localized: "Markera rätt svar.") }
            if let detail = item.explanation, !SofaQuiz.valid(detail, limit: 240) {
                return String(localized: "Skriv förklaringen på en rad med högst 240 tecken.")
            }
            return nil
        }
    }

    static let maxQuizzes = 12
    static let maxItems = 20
    var id: String?
    var title = ""
    var questions: [Item] = []
    var trimmedTitle: String { title.trimmingCharacters(in: .whitespacesAndNewlines) }
    var validTitle: Bool { Self.valid(trimmedTitle, limit: 48) }
    var isValid: Bool {
        validTitle && (1...Self.maxItems).contains(questions.count) && questions.allSatisfy { $0.issue == nil }
    }
    private static func valid(_ text: String, limit: Int) -> Bool {
        (1...limit).contains(text.utf16.count) &&
            text.rangeOfCharacter(from: .controlCharacters.union(.newlines)) == nil
    }
}

enum YearQuiz {
    static let id = "2026"
    static let available = 1...50
    static let standard = 20
    static let presets = [5, 10, 20, 30, 40, available.upperBound]
}

/// Map coordinates are normalised by the shared renderer. Only the server scores them.
struct RoomMap: Decodable {
    struct Pin: Codable, Equatable {
        let x, y: Double
    }

    struct Target: Decodable {
        let x, y: Double
        let name: String
    }
    struct Guess: Decodable {
        let x, y: Double
        let name: String
        let km: Double
        let correct: Bool
        func distance(in language: AppLanguage) -> String {
            km.formatted(.number.locale(language.locale).precision(.fractionLength(0...1))) + " km"
        }
    }
    let region: String
    let radiusKm: Int
    let pin: Pin?
    let target: Target?
    let guesses: [Guess]?

    func publicView(revealed: Bool) -> Self {
        Self(region: region, radiusKm: radiusKm, pin: nil, target: revealed ? target : nil, guesses: revealed ? guesses : nil)
    }

    /// Whitelist only the geometry needed to draw this view. The isolated web
    /// map never gets the room, names, credentials or answer explanations.
    struct Drawing: Encodable, Equatable {
        struct Marker: Encodable, Equatable {
            let x, y: Double
            let correct: Bool
        }
        let region: String
        let interactive: Bool
        let pin: Pin?
        let target: Pin?
        let guesses: [Marker]?

        init(map: RoomMap, revealed: Bool, shared: Bool, interactive: Bool, draft: Pin? = nil) {
            region = map.region
            self.interactive = interactive && !shared && !revealed && map.pin == nil
            // A private reveal keeps only the submitted pin, so the map can
            // highlight the player's rank. A timed-out draft is never shown.
            pin = shared ? nil : (map.pin ?? (revealed ? nil : draft))
            target = revealed ? map.target.map { Pin(x: $0.x, y: $0.y) } : nil
            guesses = revealed ? map.guesses?.map { Marker(x: $0.x, y: $0.y, correct: $0.correct) } : nil
        }

        func readPin(_ message: String) -> Pin? {
            guard interactive, message.utf8.count <= 256,
                  let point = try? JSONDecoder().decode(Pin.self, from: Data(message.utf8)),
                  (0...1).contains(point.x), (0...1).contains(point.y) else { return nil }
            return point
        }
    }
}

struct Room: Decodable {
    struct QuizInfo: Decodable {
        let kind, title: String
        let id: String?
    }
    enum Phase: String, Decodable { case lobby, question, reveal, finished }
    struct Award: Decodable {
        let kind: String
        let names: [String]
        let value: Int
        func title(in language: AppLanguage) -> String {
            kind == "fastest" ? String(localized: "Snabbast på knappen", bundle: language.bundle)
                : String(localized: "Kvällens skräll", bundle: language.bundle)
        }
        func detail(in language: AppLanguage) -> String {
            if kind == "fastest" {
                return String(format: "%.2f s", locale: language.locale, Double(value) / 1000)
            }
            return value == 1 ? String(localized: "Ensam rätt 1 gång", bundle: language.bundle)
                : String(localized: "Ensam rätt \(value) gånger", bundle: language.bundle)
        }
        func winners(in language: AppLanguage) -> String {
            names.count > 2 ? String(localized: "\(names.count) delar priset", bundle: language.bundle)
                : names.joined(separator: " & ")
        }
    }
    struct Guest: Decodable { let name: String; let score: Int; let choice: Int? }
    struct Voting: Decodable {
        struct Leader: Decodable { let category: String; let votes: Int }
        struct Ballot: Decodable { let categories: [String]; let count: Int? }
        let categories: [String]
        let counts: [Int]
        let leaders: [Leader]
        let voters, maxCount: Int
        let mine: Ballot?
        var summary: String { summary(in: .current) }
        func summary(in language: AppLanguage) -> String {
            if leaders.isEmpty { return CategoryArtwork.label(for: "Blandat", language: language) }
            return leaders.prefix(3).map {
                "\(CategoryArtwork.label(for: $0.category, language: language)) (\($0.votes))"
            }.joined(separator: " · ")
        }
    }
    struct Details: Decodable {
        let explanation: String?
        let source: Verdict.Source?
        let difficulty: String?
        var level: String? { level(in: .current) }
        func level(in language: AppLanguage) -> String? {
            switch difficulty {
            case "easy": String(localized: "Lätt", bundle: language.bundle)
            case "medium": String(localized: "Medel", bundle: language.bundle)
            case "hard": String(localized: "Svår", bundle: language.bundle)
            default: nil
            }
        }
    }
    let code: String
    let phase: Phase
    let game: Int?
    var gameNumber: Int { game ?? 1 }
    let index, total, answered: Int
    let players: [Guest]
    let question: Question?
    let correctChoice: Int?
    let you: String?
    let choice: Int?
    let yourAnswerCorrect: Bool?
    let yourElapsedMs: Double?
    let details: Details?
    let voting: Voting?
    let serverNow: Double
    var awards: [Award]? = nil
    var language: String? = nil
    var quiz: QuizInfo? = nil
    var maps: Bool? = nil
    var mapAvailable: Bool? = nil
    var mapUnsupported: [String]? = nil
    var map: RoomMap? = nil
    var boardLanguage: AppLanguage { language.flatMap(AppLanguage.init(rawValue:)) ?? .current }

    func mapWaitMessage(in language: AppLanguage = .current) -> String? {
        guard mapAvailable == false else { return nil }
        guard let names = mapUnsupported, !names.isEmpty else {
            return String(localized: "Minst en spelare saknar stöd för kartfrågor.", bundle: language.bundle)
        }
        if names.count == 2 {
            return String(localized: "Väntar på \(names[0]) och \(names[1])", bundle: language.bundle)
        }
        let shown = names.prefix(2)
        let list = shown.joined(separator: ", ")
        let more = names.count - shown.count
        return more > 0 ? String(localized: "Väntar på \(list) och \(more) till", bundle: language.bundle)
            : String(localized: "Väntar på \(list)", bundle: language.bundle)
    }

    var selectedYearCount: Int? {
        guard quiz?.kind == YearQuiz.id, YearQuiz.available.contains(total) else { return nil }
        return total
    }

    /// Never infer personal time from the public clock or from a pending tap.
    var answerTime: Double? {
        guard phase == .question || phase == .reveal, you != nil, choice != nil,
              yourAnswerCorrect != nil, let ms = yourElapsedMs, ms.isFinite, ms >= 0 else { return nil }
        return ms
    }

    /// Match the Worker's unauthenticated display view. A playing host receives
    /// their verdict and explanation early, even after reconnecting mid-question.
    var publicDisplay: Room {
        let revealed = phase == .reveal
        let hasQuestion = phase == .question || revealed
        let ballot = voting.map {
            Voting(categories: $0.categories, counts: $0.counts, leaders: $0.leaders,
                   voters: $0.voters, maxCount: $0.maxCount, mine: nil)
        }
        // Scores already include only points from publicly revealed questions.
        let standings = players.map {
            Guest(name: $0.name, score: $0.score, choice: revealed ? $0.choice : nil)
        }
        return Room(code: code, phase: phase, game: game, index: index, total: total,
                    answered: hasQuestion ? answered : 0, players: standings,
                    question: hasQuestion ? question : nil, correctChoice: revealed ? correctChoice : nil,
                    you: nil, choice: nil, yourAnswerCorrect: nil, yourElapsedMs: nil, details: revealed ? details : nil,
                    voting: phase == .lobby && quiz == nil ? ballot : nil, serverNow: serverNow,
                    awards: phase == .finished ? awards : nil, language: language,
                    quiz: quiz.map { QuizInfo(kind: $0.kind, title: $0.title, id: nil) },
                    maps: maps, map: hasQuestion ? map?.publicView(revealed: revealed) : nil)
    }

    /// Scores arrive in descending order. Equal scores share a place on both displays.
    func winnerTitle(in language: AppLanguage) -> String {
        guard let first = players.first else { return String(localized: "Quizet är slut!", bundle: language.bundle) }
        return players.dropFirst().first?.score == first.score
            ? String(localized: "Delad seger!", bundle: language.bundle)
            : String(localized: "\(first.name) vinner!", bundle: language.bundle)
    }

    func rank(at index: Int) -> Int {
        let score = players[index].score
        return (players.firstIndex { $0.score == score } ?? index) + 1
    }

    var myScore: Int { players.first { $0.name == you }?.score ?? 0 }
    var questionCount: String { questionCount(in: .current) }
    func questionCount(in language: AppLanguage) -> String {
        total == 1 ? String(localized: "1 fråga", bundle: language.bundle)
            : String(localized: "\(total) frågor", bundle: language.bundle)
    }
    func advanceTitle(pending: Bool) -> String {
        if pending { return phase == .lobby ? String(localized: "Startar …") : String(localized: "Hämtar …") }
        return phase == .lobby ? String(localized: "Starta quizet") : index + 1 == total ? String(localized: "Visa resultat") : String(localized: "Nästa fråga")
    }
    var revealedGuesses: [RoomMap.Guess] {
        phase == .reveal ? map?.guesses ?? [] : []
    }
    var numberCorrect: Int {
        if map != nil { return revealedGuesses.filter(\.correct).count }
        return players.filter { $0.choice != nil && $0.choice == correctChoice }.count
    }
    func mark(for guest: Guest) -> Mark? {
        if map != nil {
            guard let guess = revealedGuesses.first(where: { $0.name == guest.name }) else { return nil }
            return guess.correct ? .right : .wrong
        }
        return guest.choice.map { $0 == correctChoice ? .right : .wrong }
    }
    func names(for choice: Int?) -> [String] {
        // A missing choice is only a timeout once everyone's answers are public.
        guard phase == .reveal else { return [] }
        if map != nil {
            guard choice == nil else { return [] }
            let answered = Set(revealedGuesses.map(\.name))
            return players.map(\.name).filter { !answered.contains($0) }
        }
        return players.compactMap { $0.choice == choice ? $0.name : nil }
    }

    func answerText(for guest: Guest) -> String {
        if map != nil, let guess = revealedGuesses.first(where: { $0.name == guest.name }) {
            return guess.distance(in: .current)
        }
        guard let choice = guest.choice, let question, question.options.indices.contains(choice) else {
            return String(localized: "Inget svar")
        }
        return "\(["A","B","C","D"][choice]) · \(question.options[choice])"
    }
}

func percent(_ share: Double) -> String {
    share.formatted(.percent.locale(AppLanguage.current.locale).precision(.fractionLength(0)))
}
func seconds(_ ms: Double) -> String {
    (ms / 1000).formatted(.number.locale(AppLanguage.current.locale).precision(.fractionLength(1))) + " s"
}
