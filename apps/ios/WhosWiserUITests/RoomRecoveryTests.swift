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
        XCTAssertEqual(pick.fields as? [String: Int], ["game": 3, "index": 1, "choice": 2])
        let next = RoomMove(code: pick.code, game: 3, index: 1)
        XCTAssertEqual(next.fields as? [String: Int], ["game": 3, "index": 1])
        for move in [pick, next] {
            let body = try JSONSerialization.jsonObject(with: Data(move.message().utf8))
            var socket = try XCTUnwrap(body as? [String: Any])
            XCTAssertEqual(socket.removeValue(forKey: "type") as? String, move.choice == nil ? "next" : "answer")
            XCTAssertEqual(socket as NSDictionary, move.fields as NSDictionary)
        }
    }

    func testPinRetriesAsAnAnswerAndNeverAdvances() throws {
        let move = RoomMove(code: "ABC123", game: 3, index: 1, pin: .init(x: 0.125, y: 0.75))
        XCTAssertTrue(move.stillOpen(code: "ABC123", game: 3, index: 1, canAnswer: true, canAdvance: false))
        XCTAssertFalse(move.stillOpen(code: "ABC123", game: 3, index: 1, canAnswer: false, canAdvance: true))
        XCTAssertFalse(move.stillOpen(code: "ABC123", game: 3, index: 2, canAnswer: true, canAdvance: false))
        let body = try JSONSerialization.jsonObject(with: Data(move.message().utf8))
        XCTAssertEqual(body as? NSDictionary, ["type": "pin", "game": 3, "index": 1, "x": 0.125, "y": 0.75])
    }

    func testReconnectBackoffIsBounded() {
        XCTAssertEqual(RoomRecovery.delay(after: 0), .milliseconds(250))
        XCTAssertEqual(RoomRecovery.delay(after: 1), .seconds(1))
        XCTAssertEqual(RoomRecovery.delay(after: 3), .seconds(4))
        XCTAssertEqual(RoomRecovery.delay(after: 1_000), .seconds(30))
    }
}

final class RoomDisplayTests: XCTestCase {
    func testYearQuizCountOnlyTravelsWithTheYearSelection() throws {
        XCTAssertEqual(YearQuiz.standard, 20)
        XCTAssertEqual(YearQuiz.presets, [5, 10, 20, 30, 40, 50])
        for count in 1...50 {
            let fields = try API.quizFields(game: 3, id: "2026", count: count)
            XCTAssertEqual(fields["game"] as? Int, 3)
            XCTAssertEqual(fields["quizId"] as? String, "2026")
            XCTAssertEqual(fields["count"] as? Int, count)
        }
        for count: Int? in [nil, 0, 51] {
            XCTAssertThrowsError(try API.quizFields(game: 3, id: "2026", count: count))
        }
        let voting = try API.quizFields(game: 3, id: nil, count: 13)
        XCTAssertNil(voting["count"])
        XCTAssertTrue(voting["quizId"] is NSNull)
        let saved = try API.quizFields(game: 3, id: UUID().uuidString, count: 13)
        XCTAssertNil(saved["count"])
    }

