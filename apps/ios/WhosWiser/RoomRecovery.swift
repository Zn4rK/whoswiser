import Foundation

/// Only these two commands can be replayed. The Worker checks both game and
/// index before advancing, and the first answer is final for a particular slot.
struct RoomMove: Equatable {
    let code: String
    let game, index: Int
    let choice: Int?
    let created: ContinuousClock.Instant

    init(code: String, game: Int, index: Int, choice: Int? = nil, now: ContinuousClock.Instant = .now) {
        self.code = code
        self.game = game
        self.index = index
        self.choice = choice
        self.created = now
    }

    var action: String { choice == nil ? "next" : "answer" }
    var fields: [String: Int] {
        var body = ["game": game, "index": index]
        body["choice"] = choice
        return body
    }

    func message() throws -> String {
        var command: [String: Any] = fields
        command["type"] = action
        return String(decoding: try JSONSerialization.data(withJSONObject: command), as: UTF8.self)
    }

    func stillOpen(code: String, game: Int, index: Int, canAnswer: Bool, canAdvance: Bool) -> Bool {
        self.code == code && self.game == game && self.index == index &&
            (choice == nil ? canAdvance : canAnswer)
    }
}

/// A foreground session needs a snapshot before sending anything. A quiet
/// lobby costs no requests. Its next tap can bypass a half-open connection.
struct RoomRecovery {
    enum Route: Equatable { case wait, socket, http, expired }
    private(set) var ready = false
    private var lastFrame: ContinuousClock.Instant?

    mutating func suspend() {
        ready = false
        lastFrame = nil
    }

    mutating func received(socket: Bool, now: ContinuousClock.Instant = .now) {
        ready = true
        lastFrame = socket ? now : nil
    }

    func route(for move: RoomMove, now: ContinuousClock.Instant = .now) -> Route {
        // Never start or advance a quiz unexpectedly after a long interruption.
        if move.choice == nil && move.created.duration(to: now) >= .seconds(10) { return .expired }
        guard ready else { return .wait }
        if let lastFrame, lastFrame.duration(to: now) < .seconds(45) { return .socket }
        return .http
    }

    static func delay(after failures: Int) -> Duration {
        if failures <= 0 { return .milliseconds(250) }
        return .seconds(min(30, 1 << min(5, failures - 1)))
    }
}
