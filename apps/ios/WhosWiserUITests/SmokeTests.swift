import XCTest
import CoreImage

/// A full-stack simulator smoke test. Use a disposable local Worker on port 8787.
final class SmokeTests: XCTestCase {
    /// An independent local player. The test account endpoint is never called on a remote server.
    private func peerPost<T: Decodable>(_ path: String, token: String? = nil,
                                         body: [String: String] = [:], status: Int = 200) async throws -> T {
        let loopback = try XCTUnwrap(URL(string: "http://127.0.0.1:8787"))
        let request = API.request(origin: loopback, token: token, path: path, body: try JSONEncoder().encode(body))
        let (data, response) = try await URLSession.shared.data(for: request)
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, status, path)
        return try JSONDecoder().decode(T.self, from: data)
    }

    @MainActor
    func testInvitationSurvivesSignInAndNeverOffersGuestPlay() async throws {
        continueAfterFailure = false
        let peer: Session = try await peerPost("users", body: ["name": "Mira"])
        let account: Session = try await peerPost("auth/test-account", token: peer.token)
        let duel: Duel = try await peerPost("duels", token: account.token)
        XCTAssertTrue(duel.awaitingOpponent)
        let link = try XCTUnwrap(URL(string: "whoswiser://join/\(duel.code)"))
        let app = XCUIApplication()
        app.launchArguments = ["--local-smoke-test", "-AppleLanguages", "(sv)"]
        app.launch()
        let guest = app.buttons["play-guest"]
        XCTAssertTrue(guest.waitForExistence(timeout: 10))
        app.open(link)
        let invitation = app.staticTexts["Din duellkod är \(duel.code)"]
        XCTAssertTrue(invitation.waitForExistence(timeout: 5))
        XCTAssertFalse(guest.exists)
        app.buttons["cancel-duel-invite"].tap()
        XCTAssertTrue(guest.waitForExistence(timeout: 5))
        guest.tap()
        let name = app.textFields["nickname"]
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        name.tap()
        name.typeText("Saga\n")
        XCTAssertTrue(app.buttons["challenge"].waitForExistence(timeout: 8))
        app.open(link)
        XCTAssertTrue(invitation.waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["Anta utmaningen"].exists)
        app.buttons["test-account"].tap()
        XCTAssertTrue(app.staticTexts["Mira utmanar dig!"].waitForExistence(timeout: 8))
        app.buttons["Anta utmaningen"].tap()
        XCTAssertTrue(app.staticTexts["Väntar på svar"].waitForExistence(timeout: 8))
    }

    @MainActor
    func testCouchQuizLibraryAndYearPack() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["--local-smoke-test", "-AppleLanguages", "(sv)", "-questionLanguage", "sv"]
        app.launch()
        func button(_ id: String) -> XCUIElement {
            let element = app.buttons[id].firstMatch
            XCTAssertTrue(element.exists || element.waitForExistence(timeout: 10), id)
            return element
        }
        func type(_ id: String, _ text: String) {
            let element = app.descendants(matching: .any)[id].firstMatch
            XCTAssertTrue(element.exists || element.waitForExistence(timeout: 5), id)
            element.tap()
            element.typeText(text)
        }
        button("play-guest").tap()
        type("nickname", "Saga\n")
        button("host").tap()
        button("room-quizzes").tap()
        XCTAssertFalse(app.buttons["quiz-new"].exists)
        button("test-account").tap()
        button("quiz-new").tap()
        type("quiz-title", "Familjekampen\n")
        button("quiz-add").tap()
        type("quiz-text", "Hur många dagar har en vecka?")
        type("quiz-choice-0", "Fem\n")
        for answer in ["Sex\n", "Sju\n", "Åtta"] { app.typeText(answer) }
        XCTAssertFalse(button("question-submit").isEnabled)
        button("quiz-correct-2").tap()
        button("question-submit").tap()
        XCTAssertTrue(app.buttons["question-submit"].waitForNonExistence(timeout: 4))
        XCTAssertTrue(app.buttons["quiz-question-0"].waitForExistence(timeout: 5))
        button("quiz-submit").tap()
        let item = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'quiz-item-'")).firstMatch
        XCTAssertTrue(item.waitForExistence(timeout: 6))
        button("Tillbaka").tap()
        button("host").tap()
        button("room-host").tap()
        button("room-select-quiz").tap()
        XCTAssertEqual(button("quiz-2026").label, "Välj 20 frågor")
        button("year-count-10").tap()
        for _ in 0..<3 { button("year-plus").tap() }
        XCTAssertEqual(button("quiz-2026").label, "Välj 13 frågor")
        let picker = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        picker.name = "Året 2026"
        picker.lifetime = .keepAlways
        add(picker)
        button("quiz-2026").tap()
        XCTAssertTrue(button("room-select-quiz").label.contains("2026"))
        XCTAssertTrue(button("room-select-quiz").label.contains("13 frågor"))
        XCTAssertFalse(app.buttons["room-vote"].exists)
        button("room-select-quiz").tap()
        XCTAssertEqual(button("quiz-2026").label, "Välj 13 frågor")
        button("quiz-voting").tap()
        XCTAssertTrue(button("room-vote").isEnabled)
        button("room-select-quiz").tap()
        XCTAssertTrue(item.waitForExistence(timeout: 6))
        item.tap()
        XCTAssertTrue(button("room-select-quiz").label.contains("Familjekampen"))
        button("room-next").tap()
        XCTAssertTrue(app.staticTexts["question-text"].waitForExistence(timeout: 6))
        XCTAssertEqual(app.staticTexts["question-text"].label, "Hur många dagar har en vecka?")
    }

    @MainActor
    func testMapQuestion() {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments = ["--local-smoke-test", "-AppleLanguages", "(sv)", "-questionLanguage", "sv"]
        app.launch()
        func button(_ id: String) -> XCUIElement {
            let element = app.buttons[id].firstMatch
            XCTAssertTrue(element.waitForExistence(timeout: 10), id)
            return element
        }
        func capture(_ name: String) {
            let image = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            image.name = name
            image.lifetime = .keepAlways
            add(image)
        }
        button("play-guest").tap()
        let name = app.textFields["nickname"]
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        name.tap()
        name.typeText("Mira\n")
        button("host").tap()
        button("room-host").tap()
        let maps = app.switches["room-maps"].firstMatch
        XCTAssertTrue(maps.waitForExistence(timeout: 6))
        maps.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).tap()
        let enabled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == '1'"), object: maps)
        wait(for: [enabled], timeout: 5)
        button("room-vote").tap()
        button("vote-custom").tap()
        let count = app.textFields["vote-number"].firstMatch
        XCTAssertTrue(count.waitForExistence(timeout: 4))
        count.tap()
        count.typeText("1")
        button("vote-save").tap()
        let tally = app.staticTexts["room-voting-result"]
        let saved = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label BEGINSWITH '1 fråga'"), object: tally)
        wait(for: [saved], timeout: 6)
        button("room-next").tap()
        let lock = button("map-lock")
        XCTAssertFalse(lock.isEnabled)
        let map = app.webViews.firstMatch
        XCTAssertTrue(map.waitForExistence(timeout: 6))
        for _ in 0..<4 where !lock.isEnabled {
            map.coordinate(withNormalizedOffset: CGVector(dx: 0.53, dy: 0.55)).tap()
        }
        XCTAssertTrue(lock.isEnabled)
        map.coordinate(withNormalizedOffset: CGVector(dx: 0.49, dy: 0.64)).tap()
        capture("Kartfråga")
        lock.tap()
        XCTAssertTrue(app.descendants(matching: .any)["map-target"].firstMatch.waitForExistence(timeout: 7))
        XCTAssertTrue(app.descendants(matching: .any)["map-guess-0"].firstMatch.waitForExistence(timeout: 3))
        XCTAssertTrue(app.staticTexts["room-verdict"].exists)
        capture("Kartfacit")
        if app.buttons["present-room"].exists {
            button("present-room").tap()
            defer { XCUIDevice.shared.orientation = .portrait }
            XCUIDevice.shared.orientation = .landscapeLeft
            XCTAssertTrue(app.webViews.firstMatch.links["OpenFreeMap"].firstMatch.waitForExistence(timeout: 7))
            XCTAssertFalse(app.staticTexts["room-verdict"].exists)
            capture("Kartfacit i helskärm")
            button("room-review").tap()
            XCTAssertTrue(app.descendants(matching: .any)["map-guess-0"].firstMatch.waitForExistence(timeout: 4))
            button("close-presentation").tap()
        }
        button("room-next").tap()
        _ = button("room-rematch")
    }

    func testGuestHostCanPlayAllYearQuestions() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["--local-smoke-test", "-AppleLanguages", "(en)", "-questionLanguage", "en"]
        app.launch()
        func button(_ id: String) -> XCUIElement {
            let element = app.buttons[id].firstMatch
            XCTAssertTrue(element.exists || element.waitForExistence(timeout: 10), id)
            return element
        }
        button("play-guest").tap()
        let name = app.textFields["nickname"]
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        name.tap()
        name.typeText("Mira\n")
        button("host").tap()
        button("room-host").tap()
        button("room-select-quiz").tap()
        XCTAssertEqual(button("quiz-2026").label, "Choose 20 questions")
        let count = app.textFields["year-count"].firstMatch
        XCTAssertTrue(count.waitForExistence(timeout: 4))
        count.tap()
        count.typeText("1")
        XCTAssertEqual(button("quiz-2026").label, "Choose 1 question")
        XCTAssertFalse(button("year-minus").isEnabled)
        button("year-plus").tap()
        button("year-count-50").tap()
        XCTAssertFalse(button("year-plus").isEnabled)
        XCTAssertEqual(button("quiz-2026").label, "Choose 50 questions")
        button("quiz-2026").tap()
        XCTAssertTrue(button("room-select-quiz").label.contains("50 questions"))
        button("room-next").tap()
        let counter = app.staticTexts["room-progress"].firstMatch
        XCTAssertTrue(counter.waitForExistence(timeout: 6))
        XCTAssertEqual(counter.label, "Question 1 of 50")
    }

    @MainActor
    func testWelcomeInBothLanguages() {
        continueAfterFailure = false
        let app = XCUIApplication()
        for (language, guest, prompt) in [("en", "Play as a guest", "What should we call you?"),
                                           ("sv", "Spela som gäst", "Vad vill du kallas?")] {
            app.launchArguments = ["--local-smoke-test", "-AppleLanguages", "(\(language))"]
            app.launch()
            let button = app.buttons["play-guest"]
            XCTAssertTrue(button.waitForExistence(timeout: 10))
            XCTAssertEqual(button.label, guest)
            button.tap()
            XCTAssertTrue(app.staticTexts[prompt].waitForExistence(timeout: 5))
            app.terminate()
        }
    }

    @MainActor
    func testGame() async throws {
        try XCTSkipIf(XCUIScreen.screens.count > 1, "Disconnect the simulator TV to test local full screen")
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments += ["--local-smoke-test", "-AppleLanguages", "(sv)", "-AppleLocale", "sv_SE", "-questionLanguage", "sv"]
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
            XCTAssertTrue(element.exists || element.waitForExistence(timeout: 12), id)
            return element
        }
        func choiceLabel(_ index: Int) -> String {
            app.buttons["room-answer-\(index)"].firstMatch.label
        }
        func checkQuestionLayout(firstAnswer: XCUIElement) {
            let question = app.staticTexts["question-text"].firstMatch
            XCTAssertTrue(question.waitForExistence(timeout: 3))
            XCTAssertFalse(question.label.isEmpty)
            XCTAssertLessThanOrEqual(question.frame.maxY, firstAnswer.frame.minY + 1)
            XCTAssertGreaterThanOrEqual(firstAnswer.frame.height, 44)
        }
        func visibleTopic() -> XCUIElement {
            let topic = app.descendants(matching: .any)["play-topic"].firstMatch
            return topic.exists ? topic : app.staticTexts["room-category"].firstMatch
        }
        func readyRoomTopic() -> String {
            // Answers enter the accessibility tree only when the server clock opens.
            _ = button("room-answer-3")
            checkQuestionLayout(firstAnswer: app.buttons["room-answer-0"].firstMatch)
            let title = visibleTopic()
            XCTAssertTrue(title.waitForExistence(timeout: 3))
            XCTAssertFalse(title.label.isEmpty)
            return title.label
        }
        let guestButton = button("play-guest")
        capture("Inloggning")
        guestButton.tap()
        let nickname = app.textFields["nickname"]
        XCTAssertTrue(nickname.waitForExistence(timeout: 12))
        let brand = app.descendants(matching: .any)["brand-title"].firstMatch
        XCTAssertEqual(brand.label, "Who’s Wiser?")
        capture("Välkommen")
        nickname.tap()
        nickname.typeText("Alva\n")
        let play = button("pool")
        XCTAssertEqual(brand.label, "Who’s Wiser?")
        XCTAssertEqual(play.label, "Mot alla, 10 frågor")
        XCTAssertTrue(button("home-play").isSelected)
        XCTAssertEqual(button("profile").label, "Din profil, Alva")
        XCTAssertTrue(button("enter-duel-code").isEnabled)
        let hostFrame = button("host").frame
        let duelFrame = button("challenge").frame
        XCTAssertLessThanOrEqual(play.frame.maxY, hostFrame.minY)
        XCTAssertLessThan(hostFrame.maxX, duelFrame.minX)
        XCTAssertEqual(hostFrame.midY, duelFrame.midY, accuracy: 1)
        XCTAssertGreaterThan(hostFrame.width, 120)
        let daily = button("daily")
        XCTAssertGreaterThanOrEqual(daily.frame.minY, hostFrame.maxY)
        if app.frame.height >= 800 && app.frame.width < app.frame.height {
            XCTAssertLessThanOrEqual(daily.frame.maxY, button("home-play").frame.minY - 12,
                                     "The daily shortcut must clear the tab bar")
        }
        let spin = app.buttons["owl-spin"].firstMatch
        capture("Start")
        if spin.exists {
            XCTAssertGreaterThan(spin.frame.minX, play.frame.midX)
            spin.tap(withNumberOfTaps: 3, numberOfTouches: 1)
            XCTAssertTrue(play.exists, "Tapping the owl must not start a match")
            XCTAssertFalse(app.buttons["mixed"].exists)
        }
        play.tap()
        let mixed = button("mixed")
        XCTAssertTrue(mixed.isEnabled)
        XCTAssertFalse(app.buttons["home-play"].exists)
        XCTAssertTrue(button("pool-barn-och-unga").isEnabled)
        XCTAssertFalse(app.activityIndicators.firstMatch.exists)
        XCTAssertFalse(app.progressIndicators.firstMatch.exists)
        capture("Kategorier")
        mixed.tap()
        let answer = button("option-0")
        checkQuestionLayout(firstAnswer: answer)
        let counter = app.staticTexts["play-progress"]
        XCTAssertEqual(counter.label, "Fråga 1 av 10")
        XCTAssertEqual(counter.frame.midX, app.frame.midX, accuracy: 18)
        XCTAssertTrue(app.staticTexts["question-time"].exists)
        XCTAssertFalse(app.progressIndicators.firstMatch.exists)
        XCTAssertTrue(app.staticTexts["room-category"].exists)
        let topic = visibleTopic()
        XCTAssertTrue(topic.waitForExistence(timeout: 3))
        let heading = topic.label
        XCTAssertFalse(heading.isEmpty)
        let headingY = topic.frame.midY
        capture("Mot alla")
        XCTAssertFalse(app.staticTexts["play-answer-time"].exists)
        XCTAssertFalse(app.staticTexts["play-explanation"].exists)
        XCTAssertFalse(app.buttons["report-open"].exists)
        answer.tap()
        let continueButton = button("continue")
        XCTAssertEqual(counter.frame.midX, app.frame.midX, accuracy: 18)
        XCTAssertFalse(answer.isEnabled)
        let elapsed = app.staticTexts["play-answer-time"].firstMatch
        XCTAssertTrue(elapsed.waitForExistence(timeout: 4))
        XCTAssertTrue(elapsed.label.hasPrefix("Din svarstid"))
        XCTAssertGreaterThanOrEqual(elapsed.frame.minY, app.staticTexts["question-text"].frame.maxY)
        XCTAssertLessThanOrEqual(elapsed.frame.maxY, answer.frame.minY)
        XCTAssertEqual(app.staticTexts.matching(identifier: "play-answer-time").count, 1)
        let fact = app.staticTexts["play-explanation"].firstMatch
        if fact.exists {
            XCTAssertGreaterThanOrEqual(fact.frame.minY, elapsed.frame.maxY)
            XCTAssertLessThanOrEqual(fact.frame.maxY, answer.frame.minY)
        }
        XCTAssertEqual(topic.label, heading)
        XCTAssertEqual(topic.frame.midY, headingY, accuracy: 1)
        capture("Facit")
        XCTAssertTrue(continueButton.isHittable)
        let prompt = app.staticTexts["question-text"].label
        button("report-open").tap()
        let context = app.staticTexts["report-question"].firstMatch
        XCTAssertTrue(context.waitForExistence(timeout: 4))
        XCTAssertEqual(context.label, prompt)
        XCTAssertFalse(button("report-submit").isEnabled)
        let unclear = button("report-reason-unclear")
        unclear.tap()
        XCTAssertTrue(unclear.isSelected)
        XCTAssertFalse(button("report-reason-wrong_answer").isSelected)
        XCTAssertTrue(button("report-submit").isEnabled)
        XCTAssertTrue(app.staticTexts["report-count"].exists)
        capture("Rapportera frågan")
        button("report-close").tap()
        XCTAssertTrue(button("report-open").isEnabled)
        continueButton.tap()
        let advancedCounter = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label == 'Fråga 2 av 10'"), object: counter)
        await fulfillment(of: [advancedCounter], timeout: 8)
        let secondAnswer = button("option-2")
        XCTAssertTrue(secondAnswer.isEnabled)
        XCTAssertFalse(app.buttons["continue"].exists)
        XCTAssertFalse(app.staticTexts["play-answer-time"].exists)
        secondAnswer.tap()
        _ = button("continue")
        button("Avsluta").tap()
        button("Tillbaka").tap()
        XCTAssertTrue(button("resume-set").isEnabled)
        XCTAssertTrue(button("daily").isEnabled)
        button("profile").tap()
        XCTAssertTrue(app.staticTexts["Din nivå per ämne"].waitForExistence(timeout: 8))
        XCTAssertTrue(button("home-profile").isSelected)
        XCTAssertFalse(app.buttons["Tillbaka"].exists)
        capture("Profil")
        button("collection").tap()
        let space = button("collectible-Rymden")
        space.tap()
        XCTAssertEqual(space.value as? String, "Vald")
        XCTAssertFalse(button("collectible-crown").isEnabled)
        capture("Min samling")
        button("collection-close").tap()
        button("profile-edit-name").tap()
        let profileName = app.textFields["profile-name-field"].firstMatch
        XCTAssertTrue(profileName.waitForExistence(timeout: 4))
        XCTAssertEqual(profileName.value as? String, "Alva")
        XCTAssertFalse(button("profile-name-save").isEnabled)
        button("profile-name-clear").tap()
        XCTAssertFalse(button("profile-name-save").isEnabled)
        profileName.typeText("abcdefghijklmnopq")
        XCTAssertFalse(button("profile-name-save").isEnabled)
        button("profile-name-cancel").tap()
        button("profile-edit-name").tap()
        XCTAssertTrue(profileName.waitForExistence(timeout: 4))
        XCTAssertEqual(profileName.value as? String, "Alva")
        button("profile-name-clear").tap()
        profileName.typeText("www.test.se")
        button("profile-name-save").tap()
        XCTAssertTrue(app.staticTexts["Välj ett annat namn. Undvik länkar, kontaktuppgifter och olämpligt innehåll."].waitForExistence(timeout: 8))
        button("profile-name-clear").tap()
        profileName.typeText(" Saga ")
        capture("Byt profilnamn")
        button("profile-name-save").tap()
        XCTAssertTrue(app.staticTexts["Saga"].waitForExistence(timeout: 8))
        button("collection").tap()
        XCTAssertEqual(button("collectible-Rymden").value as? String, "Vald")
        button("collection-close").tap()
        XCTAssertFalse(app.buttons["auth-delete"].exists)
        button("profile-account").tap()
        button("auth-delete").tap()
        let deleteGuest = app.alerts["Radera gästprofil?"]
        XCTAssertTrue(deleteGuest.waitForExistence(timeout: 4))
        deleteGuest.buttons["Avbryt"].tap()
        XCTAssertFalse(app.buttons["auth-logout"].exists, "A guest cannot recover a signed-out profile")
        button("friends").tap()
        XCTAssertTrue(app.staticTexts["Vänner kräver konto"].waitForExistence(timeout: 5))
        XCTAssertTrue(button("friends").isSelected)
        XCTAssertFalse(button("home-profile").isSelected)
        XCTAssertFalse(app.buttons["Tillbaka"].exists)
        capture("Vänner för gäster")
        button("home-profile").tap()
        XCTAssertTrue(app.staticTexts["Din profil"].waitForExistence(timeout: 4))
        XCTAssertTrue(app.staticTexts["Saga"].waitForExistence(timeout: 4))
        XCTAssertTrue(button("home-profile").isSelected)
        button("home-play").tap()
        XCTAssertTrue(button("home-play").isSelected)
        XCTAssertEqual(button("profile").label, "Din profil, Saga")
        XCTAssertTrue(button("resume-set").isEnabled)
        button("host").tap()
        button("room-host").tap()
        XCTAssertTrue(app.staticTexts["Samla gänget!"].waitForExistence(timeout: 10))
        let qr = app.images["room-qr"].firstMatch
        XCTAssertTrue(qr.waitForExistence(timeout: 5))
        XCTAssertGreaterThanOrEqual(qr.frame.width, 156)
        XCTAssertEqual(qr.frame.height, qr.frame.width, accuracy: 1)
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
        let votedSubject = subject.label
        capture("Valda ämnen")
        button("vote-custom").tap()
        XCTAssertTrue(amount.waitForExistence(timeout: 4))
        amount.tap()
        amount.typeText("2")
        button("vote-save").tap()

        // A separate guest uses the same REST endpoints the QR web page uses.
        // The host must receive the guest, question and correct answer over its socket.
        let ticket = String(repeating: UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased(), count: 2)
        let departingTicket = String(repeating: UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased(), count: 2)
        @discardableResult
        func guest(_ path: String, _ body: [String: Any], using otherTicket: String? = nil) async throws -> String? {
            let url = try XCTUnwrap(URL(string: "http://127.0.0.1:8787/api/rooms/\(code)/\(path)"))
            var request = URLRequest(url: url)
            request.httpMethod = "POST"
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
            request.setValue(otherTicket ?? ticket, forHTTPHeaderField: "X-Room-Ticket")
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            let (data, response) = try await URLSession.shared.data(for: request)
            XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
            let snapshot = try JSONSerialization.jsonObject(with: data) as? [String: Any]
            return (snapshot?["question"] as? [String: Any])?["category"] as? String
        }
        // A guest arrives while the host socket is suspended. The very first
        // foreground snapshot must contain them without reopening the room.
        XCUIDevice.shared.press(.home)
        try await guest("join", ["name": "Nils"])
        app.activate()
        let resumed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == 'Ansluten'"), object: room)
        await fulfillment(of: [resumed], timeout: 8)
        XCTAssertEqual(room.label, "Rum \(code)")
        XCTAssertTrue(app.staticTexts["Nils"].waitForExistence(timeout: 8))
        button("room-edit-name").tap()
        let name = app.textFields["room-name-field"].firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 4))
        XCTAssertEqual(name.value as? String, "Saga")
        button("room-name-clear").tap()
        name.typeText("Nils")
        XCTAssertTrue(app.staticTexts["Namnet är upptaget. Välj ett annat."].waitForExistence(timeout: 4))
        XCTAssertFalse(app.buttons["room-name-save"].isEnabled)
        button("room-name-clear").tap()
        name.typeText("Mira")
        capture("Byt namn")
        button("room-name-save").tap()
        XCTAssertTrue(app.staticTexts["Mira"].waitForExistence(timeout: 6))
        XCTAssertFalse(app.buttons["room-kick-Mira"].exists)
        let removeGuest = app.buttons["room-kick-Nils"].firstMatch
        XCTAssertTrue(removeGuest.exists)
        try await guest("join", ["name": "Noel"], using: departingTicket)
        XCTAssertTrue(app.staticTexts["Noel"].waitForExistence(timeout: 5))
        button("present-room").tap()
        _ = button("close-presentation")
        defer { XCUIDevice.shared.orientation = .portrait }
        XCUIDevice.shared.orientation = .landscapeLeft
        _ = button("room-next")
        // The button is already hittable while UIKit is still rotating the whole window.
        try await Task.sleep(for: .milliseconds(500))
        capture("Helskärm med QR-kod")
        button("room-next").tap()
        let progress = app.staticTexts["room-progress"]
        XCTAssertTrue(progress.waitForExistence(timeout: 8))
        XCTAssertTrue(progress.label.hasPrefix("Fråga 1 av 2"))
        let mirroredTopic = readyRoomTopic()
        XCTAssertTrue(app.staticTexts["question-time"].exists)
        XCTAssertFalse(app.progressIndicators.firstMatch.exists)
        for i in 0..<4 { XCTAssertTrue(button("room-answer-\(i)").isHittable) }
        let roomCategory = app.staticTexts["room-category"].firstMatch
        XCTAssertEqual(roomCategory.label, votedSubject)
        capture("Soffquizfråga")
        button("room-answer-0").tap()
        let shared = app.staticTexts["shared-answer-status"]
        let locked = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label == 'Svar låst'"), object: shared)
        await fulfillment(of: [locked], timeout: 4)
        XCTAssertEqual(roomCategory.label, votedSubject)
        XCTAssertFalse(app.staticTexts["room-verdict"].exists)
        XCTAssertFalse(app.staticTexts["room-explanation"].exists)
        XCTAssertFalse(app.staticTexts["room-answer-time"].exists)
        XCTAssertFalse(app.buttons["room-answer-1"].firstMatch.isEnabled)
        XCTAssertFalse(choiceLabel(0).contains("Mira"))
        XCTAssertFalse(choiceLabel(1).contains("Nils"))
        try await guest("answer", ["game": 1, "index": 0, "choice": 1])
        try await guest("answer", ["game": 1, "index": 0, "choice": 1], using: departingTicket)
        let next = button("room-next")
        let enabled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: next)
        await fulfillment(of: [enabled], timeout: 6)
        XCTAssertEqual(roomCategory.label, votedSubject)
        XCTAssertEqual(visibleTopic().label, mirroredTopic)
        XCTAssertTrue(choiceLabel(0).contains("Mira"))
        XCTAssertFalse(choiceLabel(0).contains("(du)"))
        // Two players share an initial. VoiceOver must still read both complete names.
        XCTAssertTrue(choiceLabel(1).contains("Nils") && choiceLabel(1).contains("Noel"))
        capture("Soffquizfacit")
        button("room-review").tap()
        XCTAssertTrue(app.staticTexts["room-correct-count"].waitForExistence(timeout: 4))
        XCTAssertEqual(roomCategory.label, votedSubject)
        XCTAssertEqual(visibleTopic().label, mirroredTopic)
        XCTAssertFalse(app.staticTexts["room-answer-time"].exists)
        capture("Alla svar på tv")
        next.tap()
        let advanced = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label BEGINSWITH 'Fråga 2 '"), object: progress)
        await fulfillment(of: [advanced], timeout: 8)
        button("close-presentation").tap()
        XCUIDevice.shared.orientation = .portrait
        XCTAssertTrue(app.staticTexts["room-progress"].waitForExistence(timeout: 6))
        XCTAssertTrue(app.staticTexts["room-progress"].label.hasPrefix("Fråga 2 "))
        XCTAssertEqual(roomCategory.label, votedSubject)
        XCTAssertTrue(removeGuest.exists)
        button("room-answer-2").tap()
        XCTAssertTrue(app.staticTexts["room-verdict"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["room-answer-3"].firstMatch.isEnabled)
        XCTAssertEqual(roomCategory.label, votedSubject)
        XCTAssertFalse(choiceLabel(2).contains("Mira (du)"))
        XCTAssertFalse(app.staticTexts["room-missed"].exists)
        let roomTime = app.staticTexts["room-answer-time"].firstMatch
        XCTAssertTrue(roomTime.waitForExistence(timeout: 4))
        XCTAssertGreaterThanOrEqual(roomTime.frame.minY, app.staticTexts["question-text"].frame.maxY)
        XCTAssertLessThanOrEqual(roomTime.frame.maxY, button("room-answer-0").frame.minY)
        capture("Värdens svar")
        try await guest("answer", ["game": 1, "index": 1, "choice": 3])
        try await guest("answer", ["game": 1, "index": 1, "choice": 2], using: departingTicket)
        XCTAssertTrue(app.staticTexts["room-correct-count"].waitForExistence(timeout: 5))
        let grouped = choiceLabel(2)
        XCTAssertTrue(grouped.contains("Mira (du)") && grouped.contains(" · ") && grouped.contains("Noel"))
        XCTAssertTrue(choiceLabel(3).contains("Nils"))
        capture("Namn vid svaren")
        app.swipeUp()
        XCTAssertEqual(roomCategory.label, votedSubject)
        XCTAssertTrue(removeGuest.exists)
        capture("Värdens resultat")
        let showResults = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: next)
        await fulfillment(of: [showResults], timeout: 6)
        next.tap()
        let again = button("room-rematch")
        XCTAssertTrue(removeGuest.exists)
        // The podium and score count settle independently of the rematch control.
        try await Task.sleep(for: .milliseconds(850))
        capture("Slutresultat")
        XCTAssertEqual(room.value as? String, "Ansluten")
        try await guest("leave", ["game": 1], using: departingTicket)
        let gone = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: app.staticTexts["Noel"])
        await fulfillment(of: [gone], timeout: 5)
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
        let hostTopic = readyRoomTopic()
        XCTAssertTrue(app.staticTexts["question-time"].exists)
        XCTAssertFalse(app.progressIndicators.firstMatch.exists)
        let mixedSubject = roomCategory.label
        XCTAssertNotEqual(mixedSubject, "Blandat")
        button("room-answer-1").tap()
        XCTAssertTrue(app.staticTexts["room-verdict"].waitForExistence(timeout: 5))
        let questionCategory = try await guest("answer", ["game": 2, "index": 0, "choice": 2])
        XCTAssertEqual(questionCategory, mixedSubject)
        XCTAssertTrue(app.staticTexts["room-correct-count"].waitForExistence(timeout: 5))
        XCTAssertEqual(roomCategory.label, mixedSubject)
        XCTAssertEqual(visibleTopic().label, hostTopic)

        // Dismissing the warning keeps the result. Confirming in full screen
        // keeps the same room and removes any pending answer from the last game.
        let warning = app.alerts["Avbryt quizet?"]
        button("room-cancel").tap()
        XCTAssertTrue(warning.waitForExistence(timeout: 4))
        capture("Avbryt quiz")
        warning.buttons["Fortsätt spela"].tap()
        XCTAssertTrue(app.staticTexts["room-correct-count"].exists)
        button("present-room").tap()
        button("room-cancel").tap()
        XCTAssertTrue(warning.waitForExistence(timeout: 4))
        warning.buttons["Avbryt quiz"].tap()
        XCTAssertTrue(app.staticTexts["Häng med!"].waitForExistence(timeout: 5))
        XCTAssertFalse(roomCategory.exists)
        button("close-presentation").tap()
        _ = button("room-vote")
        XCTAssertEqual(room.label, "Rum \(code)")
        XCTAssertTrue(app.staticTexts["Nils"].exists)
        XCTAssertTrue(app.staticTexts["Mira"].exists)
        XCTAssertFalse(app.buttons["room-cancel"].exists)
        // A non-playing host can also cancel a live question.
        participating.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap()
        await checkParticipation("0")
        button("room-next").tap()
        XCTAssertTrue(progress.waitForExistence(timeout: 5))
        let nonPlayerTopic = readyRoomTopic()
        XCTAssertFalse(app.buttons["room-answer-0"].firstMatch.isEnabled)
        XCTAssertTrue(removeGuest.exists)
        try await guest("answer", ["game": 3, "index": 0, "choice": 3])
        XCTAssertTrue(app.staticTexts["room-correct-count"].waitForExistence(timeout: 5))
        XCTAssertEqual(visibleTopic().label, nonPlayerTopic)
        XCTAssertTrue(choiceLabel(3).contains("Nils"))
        capture("Spelledarens facit")
        let advance = XCTNSPredicateExpectation(predicate: NSPredicate(format: "enabled == true"), object: next)
        await fulfillment(of: [advance], timeout: 5)
        next.tap()
        let open = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label BEGINSWITH 'Fråga 2 '"), object: progress)
        await fulfillment(of: [open], timeout: 5)
        button("room-cancel").tap()
        XCTAssertTrue(warning.waitForExistence(timeout: 4))
        warning.buttons["Avbryt quiz"].tap()
        XCTAssertTrue(app.staticTexts["Samla gänget!"].waitForExistence(timeout: 5))
        await checkParticipation("0")
        XCTAssertEqual(room.label, "Rum \(code)")
        XCTAssertTrue(app.staticTexts["Nils"].exists)
        XCTAssertFalse(progress.exists)
        let removeWarning = app.alerts["Ta bort Nils?"]
        app.swipeUp()
        removeGuest.tap()
        XCTAssertTrue(removeWarning.waitForExistence(timeout: 4))
        capture("Ta bort spelare")
        removeWarning.buttons["Avbryt"].tap()
        XCTAssertTrue(app.staticTexts["Nils"].exists)
        removeGuest.tap()
        XCTAssertTrue(removeWarning.waitForExistence(timeout: 4))
        removeWarning.buttons["Ta bort"].tap()
        XCTAssertTrue(app.staticTexts["Väntar på första spelaren …"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["Nils"].exists)
        XCTAssertFalse(next.isEnabled)
        button("Tillbaka").tap()
        XCTAssertEqual(button("profile").label, "Din profil, Saga", "A room nickname stays in that room")
        button("enter-duel-code").tap()
        XCTAssertTrue(app.staticTexts["Dueller kräver konto"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.textFields["Duellkod"].exists)
        button("Tillbaka").tap()
        button("challenge").tap()
        XCTAssertTrue(app.staticTexts["Dueller kräver konto"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["duel-category"].firstMatch.exists)
        capture("Duellinloggning")
        button("test-account").tap()
        let invitation = button("copy-duel-code")
        let duelCode = try XCTUnwrap(invitation.label.split(separator: " ").last)
        XCTAssertEqual(duelCode.count, 5)
        XCTAssertTrue(button("share-duel").isEnabled)
        XCTAssertTrue(app.staticTexts["Väntar på en vän"].exists)
        XCTAssertFalse(app.buttons["duel-category"].firstMatch.exists)
        capture("Duellinbjudan")

        let peer: Session = try await peerPost("users", body: ["name": "Mira"])
        let join = "invites/\(duelCode)/join"
        let blocked: API.ErrorBody = try await peerPost(join, token: peer.token, status: 403)
        XCTAssertEqual(blocked.error.code, "account_required")
        XCTAssertFalse(app.buttons["duel-category"].firstMatch.exists)
        let account: Session = try await peerPost("auth/test-account", token: peer.token)
        let joined: Duel = try await peerPost(join, token: account.token)
        XCTAssertEqual(joined.status, "active")
        XCTAssertEqual(joined.players.count, 2)
        XCTAssertNotNil(joined.deadline)
        let category = button("duel-category")
        XCTAssertFalse(invitation.exists)
        capture("Duell")
        category.tap()
        // The player picking a category goes straight into their round.
        XCTAssertTrue(counter.waitForExistence(timeout: 8))
        XCTAssertEqual(counter.label, "Fråga 1 av 3")
        XCTAssertTrue(app.staticTexts["question-time"].exists)
        button("option-1").tap()
        _ = button("continue")
        capture("Duellfacit")
    }
}


/// Attach I/O > External Displays > 1280×720 in Simulator, then run this
/// case with a local Worker. Each attachment pair comes from one live room.
final class ExternalDisplayTests: XCTestCase {
    @MainActor
    func testTelevisionControls() async throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["--local-smoke-test", "-AppleLanguages", "(sv)", "-AppleLocale", "sv_SE", "-questionLanguage", "sv"]
        XCUIDevice.shared.orientation = .portrait
        app.launch()

        func button(_ id: String) -> XCUIElement {
            let item = app.buttons[id].firstMatch
            XCTAssertTrue(item.waitForExistence(timeout: 8), id)
            return item
        }
        func capture(_ name: String) {
            for (index, screen) in XCUIScreen.screens.enumerated() {
                let shot = XCTAttachment(screenshot: screen.screenshot())
                shot.name = (index == 0 ? "Mobil " : "Tv ") + name
                shot.lifetime = .keepAlways
                add(shot)
            }
        }

        button("play-guest").tap()
        let field = app.textFields["nickname"]
        XCTAssertTrue(field.waitForExistence(timeout: 8))
        field.tap()
        field.typeText("Mira\n")
        button("host").tap()
        button("room-host").tap()
        let room = app.staticTexts["room-code"].firstMatch
        XCTAssertTrue(room.waitForExistence(timeout: 8))
        guard XCUIScreen.screens.count > 1 else {
            button("airplay-help").tap()
            XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Skärmdubblering'")).firstMatch.waitForExistence(timeout: 4))
            capture("AirPlay")
            button("airplay-close").tap()
            XCTAssertTrue(button("present-room").isEnabled)
            XCTAssertFalse(app.buttons["external-settings"].exists)
            return
        }
        let settings = button("external-settings")
        XCTAssertFalse(app.buttons["present-room"].exists)
        let code = try XCTUnwrap(room.label.split(separator: " ").last)
        XCTAssertEqual(code.count, 6)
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
        try await guest("vote", ["game": 1, "categories": ["Musik"], "count": 1])
        XCTAssertTrue(app.staticTexts["Nils"].firstMatch.waitForExistence(timeout: 5))
        let tally = app.staticTexts["room-voting-result"].firstMatch
        let single = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label BEGINSWITH '1 fråga '"), object: tally)
        await fulfillment(of: [single], timeout: 5)
        capture("lobby")
        let tv = XCUIScreen.screens[1]
        let image = tv.screenshot().image
        XCTAssertGreaterThan(image.size.width, image.size.height)
        let context = CIContext(options: [.useSoftwareRenderer: true])
        let reader = try XCTUnwrap(CIDetector(ofType: CIDetectorTypeQRCode, context: context))
        let qr = reader.features(in: CIImage(cgImage: try XCTUnwrap(image.cgImage))).first as? CIQRCodeFeature
        XCTAssertEqual(qr?.messageString, "http://127.0.0.1:8787/play/\(code)")
        // A scannable code can still belong to a smaller window in the top left.
        // On a full TV canvas the invitation sits to the right of the midpoint.
        let bounds = try XCTUnwrap(qr?.bounds)
        let pixels = try XCTUnwrap(image.cgImage)
        let scale = min(CGFloat(pixels.width) / 1280, CGFloat(pixels.height) / 720)
        guard bounds.midX > CGFloat(pixels.width) / 2 + 160 * scale,
              bounds.height > 160 * scale else {
            return XCTFail("TV invitation at \(bounds) does not fill the expected area of \(pixels.width) × \(pixels.height)")
        }
        settings.tap()
        let sound = app.switches["external-sound"].firstMatch
        XCTAssertTrue(sound.waitForExistence(timeout: 4))
        XCTAssertEqual(sound.value as? String, "1")
        sound.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap()
        XCTAssertEqual(sound.value as? String, "0")
        capture("tv-inställningar")
        button("external-pause").tap()
        XCTAssertTrue(app.staticTexts["Tv-visningen är pausad"].firstMatch.waitForExistence(timeout: 4)
                      || settings.label.contains("pausad"))
        capture("paus")
        settings.tap()
        button("external-pause").tap()
        XCTAssertEqual(room.label, "Rum \(code)")
        button("room-next").tap()
        let answer = button("room-answer-1")
        XCTAssertTrue(answer.isEnabled)
        answer.tap()
        XCTAssertTrue(app.staticTexts["room-verdict"].firstMatch.waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["room-correct-count"].firstMatch.exists)
        capture("privat svar")
        try await guest("answer", ["game": 1, "index": 0, "choice": 3])
        XCTAssertTrue(app.staticTexts["room-correct-count"].firstMatch.waitForExistence(timeout: 5))
        capture("alla svar")
        button("room-next").tap()
        let rematch = button("room-rematch")
        capture("resultat")
        rematch.tap()
        XCTAssertTrue(settings.waitForExistence(timeout: 5))
        XCTAssertEqual(room.label, "Rum \(code)")
        button("room-next").tap()
        _ = button("room-answer-3")
        button("room-cancel").tap()
        app.alerts["Avbryt quizet?"].buttons["Avbryt quiz"].tap()
        XCTAssertTrue(settings.waitForExistence(timeout: 5))
        XCTAssertEqual(room.label, "Rum \(code)")
        button("Tillbaka").tap()
        _ = button("host")
        capture("efter avslut")
    }
}