    func testYearQuizRestoresCountAndAirPlayKeepsFiftiethQuestion() throws {
        let data = Data(#"{"code":"ABC234","phase":"question","game":3,"index":49,"total":50,"answered":0,"players":[],"serverNow":3000,"quiz":{"kind":"2026","title":"Året 2026","id":"2026"}}"#.utf8)
        let room = try JSONDecoder().decode(Room.self, from: data)
        XCTAssertNil(host(.lobby).selectedYearCount)
        XCTAssertEqual(room.selectedYearCount, 50)
        let board = room.publicDisplay
        XCTAssertEqual(board.index + 1, 50)
        XCTAssertEqual(board.questionCount(in: .sv), "50 frågor")
        XCTAssertEqual(board.questionCount(in: .en), "50 questions")
        XCTAssertNil(board.quiz?.id)
        XCTAssertEqual(board.quiz?.title, "Året 2026")
        XCTAssertNil(board.voting)
    }

    func testLibraryIsPrivateAndAChosenQuizReplacesVotingOnAirPlay() throws {
        var lobby = host(.lobby)
        lobby.quiz = .init(kind: "custom", title: "Familjekampen", id: UUID().uuidString)
        let board = lobby.publicDisplay
        XCTAssertNil(board.voting)
        XCTAssertEqual(board.quiz?.title, "Familjekampen")
        XCTAssertNil(board.quiz?.id)
        XCTAssertNil(board.question)
        XCTAssertNil(board.correctChoice)
        XCTAssertNil(board.details)
        XCTAssertEqual(board.questionCount(in: .sv), "7 frågor")
    }

    func testLibraryValidatesAndEncodesDraft() throws {
        var item = SofaQuiz.Item(text: " Vem? ", choices: ["A A", "B", "C", " a  a "], correct: 0)
        XCTAssertNotNil(item.issue)
        item.choices[3] = "D"
        XCTAssertNil(item.issue)
        item.correct = -1
        XCTAssertNotNil(item.issue)
        item.correct = 3
        item.explanation = "  "
        XCTAssertNil(item.trimmed.explanation)
        XCTAssertEqual(item.trimmed.text, "Vem?")
        var quiz = SofaQuiz(title: "Kul", questions: [item.trimmed])
        XCTAssertTrue(quiz.isValid)
        let data = try JSONEncoder().encode(quiz)
        XCTAssertEqual(try JSONDecoder().decode(SofaQuiz.self, from: data), quiz)
        XCTAssertFalse(String(decoding: data, as: UTF8.self).contains(#""id""#))
        quiz.title = String(repeating: "a", count: 49)
        XCTAssertFalse(quiz.isValid)
        quiz.title = "Kul"
        quiz.questions = Array(repeating: item, count: 21)
        XCTAssertFalse(quiz.isValid)
    }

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

    func testOnlyTheHostSeesWhoNeedsMapSupport() throws {
        let data = Data(#"{"code":"ABC234","phase":"lobby","index":-1,"total":10,"answered":0,"players":[],"serverNow":0,"mapAvailable":false,"mapUnsupported":["Mira","Alex","Kim","Liv"]}"#.utf8)
        var lobby = try JSONDecoder().decode(Room.self, from: data)
        XCTAssertEqual(lobby.mapWaitMessage(in: .sv), "Väntar på Mira, Alex och 2 till")
        XCTAssertEqual(lobby.mapWaitMessage(in: .en), "Waiting for Mira, Alex and 2 more")
        XCTAssertNil(lobby.publicDisplay.mapUnsupported)
        lobby.mapUnsupported = ["Mira", "Alex"]
        XCTAssertEqual(lobby.mapWaitMessage(in: .sv), "Väntar på Mira och Alex")
        lobby.mapUnsupported = ["Mira"]
        XCTAssertEqual(lobby.mapWaitMessage(in: .en), "Waiting for Mira")
        lobby.mapUnsupported = nil
        XCTAssertEqual(lobby.mapWaitMessage(in: .sv), "Minst en spelare saknar stöd för kartfrågor.")
        lobby.mapAvailable = true
        XCTAssertNil(lobby.mapWaitMessage())
    }

    func testAirPlayAndMapRendererNeverReceivePrivateCoordinatesOrNames() throws {
        let map = RoomMap(region: "world", radiusKm: 250, pin: .init(x: 0.41, y: 0.6),
                          target: .init(x: 0.42, y: 0.6, name: "Lisbon"),
                          guesses: [.init(x: 0.41, y: 0.6, name: "Alex", km: 121.5, correct: true)])
        var room = host(.question)
        room.map = map
        let live = try XCTUnwrap(room.publicDisplay.map)
        XCTAssertNil(live.pin)
        XCTAssertNil(live.target)
        XCTAssertNil(live.guesses)
        XCTAssertEqual(room.numberCorrect, 0)
        let mirror = RoomMap.Drawing(map: map, revealed: false, shared: true, interactive: true, draft: map.pin)
        XCTAssertNil(mirror.pin)
        XCTAssertNil(mirror.target)
        XCTAssertFalse(mirror.interactive)
        room = host(.reveal)
        room.map = map
        let result = try XCTUnwrap(room.publicDisplay.map)
        XCTAssertNil(result.pin)
        XCTAssertEqual(result.guesses?.first?.name, "Alex")
        XCTAssertEqual(result.target?.name, "Lisbon")
        XCTAssertEqual(room.numberCorrect, 1)
        XCTAssertEqual(room.names(for: nil), ["Mira"])
        let geometry = RoomMap.Drawing(map: map, revealed: true, shared: true, interactive: true)
        let json = String(decoding: try JSONEncoder().encode(geometry), as: UTF8.self)
        XCTAssertFalse(json.contains("Alex"))
        XCTAssertFalse(json.contains("Lisbon"))
        XCTAssertFalse(json.contains("121.5"))
        XCTAssertEqual(geometry.target?.x, 0.42)
        XCTAssertEqual(geometry.guesses?.first?.x, 0.41)
    }

    func testAcceptsOnlyValidTapsOnAnInteractiveMap() {
        let map = RoomMap(region: "se", radiusKm: 75, pin: nil, target: nil, guesses: nil)
        let drawing = RoomMap.Drawing(map: map, revealed: false, shared: false, interactive: true)
        XCTAssertEqual(drawing.readPin(#"{"x":0.5,"y":1}"#), .init(x: 0.5, y: 1))
        for invalid in [#"{"x":-0.1,"y":0.5}"#, #"{"x":0,"y":1.1}"#, #"{"x":0}"#, "null"] {
            XCTAssertNil(drawing.readPin(invalid))
        }
        let closed = RoomMap.Drawing(map: map, revealed: true, shared: false, interactive: true)
        XCTAssertNil(closed.readPin(#"{"x":0.5,"y":1}"#))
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

final class RoomGuestTests: XCTestCase {
    let origin = URL(string: "https://whoswiser.com")!

    func testRoomLinksNeverSupplyTheOriginOrSelectADuel() {
        for input in [" abc234 ", "https://whoswiser.com/play/abc234", "whoswiser://play/ABC234"] {
            XCTAssertEqual(RoomLink.parse(input, origin: origin), "ABC234")
        }
        for input in ["ABC23", "ABC2345", "ABC23O", "ABC231", "ABC23L", "ABC23I", "ABC2ß", "ABC/234",
                      "whoswiser://join/ABC234", "whoswiser://play/a/ABC234", "whoswiser://play/ABC234?ticket=x",
                      "https://elsewhere.invalid/play/ABC234", "https://user@whoswiser.com/play/ABC234",
                      "https://whoswiser.com:8080/play/ABC234", "http://whoswiser.com/play/ABC234",
                      "https://whoswiser.com/play/ABC234#anything", "https://whoswiser.com/join/ABC234"] {
            XCTAssertNil(RoomLink.parse(input, origin: origin), input)
        }
        XCTAssertNil(RoomLink.parse("https://whoswiser.com/play/ABC234", origin: ReviewAccount.origin))
    }

    @MainActor
    func testGuestTicketsArePrivateToEachRoomAndSurviveKicks() throws {
        let seats = RoomSeats(origin: origin, player: "guest", persistent: false)
        XCTAssertNil(seats.recent)
        let first = try seats.seat(for: "ABC234")
        XCTAssertEqual(first, try seats.seat(for: first.code))
        seats.update(first, .joined)
        XCTAssertEqual(seats.recent, first.code)
        let second = try seats.seat(for: "DEF567")
        let otherPlayer = RoomSeats(origin: origin, player: "other", persistent: false)
        let ticket = try first.request(.snapshot).value(forHTTPHeaderField: "X-Room-Ticket")
        XCTAssertNotNil(try XCTUnwrap(ticket).range(of: "^[0-9a-f]{64}$", options: .regularExpression))
        XCTAssertNotEqual(ticket, try second.request(.snapshot).value(forHTTPHeaderField: "X-Room-Ticket"))
        XCTAssertNotEqual(first, try otherPlayer.seat(for: first.code))
        seats.update(second, .joined)
        XCTAssertEqual(seats.recent, second.code)
        seats.update(second, .removed)
        XCTAssertEqual(seats.recent, first.code)
        XCTAssertEqual(try seats.seat(for: second.code), second)
        seats.update(first, .left)
        XCTAssertNil(seats.recent)
        XCTAssertNotEqual(try seats.seat(for: first.code), first)
        XCTAssertThrowsError(try seats.seat(for: "../AAA"))
        seats.clear()
        XCTAssertNotEqual(try seats.seat(for: second.code), second)
    }

    @MainActor
    func testOlderShortcutsDisappearWithoutResettingTheSeatAndHistoryIsBounded() throws {
        let seats = RoomSeats(origin: origin, player: "guest", persistent: false)
        let original = try seats.seat(for: "ABC234")
        seats.update(original, .joined, at: Date().addingTimeInterval(-4 * 3600 - 1))
        XCTAssertNil(seats.recent)
        XCTAssertTrue(seats.canResume(original.code))
        XCTAssertEqual(try seats.seat(for: original.code), original)
        seats.update(original, .joined)
        XCTAssertEqual(seats.recent, original.code)
        for character in "ABCDEFGHJKMNPQRSTUVWXYZ23456789" {
            _ = try seats.seat(for: "XYZ23\(character)")
        }
        XCTAssertEqual(try seats.seat(for: original.code), original)
        _ = try seats.seat(for: "DEF567")
        XCTAssertNil(seats.recent)
        XCTAssertNotEqual(try seats.seat(for: original.code), original)
    }

    @MainActor
    func testOnlyTheSocketIdentificationFrameCarriesTheGuestTicketOnUpgrade() throws {
        let seats = RoomSeats(origin: ReviewAccount.origin, player: "review", persistent: false)
        let guest = try seats.seat(for: "ABC234")
        let socket = try guest.socketRequest()
        XCTAssertEqual(socket.url?.absoluteString, "wss://whoswiser-review.eagerpatch.workers.dev/api/rooms/ABC234/ws?role=guest")
        XCTAssertNil(socket.value(forHTTPHeaderField: "Authorization"))
        XCTAssertNil(socket.value(forHTTPHeaderField: "X-Room-Ticket"))
        XCTAssertEqual(socket.value(forHTTPHeaderField: QuestionLanguage.header), QuestionLanguage.current)
        guard case .string(let text) = try guest.identify() else { return XCTFail("Expected a text frame") }
        let fields = try JSONSerialization.jsonObject(with: Data(text.utf8))
        let ticket = try XCTUnwrap(guest.request(.snapshot).value(forHTTPHeaderField: "X-Room-Ticket"))
        let expected: [String: Any] = ["type": "guest", "ticket": ticket, "mapSupport": true]
        // Compare JSON types too: NSDictionary equality treats true and 1 as equal.
        XCTAssertEqual(try JSONSerialization.data(withJSONObject: fields, options: .sortedKeys),
                       try JSONSerialization.data(withJSONObject: expected, options: .sortedKeys))
    }

    @MainActor
    func testGuestCommandsUseTheSameTicketAndNeverTheAccountCredential() throws {
        let seats = RoomSeats(origin: origin, player: "user", persistent: false)
        let guest = try seats.seat(for: "ABC234")
        let get = try guest.request(.snapshot)
        let ticket = try XCTUnwrap(get.value(forHTTPHeaderField: "X-Room-Ticket"))
        XCTAssertNil(get.value(forHTTPHeaderField: "Authorization"))
        XCTAssertEqual(get.httpMethod, "GET")
        let answer = RoomMove(code: guest.code, game: 3, index: 4, choice: 2)
        let commands: [(RoomGuest.Action, String, [String: Any])] = [
            (.join("Nora"), "join", ["name": "Nora", "mapSupport": true]),
            (.answer(RoomMove(code: guest.code, game: 3, index: 4, pin: .init(x: 0.25, y: 0.5))),
             "pin", ["game": 3, "index": 4, "x": 0.25, "y": 0.5]),
            (.vote(game: 3, categories: ["Musik"], count: nil), "vote",
             ["game": 3, "categories": ["Musik"], "count": NSNull()]),
            (.answer(answer), "answer", answer.fields),
            (.leave(game: 3), "leave", ["game": 3])
        ]
        for (command, path, expected) in commands {
            let post = try guest.request(command)
            XCTAssertEqual(post.httpMethod, "POST")
            XCTAssertNil(post.value(forHTTPHeaderField: "Authorization"))
            XCTAssertEqual(post.value(forHTTPHeaderField: "X-Room-Ticket"), ticket)
            XCTAssertEqual(post.value(forHTTPHeaderField: QuestionLanguage.header), QuestionLanguage.current)
            XCTAssertEqual(post.url?.absoluteString, "https://whoswiser.com/api/rooms/ABC234/\(path)")
            let body = try JSONSerialization.jsonObject(with: XCTUnwrap(post.httpBody))
            XCTAssertEqual(body as? NSDictionary, expected as NSDictionary)
        }
        XCTAssertThrowsError(try guest.request(.answer(RoomMove(code: guest.code, game: 3, index: 4))))
        XCTAssertThrowsError(try guest.request(.answer(RoomMove(code: "XYZ234", game: 3, index: 4, choice: 2))))
    }
}
