import XCTest

final class OAuthTests: XCTestCase {
    let origin = URL(string: "https://whoswiser.com")!
    let state = String(repeating: "q", count: 43)
    let code = String(repeating: "_", count: 43)
    var start: OAuthStart {
        OAuthStart(url: origin.appending(path: "api/auth/authorize"), state: state)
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
