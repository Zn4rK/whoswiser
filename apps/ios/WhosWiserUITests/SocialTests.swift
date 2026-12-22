import XCTest

final class SocialTests: XCTestCase {
    func testCodeRulesAndUnreadTotals() throws {
        XCTAssertEqual(FriendsSnapshot.normalize("aaBB 12-34"), "AABB1234")
        for invalid in ["", "AABB12", "AABB!234", "ÄABB1234", "AABB12345"] {
            XCTAssertNil(FriendsSnapshot.normalize(invalid))
        }
        let state = FriendsSnapshot(code: "AABB1234", agreed: true, suspended: false, people: [
            Friend(id: "a", name: "Ada", relation: .friend, unread: 2, latest: "Hej", at: 1),
            Friend(id: "b", name: "Bo", relation: .incoming, unread: 0, latest: nil, at: 2),
            Friend(id: "c", name: "Nils", relation: .outgoing, unread: 0, latest: nil, at: 3),
            Friend(id: "d", name: "Linn", relation: .blocked, unread: 4, latest: nil, at: 4)
        ])
        XCTAssertEqual(state.badge, 3)
        XCTAssertNil(ChatMessage.validation(String(repeating: "ä", count: 500)))
        XCTAssertNotNil(ChatMessage.validation(String(repeating: "ä", count: 501)))
        XCTAssertNotNil(ChatMessage.validation("a\nb\nc\nd\ne\nf"))
    }

    func testChatPagesMergeWithoutDuplicates() {
        func page(_ range: ClosedRange<Int64>) -> ChatPage {
            ChatPage(messages: range.map { ChatMessage(id: $0, sender: "b", text: "Hej", at: 1, duelCode: nil) },
                     more: range.lowerBound > 1)
        }
        var history = ChatHistory()
        history.update(page(41...80))
        history.update(page(1...40), older: true)
        history.include(page(80...80).messages[0])
        history.update(page(42...81))
        XCTAssertEqual(history.messages.map(\.id), Array(Int64(1)...81))
        XCTAssertFalse(history.more)
        history.update(page(200...239))
        XCTAssertEqual(history.messages.first?.id, 200)
        XCTAssertTrue(history.more)
        history.update(ChatPage(messages: [], more: false))
        XCTAssertTrue(history.messages.isEmpty)
        history.include(page(80...80).messages[0])
        history.update(page(41...80))
        XCTAssertTrue(history.more)
        var attempt = ChatAttempt(content: .text("Hej"))
        let nonce = attempt.nonce
        attempt.error = "Avbrott"
        attempt.error = nil
        XCTAssertEqual(nonce, attempt.nonce)
        XCTAssertNotEqual(nonce, ChatAttempt(content: .text("Hej")).nonce)
    }

