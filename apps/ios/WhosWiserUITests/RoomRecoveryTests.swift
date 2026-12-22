import XCTest

final class RoomRecoveryTests: XCTestCase {
    @MainActor
    func testSuspensionCanRestartTheSameMoveWithoutSendingItTwice() async throws {
        let move = RoomMove(code: "ABC123", game: 2, index: 4, choice: 1)
        var link = RoomRecovery()
        var sent: [RoomMove] = []
        let send: @MainActor (RoomMove) async -> Void = { sent.append($0) }
        link.received(socket: true)
        let first = try XCTUnwrap(link.deliver(move, send: send))
        XCTAssertEqual(first, link.deliver(move, send: send))
        // Suspend before the queued send starts. A reconnect may happen within
        // the same view update, so it must not depend on observing an empty slot.
        link.suspend()
        XCTAssertTrue(first.isCancelled)
        XCTAssertNil(link.deliver(move, send: send))
        link.received(socket: false)
        let resumed = try XCTUnwrap(link.deliver(move, send: send))
        XCTAssertNotEqual(first, resumed)
        link.received(socket: true)
        XCTAssertEqual(resumed, link.deliver(move, send: send))
        await first.value
        await resumed.value
        XCTAssertEqual(sent, [move])
        link.cancelDelivery()
    }

    func testResumeRequiresNewSnapshotEvenWithPendingMove() {
        let next = RoomMove(code: "ABC123", game: 2, index: 4)
        var link = RoomRecovery()
        link.received(socket: true)
        XCTAssertEqual(link.route(for: next), .socket)
        link.suspend()
        XCTAssertEqual(link.route(for: next), .wait)
        link.received(socket: false)
        XCTAssertEqual(link.route(for: next), .http)
        link.received(socket: true)
        XCTAssertEqual(link.route(for: next), .socket)
    }

    func testQuietLobbyUsesHTTPOnTapAndNeverStartsLate() {
        let connected = ContinuousClock.now
        let tap = connected.advanced(by: .seconds(90))
        var link = RoomRecovery()
        link.received(socket: true, now: connected)
        let start = RoomMove(code: "ABC123", game: 1, index: -1, now: tap)
        XCTAssertEqual(link.route(for: start, now: tap), .http)
        link.suspend()
        link.received(socket: true, now: tap.advanced(by: .seconds(15)))
        XCTAssertEqual(link.route(for: start, now: tap.advanced(by: .seconds(15))), .expired)
    }

    func testLostAdvanceAcknowledgementCannotSkipQuestionOrStartRematch() {
        let next = RoomMove(code: "ABC123", game: 2, index: 4)
        func retry(_ code: String, _ game: Int, _ index: Int, _ open: Bool) -> Bool {
            next.stillOpen(code: code, game: game, index: index, canAnswer: false, canAdvance: open)
        }
        XCTAssertTrue(retry("ABC123", 2, 4, true))
        XCTAssertFalse(retry("ABC123", 2, 5, true))
        XCTAssertFalse(retry("ABC123", 3, 4, true))
        XCTAssertFalse(retry("ABC123", 2, 4, false))
        XCTAssertFalse(retry("DEF456", 2, 4, true))
    }

    func testLostAnswerAcknowledgementPreservesChoiceUntilLocked() throws {
        let pick = RoomMove(code: "ABC123", game: 3, index: 1, choice: 2)
        XCTAssertTrue(pick.stillOpen(code: "ABC123", game: 3, index: 1, canAnswer: true, canAdvance: false))
        XCTAssertFalse(pick.stillOpen(code: "ABC123", game: 3, index: 1, canAnswer: false, canAdvance: false))
        XCTAssertFalse(pick.stillOpen(code: "ABC123", game: 3, index: 2, canAnswer: true, canAdvance: false))
        XCTAssertEqual(pick.fields, ["game": 3, "index": 1, "choice": 2])
        let next = RoomMove(code: pick.code, game: 3, index: 1)
        XCTAssertEqual(next.fields, ["game": 3, "index": 1])
        for move in [pick, next] {
            let body = try JSONSerialization.jsonObject(with: Data(move.message().utf8))
            var socket = try XCTUnwrap(body as? [String: Any])
            XCTAssertEqual(socket.removeValue(forKey: "type") as? String, move.choice == nil ? "next" : "answer")
            XCTAssertEqual(socket as? [String: Int], move.fields)
        }
    }

