import AuthenticationServices
import CryptoKit
import Security
import UIKit

enum Provider: String, Codable {
    case apple, google, review

    var title: String {
        switch self {
        case .apple: "Apple"
        case .google: "Google"
        case .review: String(localized: "Demokonto")
        }
    }
}

struct Providers: Decodable {
    let apple, google: Bool
    var any: Bool { apple || google }
}

/// A successful link retires the guest on the server. An explicit switch
/// signs in independently and keeps the original guest on this device.
struct LoginRequest {
    let guestToken: String?
    let switching: Bool

    var bearer: String? { switching ? nil : guestToken }
    var intent: String { bearer == nil ? "signIn" : "link" }
    var savedGuest: String? { switching ? guestToken : nil }
}

/// Store both tokens in a single Keychain item so a failed update can never
/// leave a signed-in player without their previous guest.
struct SessionTokens: Codable, Equatable {
    let active: String
    let savedGuest: String?

    var afterLogout: Self? { savedGuest.map { Self(active: $0, savedGuest: nil) } }

    static func read(_ data: Data) -> Self? {
        // Earlier builds wrote the active token as plain UTF-8 in the Keychain.
        if data.first == UInt8(ascii: "{") { return try? JSONDecoder().decode(Self.self, from: data) }
        guard let token = String(data: data, encoding: .utf8), !token.isEmpty else { return nil }
        return Self(active: token, savedGuest: nil)
    }
}

/// The app keeps the verifier in memory. Only the challenge goes to the start endpoint.
struct OAuthProof {
    enum Invalid: Error { case random, origin, callback }
    let verifier: String
    var challenge: String { Self.base64URL(Data(SHA256.hash(data: Data(verifier.utf8)))) }

    init() throws {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else {
            throw Invalid.random
        }
        verifier = Self.base64URL(Data(bytes))
    }

    private static func base64URL(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

struct OAuthStart: Decodable {
    let url: URL
    let state: String

    private func validToken(_ token: String) -> Bool {
        token.utf8.count == 43 && token.range(of: "^[a-zA-Z0-9_-]{43}$", options: .regularExpression) != nil
    }

    func browserURL(origin: URL) throws -> URL {
        guard url.scheme == "https", url.scheme == origin.scheme, url.host == origin.host,
              url.port == origin.port, url.user == nil, url.password == nil, validToken(state),
              url.path.hasPrefix("/api/auth/"), url.fragment == nil else { throw OAuthProof.Invalid.origin }
        return url
    }

    /// Reject ambiguous callbacks, including duplicate parameters and links meant for a different login.
    func handoff(_ callback: URL) throws -> String {
        guard let parts = URLComponents(url: callback, resolvingAgainstBaseURL: false),
              parts.scheme == "whoswiser", parts.percentEncodedHost == "auth", parts.path.isEmpty,
              parts.port == nil, parts.user == nil, parts.password == nil, parts.fragment == nil,
              let items = parts.queryItems, items.count == 2, validToken(state),
              items.contains(URLQueryItem(name: "state", value: state)) else { throw OAuthProof.Invalid.callback }
        if items.contains(URLQueryItem(name: "error", value: "cancelled")) { throw CancellationError() }
        guard let code = items.first(where: { $0.name == "code" })?.value,
              validToken(code) else { throw OAuthProof.Invalid.callback }
        return code
    }
}

/// ASWebAuthenticationSession delivers the callback only to this browser session.
/// Normal invitation links keep using the app's separate onOpenURL handler.
@MainActor
final class SignInBrowser: NSObject, ASWebAuthenticationPresentationContextProviding {
    private let window: UIWindow
    private var browser: ASWebAuthenticationSession?

    init?(app: UIApplication) {
        let window = app.connectedScenes.compactMap { $0 as? UIWindowScene }
            .first(where: { $0.session.role == .windowApplication && $0.activationState == .foregroundActive })?.keyWindow
        guard let window else { return nil }
        self.window = window
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window }

    private var completion: CheckedContinuation<URL, Error>?

    private func complete(_ callback: URL?, error: Error?) {
        guard let continuation = completion else { return }
        completion = nil
        browser = nil
        if let callback, error == nil {
            continuation.resume(returning: callback)
        } else if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin {
            continuation.resume(throwing: CancellationError())
        } else {
            continuation.resume(throwing: OAuthProof.Invalid.callback)
        }
    }

    func open(_ url: URL) async throws -> URL {
        try await withCheckedThrowingContinuation { continuation in
            completion = continuation
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "whoswiser") { callback, error in
                Task { @MainActor in self.complete(callback, error: error) }
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = true
            browser = session
            if !session.start() { complete(nil, error: OAuthProof.Invalid.callback) }
        }
    }
}
