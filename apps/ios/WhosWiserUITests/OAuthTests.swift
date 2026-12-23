import XCTest

final class OAuthTests: XCTestCase {
    let origin = URL(string: "https://whoswiser.com")!
    let state = String(repeating: "q", count: 43)
    let code = String(repeating: "_", count: 43)
    var start: OAuthStart {
        OAuthStart(url: origin.appending(path: "api/auth/authorize"), state: state)
    }

    func testSharedDuelInstructionsIncludeLinkCodeAndSignInInBothLanguages() {
        let api = API(token: ReviewAccount.prefix + state)
        for language in [AppLanguage.sv, .en] {
            let message = api.duelInvitation("ABC23", language: language)
            XCTAssertTrue(message.contains(language == .sv ? "ladda ner appen" : "download the app"))
            XCTAssertTrue(message.contains(language == .sv ? "Apple eller Google" : "Apple or Google"))
            XCTAssertTrue(message.contains(language == .sv ? "duellkoden ABC23" : "duel code ABC23"))
            XCTAssertTrue(message.hasSuffix("\n" + api.invite("ABC23").absoluteString))
            XCTAssertEqual(Invite.parse(message, origin: api.origin), "ABC23")
            XCTAssertNil(Invite.parse(message, origin: origin))
            XCTAssertFalse(message.contains(state))
        }
    }

    func testDuelCodeAndLinkStaySeparateFromRoomAndAccountLinks() {
        for input in [" abc23 ", "https://whoswiser.com/join/abc23", "whoswiser://join/ABC23"] {
            XCTAssertEqual(Invite.parse(input, origin: origin), "ABC23")
        }
        for input in ["ABC234", "AB1CD", "ABOCD", "ABCß", "whoswiser://play/ABC23", "whoswiser://auth/ABC23",
                      "whoswiser://join/a/ABC23", "whoswiser://join/ABC23?key=x", "https://elsewhere.invalid/join/ABC23",
                      "https://whoswiser.com/play/ABC23", "http://whoswiser.com/join/ABC23"] {
            XCTAssertNil(Invite.parse(input, origin: origin), input)
        }
    }

    func testDuelWaitsForSecondPlayerEvenWithAnOlderFirstTurnSnapshot() throws {
        func snapshot(_ status: String, _ action: String, players: Int) throws -> Duel {
            let data = try JSONSerialization.data(withJSONObject: [
                "id": "test", "code": "ABC23", "status": status, "action": action,
                "players": (0..<players).map { ["id": String($0), "name": "Player \($0)"] },
                "you": 0, "round": 0, "totalRounds": 6, "rounds": [], "scores": [0, 0],
                "forfeited": false, "categoryChoices": ["Djur"]
            ] as [String: Any])
            return try JSONDecoder().decode(Duel.self, from: data)
        }
        for action in ["wait", "pick", "play"] {
            let duel = try snapshot("open", action, players: 1)
            XCTAssertTrue(duel.awaitingOpponent)
            XCTAssertFalse(duel.mine)
            XCTAssertEqual(duel.action, .wait)
        }
        XCTAssertFalse(try snapshot("active", "pick", players: 1).mine)
        XCTAssertTrue(try snapshot("active", "pick", players: 2).mine)
        XCTAssertEqual(try snapshot("active", "play", players: 2).action, .play)
        XCTAssertEqual(try snapshot("finished", "done", players: 1).action, .done)
    }

    func testLanguageOverrideTravelsOnEveryRequest() throws {
        let defaults = UserDefaults.standard
        let key = QuestionLanguage.key
        let original = defaults.string(forKey: key)
        defer { defaults.set(original, forKey: key) }
        let api = API(token: ReviewAccount.prefix + state)
        for selected in ["sv", "en", QuestionLanguage.automatic] {
            defaults.set(selected, forKey: key)
            let expected = selected.isEmpty ? AppLanguage.current.rawValue : selected
            for path in ["auth/finish", "duels", "duels/1/reveal", "progress", "pool/next", "rooms"] {
                let request = api.makeRequest(path, body: nil)
                XCTAssertEqual(request.value(forHTTPHeaderField: "X-Question-Language"), expected)
            }
            let socket = try api.roomSocket("ABCDEF")
            XCTAssertEqual(socket.originalRequest?.value(forHTTPHeaderField: "X-Question-Language"), expected)
            socket.cancel()
        }
    }

    func testDemoLoginUsesOnlyTypedCredentialsAndIsolatedTransport() throws {
        let request = try ReviewAccount.request(username: "demo", password: "typed value")
        XCTAssertEqual(request.url?.absoluteString, "https://whoswiser-review.eagerpatch.workers.dev/api/review/login")
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertNil(request.value(forHTTPHeaderField: "Authorization"))
        let body = try JSONDecoder().decode([String: String].self, from: XCTUnwrap(request.httpBody))
        XCTAssertEqual(body, ["username": "demo", "password": "typed value"])
        XCTAssertNil(ReviewAccount.network.configuration.urlCredentialStorage)
        XCTAssertNil(ReviewAccount.network.configuration.httpCookieStorage)
        XCTAssertFalse(ReviewAccount.network.configuration.httpShouldSetCookies)
    }