    func testReconnectBackoffIsBounded() {
        XCTAssertEqual(RoomRecovery.delay(after: 0), .milliseconds(250))
        XCTAssertEqual(RoomRecovery.delay(after: 1), .seconds(1))
        XCTAssertEqual(RoomRecovery.delay(after: 3), .seconds(4))
        XCTAssertEqual(RoomRecovery.delay(after: 1_000), .seconds(30))
    }
}

final class RoomDisplayTests: XCTestCase {
    // Include private fields and stale data from other phases deliberately.
    // The display should trust the server phase, even on a late snapshot.
    private func host(_ phase: Room.Phase, players: [Room.Guest] = [
        .init(name: "Alex", score: 2, choice: 1), .init(name: "Mira", score: 1, choice: nil)
    ]) -> Room {
        Room(code: "ABC234", phase: phase, game: 3, index: 2, total: 7, answered: 1,
             players: players,
             question: .init(round: 0, index: 2, total: 7, category: "Musik", topic: "Rock",
                             question: "Vilket år?", options: ["1990", "1991", "1992", "1993"],
                             startsAt: 1000, timeLimitMs: 20000, serverNow: 3000),
             correctChoice: 1, you: "Alex", choice: 1, yourAnswerCorrect: true, yourElapsedMs: 1410,
             details: .init(explanation: "År 1991", source: nil, difficulty: "easy"),
             voting: .init(categories: ["Musik", "Djur"], counts: [5, 10],
                           leaders: [.init(category: "Musik", votes: 2)], voters: 3, maxCount: 30,
                           mine: .init(categories: ["Djur"], count: 7)), serverNow: 3000)
    }

    func testAirPlayUsesTheRoomLanguageAndKeepsNamesAndIds() throws {
        var lobby = host(.lobby)
        lobby.language = "en"
        let snapshot = lobby.publicDisplay
        XCTAssertEqual(snapshot.boardLanguage, .en)
        XCTAssertEqual(snapshot.voting?.summary(in: snapshot.boardLanguage), "Music (2)")
        XCTAssertEqual(snapshot.voting?.leaders.first?.category, "Musik")
        XCTAssertEqual(snapshot.questionCount(in: .en), "7 questions")
        XCTAssertEqual(host(.finished).winnerTitle(in: .en), "Alex wins!")
        XCTAssertEqual(host(.finished).winnerTitle(in: .sv), "Alex vinner!")
        XCTAssertEqual(host(.reveal).details?.level(in: .en), "Easy")
    }

    func testRoomAwardsAreOnlyPublicAtTheEnd() {
        for phase in [Room.Phase.lobby, .question, .reveal, .finished] {
            var room = host(phase)
            room.awards = [.init(kind: "fastest", names: ["Alex", "Mira"], value: 1234)]
            let shown = room.publicDisplay.awards
            if phase == .finished {
                XCTAssertEqual(shown?.first?.winners(in: .sv), "Alex & Mira")
                XCTAssertEqual(shown?.first?.detail(in: .sv), "1,23 s")
            } else {
                XCTAssertNil(shown)
            }
        }
    }

