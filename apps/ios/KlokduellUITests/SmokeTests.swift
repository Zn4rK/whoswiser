import XCTest

/// A full-stack simulator smoke test. Use a disposable local Worker on port 8787.
final class SmokeTests: XCTestCase {
    @MainActor
    func testGame() async throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments += ["--local-smoke-test"]
        app.launch()

        func capture(_ name: String) {
            // The app element can retain portrait bounds after rotating the simulator.
            let frame = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            frame.lifetime = .keepAlways
            frame.name = name
            add(frame)
        }
        func button(_ id: String) -> XCUIElement {
            let element = app.buttons[id].firstMatch
            XCTAssertTrue(element.waitForExistence(timeout: 12), id)
            return element
        }
        let nickname = app.textFields["nickname"]
        XCTAssertTrue(nickname.waitForExistence(timeout: 12))
        capture("Välkommen")
        nickname.tap()
        nickname.typeText("Alva\n")
        let play = button("pool")
        capture("Start")
        play.tap()
        button("mixed").tap()
        let answer = button("option-0")
        capture("Mot alla")
        let optionY = answer.frame.midY
        answer.tap()
        let continueButton = button("continue")
        XCTAssertFalse(answer.isEnabled)
        XCTAssertEqual(answer.frame.midY, optionY, accuracy: 1)
        capture("Facit")
        continueButton.tap()
        XCTAssertTrue(app.staticTexts["Fråga 2 av 10"].waitForExistence(timeout: 8))
        let secondAnswer = button("option-2")
        XCTAssertTrue(secondAnswer.isEnabled)
        XCTAssertFalse(app.buttons["continue"].exists)
        secondAnswer.tap()
        _ = button("continue")
        button("Avsluta").tap()
        button("Tillbaka").tap()
        button("profile").tap()
        XCTAssertTrue(app.staticTexts["Din nivå per ämne"].waitForExistence(timeout: 8))
        capture("Profil")
        button("Tillbaka").tap()
        button("host").tap()
        XCTAssertTrue(app.staticTexts["Samla gänget!"].waitForExistence(timeout: 10))
        capture("Soffquiz")
        let room = app.descendants(matching: .any)["room-code"].firstMatch
        let connected = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == 'Ansluten'"), object: room)
        await fulfillment(of: [connected], timeout: 10)
        let code = try XCTUnwrap(room.label.split(separator: " ").last)
        XCTAssertEqual(code.count, 6)
        let participating = app.switches["room-participate"].firstMatch
        XCTAssertTrue(participating.waitForExistence(timeout: 4))
        func checkParticipation(_ value: String) async {
            let state = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", value), object: participating)
            await fulfillment(of: [state], timeout: 4)
        }
        await checkParticipation("1")
        participating.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap()
        await checkParticipation("0")
        XCTAssertFalse(app.buttons["room-next"].firstMatch.isEnabled)
        participating.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap()
        await checkParticipation("1")
        button("room-vote").tap()
        // The server shuffles categories for each new room. Choose one on the first row.
        let subject = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'vote-category-' AND identifier != 'vote-category-Blandat'")).firstMatch
        XCTAssertTrue(subject.waitForExistence(timeout: 4))
        subject.tap()
        XCTAssertEqual(subject.value as? String, "Valt")
        button("vote-category-Blandat").tap()
        XCTAssertNotEqual(subject.value as? String, "Valt")
        button("vote-custom").tap()
        let amount = app.textFields["vote-number"].firstMatch
        XCTAssertTrue(amount.waitForExistence(timeout: 4))
        amount.tap()
        amount.typeText("7")
        capture("Röstning")
        button("vote-save").tap()
        let tally = app.staticTexts["room-voting-result"]
        let updatedCount = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label BEGINSWITH '7 frågor'"), object: tally)
        await fulfillment(of: [updatedCount], timeout: 5)
        button("room-vote").tap()
        XCTAssertTrue(amount.waitForExistence(timeout: 4))
        XCTAssertEqual(amount.value as? String, "7")
        button("vote-clear").tap()
        button("vote-save").tap()
        let cleared = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label BEGINSWITH '10 frågor'"), object: tally)
        await fulfillment(of: [cleared], timeout: 5)
        button("room-vote").tap()
        button("vote-count-5").tap()
        subject.tap()
        XCTAssertEqual(subject.value as? String, "Valt")
        capture("Valda ämnen")
        button("vote-custom").tap()
        XCTAssertTrue(amount.waitForExistence(timeout: 4))
        amount.tap()
        amount.typeText("2")
        button("vote-save").tap()

