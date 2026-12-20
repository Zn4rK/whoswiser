import AuthenticationServices
import SwiftUI

/// A first-time sign-in pauses for a public nickname. No password, email or provider
/// tokens are collected, and the proof is discarded if the player backs out.
struct Registration {
    let provider: Provider
    let proof: OAuthProof
    let state, code: String

    func finish(using api: API, name: String? = nil) async throws -> Session? {
        var parameters = ["state": state, "code": code, "verifier": proof.verifier]
        if let name { parameters["name"] = name }
        let reply: FinishReply = try await api.post("auth/finish", parameters)
        guard let session = reply.session else { return nil }
        guard session.user.provider == provider, !session.token.isEmpty else { throw Failure("auth_failed") }
        return session
    }

    private struct FinishReply: Decodable {
        let session: Session?
        enum CodingKeys: CodingKey { case nameRequired }

        init(from decoder: Decoder) throws {
            let fields = try decoder.container(keyedBy: CodingKeys.self)
            if try fields.decodeIfPresent(Bool.self, forKey: .nameRequired) == true {
                session = nil
            } else {
                session = try Session(from: decoder)
            }
        }
    }
}

extension Game {
    func accept(_ session: Session) async throws {
        try Credential.save(session.token)
        api = API(token: session.token)
        player = session.user
        registration = nil
        failedRestore = false
        if signedIn, case .account(let intent) = path.last {
            // Replace the sign-in screen in one navigation update. An intermediate
            // pop to Home can swallow a fast response while UIKit is animating.
            switch intent {
            case .start:
                do { try await startDuel() }
                catch { path = []; throw error }
            case .join, .existing:
                openFeature(intent)
                pendingCode = ""
            case .friends:
                openFeature(intent)
            }
        } else {
            openInvite()
        }
    }

    func resetSession() {
        UserDefaults.standard.removeObject(forKey: roomKey)
        Credential.clear()
        api = API(token: nil)
        player = nil
        registration = nil
        path = []
        failedRestore = false
    }

    func authenticate(_ provider: Provider) {
        guard player?.provider == nil else { return }
        let guest = player?.id
        let client = api
        perform {
            do {
                let proof = try OAuthProof()
                let start: OAuthStart = try await client.post("auth/start", [
                    "provider": provider.rawValue,
                    "challenge": proof.challenge,
                    "intent": guest == nil ? "signIn" : "link"
                ])
                let url = try start.browserURL(origin: Settings.origin)
                guard let browser = SignInBrowser(app: .shared) else { throw Failure("auth_failed") }
                let callback = try await browser.open(url)
                let attempt = Registration(provider: provider, proof: proof, state: start.state,
                                           code: try start.handoff(callback))
                guard self.api.token == client.token else { return }
                let session = try await attempt.finish(using: client)
                guard self.api.token == client.token else { return }
                if let session {
                    // Linking must never replace a guest's history with another account.
                    if let guest, session.user.id != guest { throw Failure("account_exists") }
                    try await self.accept(session)
                } else if guest == nil {
                    self.registration = attempt
                } else {
                    throw Failure("auth_failed")
                }
            } catch is OAuthProof.Invalid {
                throw Failure("auth_failed")
            }
        }
    }

    func finishRegistration(_ name: String) {
        guard let attempt = registration, player == nil else { return }
        perform {
            do {
                guard let session = try await attempt.finish(using: self.api, name: name) else {
                    throw Failure("auth_failed")
                }
                try await self.accept(session)
            } catch let failure as Failure where failure.code == "auth_failed" {
                self.registration = nil
                throw failure
            }
        }
    }

    func endSession(delete: Bool) {
        struct Reply: Decodable { let ok: Bool }
        perform {
            let reply: Reply = try await self.api.post(delete ? "auth/delete" : "auth/logout")
            guard reply.ok else { throw Failure("network") }
            self.resetSession()
        }
    }
}

/// The system control owns the Apple artwork, language and touch states.
private struct AppleButton: UIViewRepresentable {
    let action: () -> Void

    func makeUIView(context: Context) -> ASAuthorizationAppleIDButton {
        let button = ASAuthorizationAppleIDButton(type: .continue, style: .black)
        button.cornerRadius = 26
        button.accessibilityIdentifier = "auth-apple"
        button.addAction(UIAction { _ in action() }, for: .touchUpInside)
        return button
    }

    func updateUIView(_ uiView: ASAuthorizationAppleIDButton, context: Context) {}
}

private struct GoogleButton: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: Space.item) {
                if let image = Artwork.google {
                    Image(uiImage: image).resizable().frame(width: 20, height: 20).accessibilityHidden(true)
                }
                Text("Fortsätt med Google").font(.custom("GoogleSans-Regular", size: 16).weight(.medium))
                    .foregroundStyle(Color(rgb: 0x1F1F1F))
            }
            .padding(.horizontal, Space.row)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(.white, in: Capsule())
            .overlay(Capsule().strokeBorder(Color(rgb: 0x747775)))
            .contentShape(Capsule())
        }
        .accessibilityIdentifier("auth-google")
    }
}

struct ProviderChoices: View {
    @Environment(Game.self) private var game
    @State private var providers: Providers?
    @State private var failed = false
    @State private var revision = 0