final class PoolReviewTests: XCTestCase {
    func testReviewDistinguishesTimeoutAndMissingHistory() throws {
        let data = Data("""
        {
            "number":1,"score":1,"players":1,"rank":1,"timeMs":32050,"distribution":[0,1,0,0],
            "questions":[
                {"question":"A","topic":"Äldre","correctAnswer":"A","correctShare":0,"you":"wrong"},
                {"question":"B","category":"Film","correctAnswer":"B","correctShare":1,"you":"right",
                 "yourAnswer":"B","elapsedMs":1250,"explanation":" Bra! ","source":{"title":"a","url":"https://example.com"}},
                {"question":"C","correctAnswer":"C","correctShare":0,"you":"wrong","timedOut":true,
                 "elapsedMs":20000,"explanation":" ","source":{"title":"b","url":"file:///tmp/no"}}
            ]
        }
        """.utf8)
        let result = try JSONDecoder().decode(Standing.self, from: data)
        XCTAssertEqual(result.missed, [0, 2])
        XCTAssertEqual(result.questions[0].mistake, "Fel svar")
        XCTAssertNil(result.questions[0].answerTime)
        XCTAssertNil(result.questions[1].mistake)
        XCTAssertEqual(result.questions[1].answerTime, seconds(1250))
        XCTAssertEqual(result.questions[1].note, "Bra!")
        XCTAssertNotNil(result.questions[1].sourceURL)
        XCTAssertEqual(result.questions[2].mistake, "Tiden gick ut")
        XCTAssertNil(result.questions[2].answerTime)
        XCTAssertNil(result.questions[2].note)
        XCTAssertNil(result.questions[2].sourceURL)
    }