    /// The second player uses the local Wrangler test identity. No credentials or
    /// test-only authentication are used against a remote deployment.
    @MainActor
    func testFriendsAndMessages() async throws {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication()
        app.launchArguments += ["--local-smoke-test", "-AppleLanguages", "(sv)", "-AppleLocale", "sv_SE", "-questionLanguage", "sv"]
        app.launch()

        func button(_ name: String) -> XCUIElement {
            let item = app.buttons[name].firstMatch
            XCTAssertTrue(item.waitForExistence(timeout: 10), name)
            return item
        }
        func capture(_ name: String) {
            let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
            attachment.lifetime = .keepAlways
            attachment.name = name
            add(attachment)
        }
        button("play-guest").tap()
        let field = app.textFields["nickname"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        field.tap()
        field.typeText("Vilma\n")
        button("friends").tap()
        XCTAssertTrue(app.staticTexts["Vänner kräver konto"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["friend-code"].exists)
        button("test-account").tap()
        let consent = button("friends-agree")
        XCTAssertFalse(app.buttons["add-friend"].exists)
        capture("Regler för vänner")
        consent.tap()
        let own = app.staticTexts["friend-code"].firstMatch
        XCTAssertTrue(own.waitForExistence(timeout: 8))
        let myCode = try XCTUnwrap(FriendsSnapshot.normalize(own.label))

        button("home-profile").tap()
        button("profile-edit-name").tap()
        let name = app.textFields["profile-name-field"].firstMatch
        XCTAssertTrue(name.waitForExistence(timeout: 4))
        XCTAssertEqual(name.value as? String, "Vilma")
        button("profile-name-clear").tap()
        name.typeText("Vera")
        button("profile-name-save").tap()
        XCTAssertTrue(app.staticTexts["Vera"].waitForExistence(timeout: 8))
        button("friends").tap()
        XCTAssertTrue(own.waitForExistence(timeout: 8))
        XCTAssertEqual(FriendsSnapshot.normalize(own.label), myCode)

        struct LocalSession: Decodable { let token: String }
        var token: String?
        func call<T: Decodable>(_ path: String, _ body: [String: Any]? = nil) async throws -> T {
            let endpoint = try XCTUnwrap(URL(string: "http://127.0.0.1:8787/api/\(path)"))
            var request = URLRequest(url: endpoint)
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
        let guest: LocalSession = try await call("users", ["name": "Nils"])
        token = guest.token
        let peer: LocalSession = try await call("auth/test-account", [:])
        token = peer.token
        let ready: FriendsSnapshot = try await call("friends/agree", ["accept": true])
        button("add-friend").tap()
        let code = app.textFields["friend-code-field"]
        XCTAssertTrue(code.waitForExistence(timeout: 4))
        code.tap()
        code.typeText(String(ready.code.prefix(4)) + "-" + String(ready.code.suffix(4)))
        let send = button("friend-request")
        XCTAssertTrue(send.isHittable)
        XCTAssertLessThanOrEqual(send.frame.maxY, button("home-play").frame.minY - 12)
        capture("Lägg till vän")
        send.tap()
        let cancel = app.buttons["friend-cancel"].firstMatch
        guard cancel.waitForExistence(timeout: 10) else {
            XCTFail("The outgoing request must be visible after sending")
            return
        }
        cancel.tap()
        let cancelled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"),
                                                   object: app.buttons["friend-cancel"].firstMatch)
        await fulfillment(of: [cancelled], timeout: 8)
        let requested: FriendsSnapshot = try await call("friends/request", ["code": myCode])
        let target = try XCTUnwrap(requested.people.first { $0.relation == .outgoing })
        XCTAssertEqual(target.name, "Vera")
        let path = "friends/\(target.id)"
        button("friend-accept").tap()
        _ = button("friend-chat-button")
        let nonce = UUID().uuidString
        let first: ChatMessage = try await call("\(path)/messages", ["text": "Redo för en duell?", "nonce": nonce])
        let repeated: ChatMessage = try await call("\(path)/messages", ["text": "Redo för en duell?", "nonce": nonce])
        XCTAssertEqual(repeated.id, first.id)
        let row = button("friend-chat")
        let arrived = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label CONTAINS %@", first.text), object: row)
        await fulfillment(of: [arrived], timeout: 8)
        capture("Vänner")
        button("friend-chat-button").tap()
        XCTAssertTrue(app.staticTexts[first.text].waitForExistence(timeout: 8))
        let draft = app.descendants(matching: .any)["chat-draft"].firstMatch
        XCTAssertTrue(draft.waitForExistence(timeout: 4))
        draft.tap()
        draft.typeText("Ja, vi kör!")
        button("chat-send").tap()
        let sent = app.staticTexts["Ja, vi kör!"].firstMatch
        XCTAssertTrue(sent.waitForExistence(timeout: 8))
        let confirmed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"),
                                                   object: app.staticTexts["Skickar …"].firstMatch)
        await fulfillment(of: [confirmed], timeout: 8)
        let replies: ChatPage = try await call("\(path)/messages")
        XCTAssertEqual(replies.messages.map(\.text), [first.text, "Ja, vi kör!"])
        button("chat-challenge").tap()
        button("Skicka utmaning").tap()
        let invite = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Duellkod '")).firstMatch
        XCTAssertTrue(invite.waitForExistence(timeout: 8))
        let _: ChatMessage = try await call("\(path)/challenge", ["nonce": UUID().uuidString])
        let join = button("chat-join")
        capture("Chatt med duell")
        join.tap()
        XCTAssertTrue(app.staticTexts["Nils utmanar dig!"].waitForExistence(timeout: 8))
    }
}