    func testDemoOnlyAcceptsItsOwnProviderAndTokenFormat() throws {
        let token = "review.ww." + code
        let player = try JSONDecoder().decode(Player.self, from: Data(#"{"id":"demo","name":"Demo","provider":"review"}"#.utf8))
        XCTAssertTrue(ReviewAccount.valid(Session(user: player, token: token)))
        for bad in [code, "review.ww.", String(token.dropLast()), token + "a", token + "\n", "review.ww." + String(repeating: "/", count: 43)] {
            XCTAssertFalse(ReviewAccount.valid(Session(user: player, token: bad)))
        }
        for provider in [Provider.apple, .google, nil] {
            let other = Player(id: "other", name: "Other", provider: provider)
            XCTAssertFalse(ReviewAccount.valid(Session(user: other, token: token)))
        }
    }

    func testDemoRoutesGameAndSocialTrafficAndInvitesAwayFromProduction() throws {
        let token = "review.ww." + state
        let api = API(token: token)
        let host = "whoswiser-review.eagerpatch.workers.dev"
        XCTAssertFalse(API(token: nil).isReview)
        XCTAssertFalse(API(token: state).isReview)
        XCTAssertFalse(api.castAvailable)
        XCTAssertEqual(api.invite("ABCDE").absoluteString, "https://\(host)/join/ABCDE")
        XCTAssertEqual(api.guest("ABCDE").absoluteString, "https://\(host)/play/ABCDE")
        for path in ["auth/logout", "auth/delete", "duels", "rooms", "friends"] {
            let request = api.makeRequest(path, body: nil)
            XCTAssertEqual(request.url?.absoluteString, "https://\(host)/api/\(path)")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer \(token)")
        }
        let room = try api.roomSocket("ABCDE")
        let friends = try api.friendsSocket()
        defer { room.cancel(); friends.cancel() }
        XCTAssertEqual(room.originalRequest?.url?.absoluteString, "wss://\(host)/api/rooms/ABCDE/ws")
        XCTAssertEqual(friends.originalRequest?.url?.absoluteString, "wss://\(host)/api/friends/ws")
    }

    func testFreshLoginAndLinkDoNotSaveASecondIdentity() {
        let fresh = LoginRequest(guestToken: nil, switching: false)
        XCTAssertEqual(fresh.intent, "signIn")
        XCTAssertNil(fresh.bearer)
        XCTAssertNil(fresh.savedGuest)
        let link = LoginRequest(guestToken: "guest", switching: false)
        XCTAssertEqual(link.intent, "link")
        XCTAssertEqual(link.bearer, "guest")
        XCTAssertNil(link.savedGuest)
        XCTAssertNil(SessionTokens(active: "linked", savedGuest: link.savedGuest).afterLogout)
    }

    func testSwitchSignsInWithoutGuestAuthorizationAndRestoresGuestOnce() throws {
        let guest = try XCTUnwrap(SessionTokens.read(Data("guest".utf8)))
        let login = LoginRequest(guestToken: guest.active, switching: true)
        XCTAssertEqual(login.intent, "signIn")
        XCTAssertNil(login.bearer)
        XCTAssertEqual(login.savedGuest, guest.active)
        let tokens = SessionTokens(active: "account", savedGuest: login.savedGuest)
        let restored = try XCTUnwrap(SessionTokens.read(JSONEncoder().encode(tokens)))
        XCTAssertEqual(restored.active, "account")
        XCTAssertEqual(restored.afterLogout, guest)
        XCTAssertNil(restored.afterLogout?.afterLogout)
        XCTAssertNil(SessionTokens.read(Data()))
        XCTAssertNil(SessionTokens.read(Data("{".utf8)))
    }

    func testFreshProofWithURLSafeChallenge() throws {
        let first = try OAuthProof()
        let second = try OAuthProof()
        XCTAssertNotEqual(first.verifier, second.verifier)
        XCTAssertNotEqual(first.challenge, second.challenge)
        for token in [first.verifier, first.challenge] {
            XCTAssertEqual(token.utf8.count, 43)
            XCTAssertNotNil(token.range(of: "^[A-Za-z0-9_-]+$", options: .regularExpression))
        }
    }

    func testOnlyOpensTrustedIssuerRoute() throws {
        XCTAssertEqual(try start.browserURL(origin: origin), start.url)
        for address in ["http://whoswiser.com/api/auth/start", "https://other.invalid/api/auth/start",
                        "https://whoswiser.com:8080/api/auth/start", "https://whoswiser.com/other",
                        "https://user@whoswiser.com/api/auth/start"] {
            let badStart = OAuthStart(url: try XCTUnwrap(URL(string: address)), state: state)
            XCTAssertThrowsError(try badStart.browserURL(origin: origin))
        }
    }

    func testVerifiedCallbackOrCancellation() throws {
        let base = "whoswiser://auth?state=\(state)"
        XCTAssertEqual(try start.handoff(URL(string: base + "&code=\(code)")!), code)
        XCTAssertThrowsError(try start.handoff(URL(string: base + "&error=cancelled")!)) {
            XCTAssertTrue($0 is CancellationError)
        }
        let query = "?state=\(state)&code=\(code)"
        for address in ["another://auth" + query, "whoswiser://join" + query,
                        "whoswiser://auth/extra" + query, "whoswiser://user@auth" + query,
                        "whoswiser://auth?state=\(code)&code=\(code)", base + "&code=x",
                        base + "&code=\(code)&code=\(code)", base + "&code=\(code)#fragment",
                        base + "&error=failed", base + "&code=\(code)&state=\(state)"] {
            let bad = try XCTUnwrap(URL(string: address))
            XCTAssertThrowsError(try start.handoff(bad)) { XCTAssertFalse($0 is CancellationError) }
        }
    }
}