    /// The local comparison guest completes the same set. Use its result to
    /// choose three misses deterministically despite each player's shuffle.
    private func comparisonRound(category: String? = nil, language: String = "sv") async throws -> Standing {
        var token: String?
        func call<T: Decodable>(_ path: String, _ body: [String: Any]? = nil) async throws -> T {
            let url = try XCTUnwrap(URL(string: "http://127.0.0.1:8787/api/\(path)"))
            var request = URLRequest(url: url)
            request.setValue("ios", forHTTPHeaderField: "X-WhosWiser-Client")
            request.setValue(language, forHTTPHeaderField: "X-Question-Language")
            if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
            if let body {
                request.httpMethod = "POST"
                request.httpBody = try JSONSerialization.data(withJSONObject: body)
                request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            }
            let (data, reply) = try await URLSession.shared.data(for: request)
            XCTAssertEqual((reply as? HTTPURLResponse)?.statusCode, 200, path)
            return try JSONDecoder().decode(T.self, from: data)
        }
        let peer: Session = try await call("users", ["name": "Elias"])
        token = peer.token
        let plan: PoolNext = try await call("pool/next", category.map { ["category": $0] } ?? [:])
        let ticket = try XCTUnwrap(plan.ticket)
        let path = "pool/sets/\(ticket.setId)"
        for _ in 0..<ticket.questionCount {
            let question: Question = try await call("\(path)/reveal", [:])
            let _: Verdict = try await call("\(path)/answer", ["round": 0, "index": question.index, "choice": 0])
        }
        return try await call("\(path)/result")
    }