        // A separate guest uses the same REST endpoints the QR web page uses.
        // The host must receive the guest, question and correct answer over its socket.
        let ticket = String(repeating: UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased(), count: 2)
        func guest(_ path: String, _ body: [String: Any]) async throws {
            let url = try XCTUnwrap(URL(string: "http://127.0.0.1:8787/api/rooms/\(code)/\(path)"))
            var request = URLRequest(url: url)
            request.httpMethod = "POST"
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
            request.setValue(ticket, forHTTPHeaderField: "X-Room-Ticket")
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            let (_, response) = try await URLSession.shared.data(for: request)
            XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
        }
        try await guest("join", ["name": "Nils"])
        XCTAssertTrue(app.staticTexts["Nils"].waitForExistence(timeout: 8))
        button("room-edit-name").tap()
        let name = app.textFields["room-name-field"].firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 4))
        XCTAssertEqual(name.value as? String, "Alva")
        button("room-name-clear").tap()
        name.typeText("Nils")
        XCTAssertTrue(app.staticTexts["Namnet är upptaget. Välj ett annat."].waitForExistence(timeout: 4))
        XCTAssertFalse(app.buttons["room-name-save"].isEnabled)
        button("room-name-clear").tap()
        name.typeText("Mira")
        capture("Byt namn")
        button("room-name-save").tap()
        XCTAssertTrue(app.staticTexts["Mira"].waitForExistence(timeout: 6))
        button("present-room").tap()
        _ = button("close-presentation")
        defer { XCUIDevice.shared.orientation = .portrait }
        XCUIDevice.shared.orientation = .landscapeLeft
        _ = button("room-next")
        capture("Helskärm med QR-kod")
        button("room-next").tap()
        let progress = app.staticTexts["room-progress"]
        XCTAssertTrue(progress.waitForExistence(timeout: 8))
        XCTAssertTrue(progress.label.hasPrefix("Fråga 1 av 2"))
        capture("Soffquizfråga")
        button("room-answer-0").tap()
        let shared = app.staticTexts["shared-answer-status"]
        let locked = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label == 'Svar låst'"), object: shared)
        await fulfillment(of: [locked], timeout: 4)
        XCTAssertFalse(app.staticTexts["room-verdict"].exists)
        XCTAssertFalse(app.staticTexts["room-explanation"].exists)
        XCTAssertFalse(app.buttons["room-answer-1"].firstMatch.isEnabled)
        try await guest("answer", ["game": 1, "index": 0, "choice": 1])
        let next = button("room-next")
        let enabled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: next)
        await fulfillment(of: [enabled], timeout: 6)
        capture("Soffquizfacit")
        button("room-review").tap()
        XCTAssertTrue(app.staticTexts["room-correct-count"].waitForExistence(timeout: 4))
        capture("Alla svar på tv")
        next.tap()
        let advanced = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label BEGINSWITH 'Fråga 2 '"), object: progress)
        await fulfillment(of: [advanced], timeout: 8)
        button("close-presentation").tap()
        XCUIDevice.shared.orientation = .portrait
        XCTAssertTrue(app.staticTexts["room-progress"].waitForExistence(timeout: 6))
        XCTAssertTrue(app.staticTexts["room-progress"].label.hasPrefix("Fråga 2 "))
        button("room-answer-2").tap()
        XCTAssertTrue(app.staticTexts["room-verdict"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["room-answer-3"].firstMatch.isEnabled)
        capture("Värdens svar")
        try await guest("answer", ["game": 1, "index": 1, "choice": 3])
        XCTAssertTrue(app.staticTexts["room-correct-count"].waitForExistence(timeout: 5))
        app.swipeUp()
        capture("Värdens resultat")
        let showResults = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: next)
        await fulfillment(of: [showResults], timeout: 6)
        next.tap()
        let again = button("room-rematch")
        capture("Slutresultat")
        again.tap()
        _ = button("room-vote")
        let reconnected = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == 'Ansluten'"), object: room)
        await fulfillment(of: [reconnected], timeout: 8)
        XCTAssertEqual(room.label, "Rum \(code)")
        XCTAssertTrue(app.staticTexts["Nils"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Mira"].waitForExistence(timeout: 5))
        await checkParticipation("1")
        button("room-vote").tap()
        button("vote-count-5").tap()
        button("vote-save").tap()
        let saved = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label BEGINSWITH '5 frågor'"), object: tally)
        await fulfillment(of: [saved], timeout: 5)
        button("room-next").tap()
        XCTAssertTrue(progress.waitForExistence(timeout: 5))
        XCTAssertTrue(progress.label.hasPrefix("Fråga 1 av 5"))
        button("room-answer-1").tap()
        XCTAssertTrue(app.staticTexts["room-verdict"].waitForExistence(timeout: 5))
        try await guest("answer", ["game": 2, "index": 0, "choice": 2])
        XCTAssertTrue(app.staticTexts["room-correct-count"].waitForExistence(timeout: 5))
        button("Tillbaka").tap()
        button("challenge").tap()
        let category = button("duel-category")
        capture("Duell")
        category.tap()
        // The player picking a category goes straight into their round.
        XCTAssertTrue(app.staticTexts["Fråga 1 av 3"].waitForExistence(timeout: 8))
        button("option-1").tap()
        _ = button("continue")
        capture("Duellfacit")
    }
}
