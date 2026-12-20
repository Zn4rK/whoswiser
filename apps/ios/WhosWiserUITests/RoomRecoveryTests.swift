import XCTest

final class RoomRecoveryTests: XCTestCase {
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