    @MainActor
    func testEnglishRound() async throws {
        continueAfterFailure = false
        let reference = try await comparisonRound(category: "Djur", language: "en")
        let first = try XCTUnwrap(reference.questions.first)
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments = ["--local-smoke-test", "-AppleLanguages", "(en)", "-AppleLocale", "en_GB",
                               "-questionLanguage", ""]
        app.launch()

        func button(_ id: String) -> XCUIElement {
            let item = app.buttons[id].firstMatch
            XCTAssertTrue(item.waitForExistence(timeout: 12), id)
            return item
        }
        button("play-guest").tap()
        let field = app.textFields["nickname"]
        XCTAssertTrue(field.waitForExistence(timeout: 4))
        field.tap()
        field.typeText("Sam\n")
        let play = button("pool")
        XCTAssertEqual(play.label, "Play Everyone, 10 questions")
        XCTAssertEqual(button("profile").label, "Your profile, Sam")
        XCTAssertEqual(button("host").label, "Couch Quiz, create or join")
        let home = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        home.name = "English home"
        home.lifetime = .keepAlways
        add(home)
        play.tap()
        let animals = button("pool-djur")
        XCTAssertTrue(animals.label.contains("Animals"))
        animals.tap()
        let option = button("option-0")
        XCTAssertEqual(app.staticTexts["play-progress"].label, "Question 1 of 10")
        XCTAssertEqual(app.staticTexts["room-category"].label, "Animals")
        XCTAssertEqual(app.staticTexts["question-text"].label, first.question)
        let labels = (0..<4).map { app.buttons["option-\($0)"].firstMatch.label }
        XCTAssertTrue(labels.contains(first.correctAnswer))
        // On slower simulators XCUITest may wait for the full timer to go idle.
        if option.isEnabled { option.tap() }
        _ = button("continue")
        let time = app.staticTexts["play-answer-time"]
        if time.exists {
            XCTAssertTrue(time.label.hasPrefix("Your time"))
        } else {
            XCTAssertEqual(app.staticTexts["verdict"].label, "Time’s up")
        }
        if let note = first.note {
            XCTAssertEqual(app.staticTexts["play-explanation"].label, note)
        }
        let answer = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        answer.name = "English answer"
        answer.lifetime = .keepAlways
        add(answer)
        button("report-open").tap()
        XCTAssertTrue(button("report-reason-unclear").label.contains("Unclear question"))
    }

