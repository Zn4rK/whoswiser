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
    func accept(_ session: Session, savingGuest guest: String? = nil) async throws {
        let next = SessionTokens(active: session.token, savedGuest: guest)
        try Credential.save(next)
        tokens = next
        player = session.user
        registration = nil
        existingAccount = nil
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
        let previousGuest = tokens?.afterLogout
        if let previousGuest {
            // If Keychain is temporarily unavailable the old item still contains
            // the guest. The expired account will fall back to it next launch.
            do { try Credential.save(previousGuest) }
            catch { self.error = Failure("keychain").errorDescription }
        } else {
            Credential.clear()
        }
        tokens = previousGuest
        player = nil
        registration = nil
        existingAccount = nil
        path = []
        failedRestore = false
        restoring = previousGuest != nil
        if restoring { Task { await restore() } }
    }

    func authenticate(_ provider: Provider, switching: Bool = false) {
        guard !signedIn, !switching || player != nil else { return }
        let guest = player?.id
        let request = LoginRequest(guestToken: api.token, switching: switching)
        let client = API(token: request.bearer)
        perform {
            do {
                let proof = try OAuthProof()
                let start: OAuthStart = try await client.post("auth/start", [
                    "provider": provider.rawValue,
                    "challenge": proof.challenge,
                    "intent": request.intent
                ])
                let url = try start.browserURL(origin: Settings.origin)
                guard let browser = SignInBrowser(app: .shared) else { throw Failure("auth_failed") }
                let callback = try await browser.open(url)
                let attempt = Registration(provider: provider, proof: proof, state: start.state,
                                           code: try start.handoff(callback))
                guard self.api.token == request.guestToken else { return }
                let session = try await attempt.finish(using: client)
                guard self.api.token == request.guestToken else { return }
                if let session {
                    // Linking must never replace a guest's history with another account.
                    if let guest, !switching, session.user.id != guest { throw Failure("auth_failed") }
                    try await self.accept(session, savingGuest: request.savedGuest)
                } else if guest == nil {
                    self.registration = attempt
                } else {
                    throw Failure("auth_failed")
                }
            } catch let failure as Failure where failure.code == "account_exists" && request.bearer != nil {
                guard self.api.token == request.guestToken else { return }
                self.existingAccount = provider
            } catch let failure as Failure where failure.code == "unauthorized" && switching && self.api.token == request.guestToken {
                // This request carried no guest credential, so a failed sign-in
                // must not send the active guest through the logout path.
                throw Failure("auth_failed")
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
            if delete { self.clearAppearance() }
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
                        .font(.gameCaption).foregroundStyle(Color.muted)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                }
            } else if failed {
                Button { revision += 1 } label: {
                    Label("Hämta inloggningsalternativ igen", systemImage: "arrow.clockwise")
                        .font(.gameLabel(15)).foregroundStyle(Color.accentPlum)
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

/// The same ticket carries a friend's invitation or a player's record.
struct PlayerTicket<Identity: View, Stub: View>: View {
    let label: String
    let art: GameIcon
    @ViewBuilder var identity: () -> Identity
    @ViewBuilder var stub: () -> Stub

    var body: some View {
        VStack(spacing: Space.item) {
            HStack(spacing: Space.item) {
                VStack(alignment: .leading, spacing: Space.detail) {
                    Text(label).font(.gameLabel(15))
                    identity()
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                art.art(84)
            }
            Canvas { context, size in
                var seam = Path()
                seam.move(to: CGPoint(x: 1, y: size.height / 2))
                seam.addLine(to: CGPoint(x: size.width - 1, y: size.height / 2))
                context.stroke(seam, with: .color(Color.ink.opacity(0.24)),
                               style: StrokeStyle(lineWidth: 1.5, lineCap: .round, dash: [4, 5]))
            }.frame(height: 2).accessibilityHidden(true)
            stub()
        }
        .padding(.horizontal, Space.row).padding(.vertical, Space.item)
        .feature(.lavender, source: UnitPoint(x: 0.83, y: 0.32))
    }
}

struct AccountPanel: View {
    @Environment(Game.self) private var game
    @State private var logout = false
    @State private var deleting = false
    @State private var expanded = false

    private var provider: Provider? { game.player?.provider }
    private var deleteLabel: String { provider == nil ? "Radera gästprofil" : "Radera konto" }
    private var guestNotice: String { game.tokens?.savedGuest == nil ? "" : " Du återgår till din tidigare gästprofil." }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.item) {
            Button { expanded.toggle() } label: {
                HStack(spacing: Space.item) {
                    Image(systemName: "person").foregroundStyle(Color.accentPlum)
                    Text(provider == nil ? "Konto och inloggning" : "Kontoinställningar")
                        .font(.questionText(17))
                    Spacer(minLength: 0)
                    Image(systemName: expanded ? "chevron.up" : "chevron.down")
                        .font(.system(size: 15, weight: .semibold))
                }
                .frame(maxWidth: .infinity, minHeight: Layout.target).contentShape(Rectangle())
            }
            .accessibilityValue(expanded ? "Öppen" : "Stängd")
            .accessibilityIdentifier("profile-account")
            if expanded {
                if let provider {
                    Text("Inloggad med \(provider.title)").font(.gameBody).foregroundStyle(Color.muted)
                } else {
                    Text("Logga in för att spela dueller, chatta med vänner och behålla dina poäng när du byter mobil.")
                        .font(.gameBody).lineSpacing(2).foregroundStyle(Color.muted)
                    ProviderChoices()
                }
                GameplayAudioToggle()
                Divider()
                if provider != nil {
                    Button { logout = true } label: {
                        Label("Logga ut", systemImage: "rectangle.portrait.and.arrow.right")
                            .font(.gameLabel(16)).foregroundStyle(Color.accentPlum)
                            .frame(maxWidth: .infinity, minHeight: Layout.target, alignment: .leading)
                    }
                    .accessibilityIdentifier("auth-logout")
                }
                Button(role: .destructive) { deleting = true } label: {
                    Label(deleteLabel, systemImage: "trash")
                        .font(.gameLabel(16)).foregroundStyle(Color(rgb: 0xA12243))
                        .frame(maxWidth: .infinity, minHeight: Layout.target, alignment: .leading)
                }
                .accessibilityIdentifier("auth-delete")
                if game.busy {
                    Text("Uppdaterar din profil …").font(.gameCaption).foregroundStyle(Color.accentPlum)
                }
            }
        }
        .padding(.horizontal, Space.row).padding(.vertical, Space.compact).panel(radius: Layout.buttonRadius)
        .alert("Logga ut?", isPresented: $logout) {
            Button("Avbryt", role: .cancel) {}
            Button("Logga ut", role: .destructive) { game.endSession(delete: false) }
        } message: {
            Text("Du kan logga in igen med samma konto." + guestNotice)
        }
        .alert(deleteLabel + "?", isPresented: $deleting) {
            Button("Avbryt", role: .cancel) {}
            Button("Radera", role: .destructive) { game.endSession(delete: true) }
        } message: {
            Text("Din profil och dina resultat i Who’s Wiser? tas bort permanent. Det går inte att ångra." + guestNotice)
        }
    }
}

struct HelpLinks: View {
    var body: some View {
        HStack(spacing: Space.row) {
            Link(destination: URL(string: "https://whoswiser.com/integritet")!) {
                Text("Integritetspolicy").frame(minHeight: Layout.target).contentShape(Rectangle())
            }.accessibilityIdentifier("privacy-policy")
            Link(destination: URL(string: "https://whoswiser.com/support")!) {
                Text("Hjälp och support").frame(minHeight: Layout.target).contentShape(Rectangle())
            }.accessibilityIdentifier("help-support")
        }
        .multilineTextAlignment(.center)
        .font(.gameLabel(15))
        .foregroundStyle(Color.accentPlum)
        .frame(maxWidth: .infinity)
    }
}

struct AccountGate: View {
    let intent: AccountIntent
    @Environment(Game.self) private var game

    private var illustration: GameIcon {
        switch intent {
        case .friends: .friends
        case .join: .code
        case .start, .existing: .duel
        }
    }

    var body: some View {
        Page(title: intent == .friends ? "Vänner" : "Duell", root: game.activeTab == .friends) {
            FeatureHeading(title: intent == .friends ? "Vänner kräver konto" : "Dueller kräver konto",
                           icon: illustration,
                           color: intent == .friends ? .lavender : .sea)
            VStack(alignment: .leading, spacing: Space.row) {
                Text(intent == .friends ? "Logga in för att lägga till vänner, chatta och utmana varandra." :
                        "Logga in för att utmana vänner och fortsätta spela på en annan enhet.")
                    .font(.gameBody).lineSpacing(2).foregroundStyle(Color.muted)
                if case .join(let code) = intent, !code.isEmpty {
                    Text("Din duellkod är \(code)").font(.gameLabel(17)).foregroundStyle(Color.accentPlum)
                }
                ProviderChoices()
            }
            .padding(Space.card).panel()
            Text("Du kan spela Mot alla och Soffquiz som gäst.")
                .font(.gameCaption).frame(maxWidth: .infinity)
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