    func testWinnerAndTiedRanksMatchOnBothScreens() {
        let room = host(.finished, players: [
            .init(name: "Mira", score: 5, choice: nil), .init(name: "Alex", score: 5, choice: nil),
            .init(name: "Noel", score: 3, choice: nil)
        ])
        for board in [room, room.publicDisplay] {
            XCTAssertEqual(board.winnerTitle(in: .sv), "Delad seger!")
            XCTAssertEqual(board.players.indices.map { board.rank(at: $0) }, [1, 1, 3])
        }
        XCTAssertEqual(host(.finished).winnerTitle(in: .sv), "Alex vinner!")
        XCTAssertEqual(host(.finished, players: []).winnerTitle(in: .sv), "Quizet är slut!")
    }

    func testOnlyAConfirmedPersonalAnswerHasATime() throws {
        XCTAssertEqual(host(.question).answerTime, 1410)
        XCTAssertEqual(host(.reveal).answerTime, 1410)
        XCTAssertNil(host(.lobby).answerTime)
        XCTAssertNil(host(.finished).answerTime)
        XCTAssertEqual(seconds(1410), AppLanguage.current == .sv ? "1,4 s" : "1.4 s")
        let fields = """
        {"code":"ABC234","phase":"question","index":0,"total":4,"answered":1,"players":[],
         "serverNow":3000,"you":"Mira","choice":1,"yourAnswerCorrect":false}
        """
        let existing = try JSONDecoder().decode(Room.self, from: Data(fields.utf8))
        XCTAssertNil(existing.answerTime)
        let timed = fields.replacingOccurrences(of: "}", with: ",\"yourElapsedMs\":1500}")
        let missed = timed.replacingOccurrences(of: "\"choice\":1", with: "\"choice\":null")
        XCTAssertEqual(try JSONDecoder().decode(Room.self, from: Data(timed.utf8)).answerTime, 1500)
        XCTAssertNil(try JSONDecoder().decode(Room.self, from: Data(missed.utf8)).answerTime)
    }

    func testDisplayNeverIdentifiesTheHostOrShowsTheirBallot() throws {
        for phase in [Room.Phase.lobby, .question, .reveal, .finished] {
            let tv = host(phase).publicDisplay
            XCTAssertNil(tv.you)
            XCTAssertNil(tv.choice)
            XCTAssertNil(tv.yourAnswerCorrect)
            XCTAssertNil(tv.yourElapsedMs)
            XCTAssertNil(tv.answerTime)
            XCTAssertNil(tv.voting?.mine)
            if phase == .lobby {
                let tally = try XCTUnwrap(tv.voting)
                XCTAssertEqual(tally.voters, 3)
                XCTAssertEqual(tally.summary(in: .sv), "Musik (2)")
            } else {
                XCTAssertNil(tv.voting)
            }
            XCTAssertEqual(tv.players.map(\.name), ["Alex", "Mira"])
            XCTAssertEqual(tv.players.map(\.score), [2, 1])
        }
    }

    func testDisplayWithholdsAllChoicesAndExplanationUntilReveal() {
        for phase in [Room.Phase.lobby, .question, .finished] {
            let phone = host(phase)
            let tv = phone.publicDisplay
            XCTAssertTrue(tv.players.allSatisfy { $0.choice == nil })
            XCTAssertNil(tv.correctChoice)
            XCTAssertNil(tv.details)
            XCTAssertEqual(tv.question, phase == .question ? phone.question : nil)
            XCTAssertEqual(tv.answered, phase == .question ? 1 : 0)
            XCTAssertEqual(phone.choice, 1)
            XCTAssertEqual(phone.details?.explanation, "År 1991")
        }
    }

    func testRevealIncludesPublicChoicesAndTimeouts() {
        let tv = host(.reveal).publicDisplay
        XCTAssertEqual(tv.correctChoice, 1)
        XCTAssertEqual(tv.names(for: 1), ["Alex"])
        XCTAssertEqual(tv.names(for: nil), ["Mira"])
        XCTAssertEqual(tv.numberCorrect, 1)
        XCTAssertEqual(tv.details?.explanation, "År 1991")
    }
}