    @MainActor
    func testMixedRoundReview() async throws {
        continueAfterFailure = false
        let peer = try await comparisonRound()
        XCTAssertEqual(peer.questions.count, 10)
        XCTAssertNil(peer.category)
        let app = XCUIApplication()
        XCUIDevice.shared.orientation = .portrait
        app.launchArguments += ["--local-smoke-test", "-AppleLanguages", "(sv)", "-AppleLocale", "sv_SE", "-questionLanguage", "sv"]
        app.launch()

        func button(_ id: String) -> XCUIElement {
            let element = app.buttons[id].firstMatch
            XCTAssertTrue(element.waitForExistence(timeout: 8), id)
            return element
        }
        func capture(_ name: String) {
            let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            shot.lifetime = .keepAlways
            shot.name = name
            add(shot)
        }

        button("play-guest").tap()
        let field = app.textFields["nickname"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        field.tap()
        field.typeText("Mira\n")
        button("pool").tap()
        button("mixed").tap()

        let misses = [2, 5, 8]
        var picks: [String] = []
        for (index, row) in peer.questions.enumerated() {
            let pattern = misses.contains(index) ? "label != %@" : "label == %@"
            let predicate = NSPredicate(format: "identifier BEGINSWITH 'option-' AND enabled == true AND " + pattern,
                                        row.correctAnswer)
            let option = app.buttons.matching(predicate).firstMatch
            XCTAssertTrue(option.waitForExistence(timeout: 10), row.question)
            picks.append(option.label)
            option.tap()
            button("continue").tap()
        }

        let filter = button("review-filter")
        XCTAssertEqual(app.descendants(matching: .any)["review-score"].firstMatch.label, "7 av 10 rätt")
        XCTAssertEqual(filter.label, "3 missade")
        let replay = button("review-replay")
        let subjects = button("review-subjects")
        XCTAssertLessThanOrEqual(subjects.frame.maxX, replay.frame.minX)
        let first = button("review-question-1")
        XCTAssertTrue(first.label.contains(picks[0]))
        try await Task.sleep(for: .milliseconds(800))
        capture("Blandat resultat")

        filter.tap()
        XCTAssertTrue(filter.isSelected)
        XCTAssertFalse(first.exists)
        let missed = button("review-question-3")
        let row = peer.questions[2]
        XCTAssertTrue(missed.label.contains(try XCTUnwrap(row.category)))
        XCTAssertTrue(missed.label.contains(picks[2]))
        XCTAssertTrue(missed.label.contains(row.correctAnswer))
        let share = app.descendants(matching: .any)["review-share-3"].firstMatch
        XCTAssertFalse(share.exists)
        capture("Blandat missade")
        missed.tap()
        XCTAssertTrue(share.waitForExistence(timeout: 4))
        if let note = row.note { XCTAssertEqual(app.staticTexts["review-explanation-3"].label, note) }
        capture("Blandat förklaring")
        XCTAssertTrue(replay.isHittable)
        missed.tap()
        XCTAssertFalse(share.exists)
        // The second missed card sits just above the bottom buttons on
        // portrait iPhones. Expanding it should reveal even its last line.
        let lower = button("review-question-6")
        lower.tap()
        let lastLine = peer.questions[5].sourceURL == nil ? "review-share-6" : "review-source-6"
        let end = app.descendants(matching: .any)[lastLine].firstMatch
        XCTAssertTrue(end.waitForExistence(timeout: 4))
        XCTAssertLessThanOrEqual(end.frame.maxY, replay.frame.minY)
        capture("Blandat nedre frågan")
        lower.tap()
        filter.tap()
        XCTAssertTrue(first.waitForExistence(timeout: 4))
        app.swipeUp()
        XCTAssertTrue(replay.isHittable)
        XCTAssertTrue(subjects.isHittable)
        subjects.tap()
        XCTAssertTrue(button("mixed").isEnabled)
        button("Tillbaka").tap()
        XCTAssertTrue(button("home-play").isSelected)
    }
}

/// The other phone is a local HTTP host. The app under test has only a guest profile.
final class CouchQuizGuestTests: XCTestCase {
    @MainActor
    func testNativePlayerJoinsVotesAnswersRejoinsAndLeaves() async throws {
        continueAfterFailure = false
        var token: String?
        func host<T: Decodable>(_ path: String, _ body: [String: Any]? = nil) async throws -> T {
            let url = try XCTUnwrap(URL(string: "http://127.0.0.1:8787/api/\(path)"))
            var request = URLRequest(url: url)
            request.setValue("ios", forHTTPHeaderField: "X-WhosWiser-Client")
            if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
            if let body {
                request.httpMethod = "POST"
                request.httpBody = try JSONSerialization.data(withJSONObject: body)
                request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            }
            let (data, reply) = try await URLSession.shared.data(for: request)
            XCTAssertEqual((reply as? HTTPURLResponse)?.statusCode, 200, path)
            return try JSONDecoder().decode(T.self, from: data)
        }
        let profile: Session = try await host("users", ["name": "Mira"])
        token = profile.token
        let first: Room = try await host("rooms", ["play": true])
        let path = "rooms/\(first.code)"
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments = ["--local-smoke-test", "-AppleLanguages", "(sv)", "-questionLanguage", "sv"]
        app.launch()
        func button(_ id: String) -> XCUIElement {
            let item = app.buttons[id].firstMatch
            XCTAssertTrue(item.waitForExistence(timeout: 10), id)
            return item
        }
        func enter(_ id: String, _ text: String) {
            let field = app.textFields[id].firstMatch
            XCTAssertTrue(field.waitForExistence(timeout: 5), id)
            field.tap()
            field.typeText(text)
        }
        button("play-guest").tap()
        enter("nickname", "Mira\n")
        button("host").tap()
        XCTAssertTrue(button("room-host").exists)
        XCTAssertFalse(app.images["room-qr"].exists)
        button("room-join").tap()
        XCTAssertFalse(button("guest-submit").isEnabled)
        enter("guest-code", first.code.lowercased())
        XCTAssertEqual(app.textFields["guest-name"].value as? String, "Mira")
        button("guest-submit").tap()
        XCTAssertTrue(app.staticTexts["Namnet är upptaget. Välj ett annat."].waitForExistence(timeout: 5))
        button("guest-clear").tap()
        enter("guest-name", "Liv\n")
        let code = app.staticTexts["room-code"].firstMatch
        XCTAssertTrue(code.waitForExistence(timeout: 8))
        XCTAssertEqual(code.label, "Rum \(first.code)")
        for id in ["room-next", "present-room", "airplay-help", "room-kick-Mira", "room-cancel"] {
            XCTAssertFalse(app.buttons[id].exists, id)
        }
        XCTAssertFalse(app.switches["room-participate"].exists)
        button("room-vote").tap()
        button("vote-custom").tap()
        enter("vote-number", "1")
        button("vote-save").tap()
        let voted = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label == 'Din röst är sparad'"),
                                              object: app.staticTexts["room-voting-result"])
        await fulfillment(of: [voted], timeout: 5)
        // Back keeps the same seat. Returning must not create another player.
        button("Tillbaka").tap()
        XCTAssertEqual(button("profile").label, "Din profil, Mira")
        button("host").tap()
        button("room-resume").tap()
        XCTAssertTrue(code.waitForExistence(timeout: 5))
        let lobby: Room = try await host(path)
        XCTAssertEqual(lobby.players.count, 2)
        XCTAssertEqual(lobby.total, 1)
        XCUIDevice.shared.press(.home)
        let _: Room = try await host(path + "/next", ["game": 1, "index": -1])
        app.activate()
        button("room-answer-0").tap()
        XCTAssertTrue(app.staticTexts["room-verdict"].waitForExistence(timeout: 5))
        XCTAssertFalse(button("room-answer-1").isEnabled)
        let _: Room = try await host(path + "/answer", ["game": 1, "index": 0, "choice": 1])
        XCTAssertTrue(app.staticTexts["room-correct-count"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["room-next"].exists)
        let _: Room = try await host(path + "/next", ["game": 1, "index": 0])
        XCTAssertTrue(app.staticTexts["room-winner"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["room-rematch"].exists)
        let _: Room = try await host(path + "/rematch", ["game": 1])
        _ = button("room-vote")
        button("room-leave").tap()
        app.alerts.buttons["Lämna rummet"].tap()
        _ = button("host")
        let after: Room = try await host(path)
        XCTAssertEqual(after.players.map(\.name), ["Mira"])
        button("host").tap()
        _ = button("room-host")
        XCTAssertFalse(app.buttons["room-resume"].exists)
    }
}