    var body: some View {
        VStack(spacing: Space.item) {
            if let providers {
                if providers.apple {
                    AppleButton { game.authenticate(.apple) }
                        .frame(maxWidth: .infinity).frame(height: 52)
                }
                if providers.google {
                    GoogleButton { game.authenticate(.google) }
                }
                if !providers.any {
                    Text("Inloggning är inte tillgänglig just nu.")
                        .font(.rounded(15, .medium)).foregroundStyle(Color.muted)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                }
            } else if failed {
                Button { revision += 1 } label: {
                    Label("Hämta inloggningsalternativ igen", systemImage: "arrow.clockwise")
                        .font(.rounded(15, .bold)).foregroundStyle(Color.violet)
                        .frame(minHeight: Layout.target)
                }
            } else {
                Text("Hämtar inloggningsalternativ …").font(.gameCaption)
                    .foregroundStyle(Color.muted).frame(minHeight: Layout.target)
            }
        }
        .frame(maxWidth: .infinity)
        .task(id: revision) {
            failed = false
            do { providers = try await API(token: nil).get("auth/providers") }
            catch { failed = true }
        }
    }
}

struct AccountPanel: View {
    @Environment(Game.self) private var game
    @State private var logout = false
    @State private var deleting = false

    private var provider: Provider? { game.player?.provider }
    private var deleteLabel: String { provider == nil ? "Radera gästprofil" : "Radera konto" }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.row) {
            if let provider {
                Label("Ditt konto", systemImage: "checkmark.seal").font(.sectionHeading)
                Text("Inloggad med \(provider.title)").font(.gameBody).foregroundStyle(Color.muted)
            } else {
                Label("Spara din profil", systemImage: "person.crop.circle.badge.plus")
                    .font(.sectionHeading)
                Text("Logga in för att spela dueller, chatta med vänner och behålla dina poäng när du byter mobil.")
                    .font(.gameBody).foregroundStyle(Color.muted)
                ProviderChoices()
            }
            Divider()
            if provider != nil {
                Button { logout = true } label: {
                    Label("Logga ut", systemImage: "rectangle.portrait.and.arrow.right")
                        .font(.rounded(16)).foregroundStyle(Color.violet)
                        .frame(maxWidth: .infinity, minHeight: Layout.target, alignment: .leading)
                }
                .accessibilityIdentifier("auth-logout")
            }
            Button(role: .destructive) { deleting = true } label: {
                Label(deleteLabel, systemImage: "trash")
                    .font(.rounded(16)).foregroundStyle(Color(rgb: 0xA12243))
                    .frame(maxWidth: .infinity, minHeight: Layout.target, alignment: .leading)
            }
            .accessibilityIdentifier("auth-delete")
            if game.busy {
                Text("Uppdaterar din profil …").font(.gameCaption).foregroundStyle(Color.violet)
            }
        }
        .padding(Space.card).panel()
        .alert("Logga ut?", isPresented: $logout) {
            Button("Avbryt", role: .cancel) {}
            Button("Logga ut", role: .destructive) { game.endSession(delete: false) }
        } message: {
            Text("Du kan logga in igen med samma konto.")
        }
        .alert(deleteLabel + "?", isPresented: $deleting) {
            Button("Avbryt", role: .cancel) {}
            Button("Radera", role: .destructive) { game.endSession(delete: true) }
        } message: {
            Text("Din profil och dina resultat i Who’s Wiser? tas bort permanent. Det går inte att ångra.")
        }
    }
}

struct AccountGate: View {
    let intent: AccountIntent
    @Environment(Game.self) private var game

    var body: some View {
        Page(title: intent == .friends ? "Vänner" : "Duell", icon: intent == .friends ? nil : .duel) {
            VStack(spacing: Space.row) {
                if intent == .friends {
                    Image(systemName: "person.2.fill").font(.system(size: 36, weight: .semibold))
                        .foregroundStyle(Color.violet).frame(width: 88, height: 88)
                        .background(Color.mist, in: Circle()).accessibilityHidden(true).arrive()
                } else { GameIcon.duel.art(88).arrive() }
                Text(intent == .friends ? "Vänner kräver konto" : "Dueller kräver konto").font(.rounded(25, .heavy))
                Text(intent == .friends ? "Logga in för att lägga till vänner, chatta och utmana varandra." :
                        "Logga in för att utmana vänner och fortsätta spela på en annan enhet.")
                    .font(.gameBody).foregroundStyle(Color.muted)
                if case .join(let code) = intent, !code.isEmpty {
                    Text("Din duellkod är \(code)").font(.rounded(17)).foregroundStyle(Color.violet)
                }
                ProviderChoices()
            }
            .multilineTextAlignment(.center)
            .padding(Space.card).panel()
            Text("Du kan spela Mot alla och Soffquiz som gäst.")
                .font(.rounded(15, .semibold)).frame(maxWidth: .infinity)
                .foregroundStyle(Color.muted).multilineTextAlignment(.center)
            #if DEBUG && targetEnvironment(simulator)
            if Settings.testing && Settings.isLoopback {
                Button("Använd lokalt testkonto") {
                    game.perform {
                        let account: Session = try await game.api.post("auth/test-account")
                        try await game.accept(account)
                    }
                }.accessibilityIdentifier("test-account")
            }
            #endif
        }
    }
}
