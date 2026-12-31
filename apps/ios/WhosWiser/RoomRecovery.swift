import Foundation

/// Only advance and answer commands can be replayed. The Worker checks both game and
/// index before advancing, and the first answer is final for a particular slot.
struct RoomMove: Equatable {
    let code: String
    let game, index: Int
    let choice: Int?
    let pin: RoomMap.Pin?
    let created: ContinuousClock.Instant

    init(code: String, game: Int, index: Int, choice: Int? = nil, pin: RoomMap.Pin? = nil,
         now: ContinuousClock.Instant = .now) {
        self.code = code
        self.game = game
        self.index = index
        self.choice = choice
        self.pin = pin
        self.created = now
    }

    var isAnswer: Bool { choice != nil || pin != nil }
    var action: String { pin != nil ? "pin" : choice == nil ? "next" : "answer" }
    var fields: [String: Any] {
        var body: [String: Any] = ["game": game, "index": index]
        if let pin {
            body["x"] = pin.x
            body["y"] = pin.y
        } else if let choice { body["choice"] = choice }
        return body
    }

    func message() throws -> String {
        var command: [String: Any] = fields
        command["type"] = action
        return String(decoding: try JSONSerialization.data(withJSONObject: command), as: UTF8.self)
    }

    func stillOpen(code: String, game: Int, index: Int, canAnswer: Bool, canAdvance: Bool) -> Bool {
        self.code == code && self.game == game && self.index == index &&
            (isAnswer ? canAnswer : canAdvance)
    }
}

/// A foreground session needs a snapshot before sending anything. A quiet
/// lobby costs no requests. Its next tap can bypass a half-open connection.
struct RoomRecovery {
    enum Route: Equatable { case wait, socket, http, expired }
    private(set) var ready = false
    private var lastFrame: ContinuousClock.Instant?
    private var delivery: (move: RoomMove, task: Task<Void, Never>)?

    mutating func suspend() {
        cancelDelivery()
        ready = false
        lastFrame = nil
    }

    mutating func cancelDelivery() {
        delivery?.task.cancel()
        delivery = nil
    }

    // Both taps and fresh snapshots may request the same move. Only a suspension
    // or a new command should replace its in-flight socket/HTTP attempt.
    @MainActor
    @discardableResult
    mutating func deliver(_ move: RoomMove, send: @escaping @MainActor (RoomMove) async -> Void) -> Task<Void, Never>? {
        guard ready else { return nil }
        if let delivery, delivery.move == move { return delivery.task }
        cancelDelivery()
        let task = Task(priority: .userInitiated) {
            guard !Task.isCancelled else { return }
            await send(move)
        }
        delivery = (move, task)
        return task
    }

    mutating func received(socket: Bool, now: ContinuousClock.Instant = .now) {
        ready = true
        lastFrame = socket ? now : nil
    }

    func route(for move: RoomMove, now: ContinuousClock.Instant = .now) -> Route {
        // Never start or advance a quiz unexpectedly after a long interruption.
        if !move.isAnswer && move.created.duration(to: now) >= .seconds(10) { return .expired }
        guard ready else { return .wait }
        if let lastFrame, lastFrame.duration(to: now) < .seconds(45) { return .socket }
        return .http
    }

    static func delay(after failures: Int) -> Duration {
        if failures <= 0 { return .milliseconds(250) }
        return .seconds(min(30, 1 << min(5, failures - 1)))
    }
}
