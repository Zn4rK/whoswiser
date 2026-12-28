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
    var canUseDemo: Bool {
        !restoring && !failedRestore && tokens == nil && player == nil && registration == nil
    }

    func signInToDemo(username: String, password: String) async throws {
        guard canUseDemo, !busy else { throw Failure("auth_failed") }
        busy = true
        defer { busy = false }
        let session = try await ReviewAccount.login(username: username, password: password)
        try Task.checkCancellation()
        guard canUseDemo else { throw Failure("auth_failed") }
        // A demo lives only in this process and never replaces a Keychain entry.
        pendingCode = ""
        pendingRoomCode = ""
        tokens = SessionTokens(active: session.token, savedGuest: nil)
        player = session.user
    }

    func accept(_ session: Session, savingGuest guest: String? = nil) async throws {
        guard session.user.provider != .review, !session.token.hasPrefix(ReviewAccount.prefix),
              !api.isReview else { throw Failure("auth_failed") }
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
            case .friends, .quizzes:
                openFeature(intent)
            }
        } else {
            openInvite()
        }
    }

    func resetSession() {
        showRoomMenu = false
        UserDefaults.standard.removeObject(forKey: roomKey)
        let previousGuest = tokens?.afterLogout
        if let previousGuest {
            // If Keychain is temporarily unavailable the old item still contains
            // the guest. The expired account will fall back to it next launch.
            do { try Credential.save(previousGuest) }
            catch { self.error = Failure("keychain").errorDescription }
        } else if !api.isReview {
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
        guard provider != .review, !signedIn, !switching || player != nil else { return }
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
            if delete {
                self.clearAppearance()
                self.roomSeats?.clear()
            }
            self.resetSession()
        }
    }
}

struct DemoSignIn: View {
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss
    @State private var username = ""
    @State private var password = ""
    @State private var issue: String?
    @FocusState private var typingPassword: Bool

    private var name: String { username.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var ready: Bool { !name.isEmpty && !password.isEmpty && !game.busy && game.canUseDemo }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.row) {
                HStack {
                    Text("Demokonto").font(.sectionHeading)
                    Spacer()
                    Button("Avbryt") { dismiss() }
                        .font(.gameLabel(16)).foregroundStyle(Color.accentPlum).frame(minHeight: Layout.target)
                }
                Text("För dig som har fått ett demokonto. Du spelar i en separat miljö med andra demospelare. Du loggas ut när appen stängs.")
                    .font(.gameBody).foregroundStyle(Color.muted).fixedSize(horizontal: false, vertical: true)
                VStack(spacing: Space.item) {
                    TextField("Användarnamn", text: $username)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                        .submitLabel(.next).onSubmit { typingPassword = true }
                        .accessibilityIdentifier("demo-username").field()
                    SecureField("Lösenord", text: $password)
                        .focused($typingPassword).submitLabel(.go).onSubmit(submit)
                        .accessibilityIdentifier("demo-password").field()
                }
                if let issue {
                    Text(issue).font(.gameCaption).foregroundStyle(Color(rgb: 0xA12243))
                }
                Button(action: submit) {
                    ActionLabel(game.busy ? String(localized: "Loggar in …") : String(localized: "Logga in på demokontot"), "arrow.right")
                }.disabled(!ready).accessibilityIdentifier("demo-submit")
            }
            .padding(Space.page).foregroundStyle(Color.ink).buttonStyle(Press())
        }
        .scrollDismissesKeyboard(.interactively)
        .presentationBackground(Color.paper).presentationDetents([.height(460), .large])
        .presentationDragIndicator(.visible).interactiveDismissDisabled(game.busy)
        .disabled(game.busy)
    }

    private func submit() {
        guard ready else { return }
        typingPassword = false
        issue = nil
        Task {
            do {
                try await game.signInToDemo(username: name, password: password)
                dismiss()
            } catch {
                issue = (error as? Failure)?.code == "auth_failed"
                    ? String(localized: "Kontrollera användarnamnet och lösenordet för demokontot.")
                    : String(localized: "Kunde inte nå demomiljön. Försök igen.")
            }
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
    private var deleteLabel: String { provider == nil ? String(localized: "Radera gästprofil") : String(localized: "Radera konto") }
    private var guestNotice: String { game.tokens?.savedGuest == nil ? "" : String(localized: " Du återgår till din tidigare gästprofil.") }

    var body: some View {
        VStack(alignment: .leading, spacing: Space.item) {
            Button { expanded.toggle() } label: {
                HStack(spacing: Space.item) {
                    Image(systemName: "person").foregroundStyle(Color.accentPlum)
                    Text(provider == nil ? String(localized: "Konto och inloggning") : String(localized: "Kontoinställningar"))
                        .font(.questionText(17))
                    Spacer(minLength: 0)
                    Image(systemName: expanded ? "chevron.up" : "chevron.down")
                        .font(.system(size: 15, weight: .semibold))
                }
                .frame(maxWidth: .infinity, minHeight: Layout.target).contentShape(Rectangle())
            }
            .accessibilityValue(expanded ? String(localized: "Öppen") : String(localized: "Stängd"))
            .accessibilityIdentifier("profile-account")
            if expanded {
                if provider == .review {
                    Text("Demokonto · Separat spelmiljö").font(.gameBody).foregroundStyle(Color.muted)
                } else if let provider {
                    Text(String(localized: "Inloggad med \(provider.title)")).font(.gameBody).foregroundStyle(Color.muted)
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
            Text(String(localized: "Du kan logga in igen med samma konto.") + guestNotice)
        }
        .alert(deleteLabel + "?", isPresented: $deleting) {
            Button("Avbryt", role: .cancel) {}
            Button("Radera", role: .destructive) { game.endSession(delete: true) }
        } message: {
            Text(String(localized: "Din profil och dina resultat i Who’s Wiser? tas bort permanent. Det går inte att ångra.") + guestNotice)
        }
    }
}

struct HelpLinks: View {
    var body: some View {
        HStack(spacing: Space.row) {
            Link(destination: AppLanguage.webPage("integritet")) {
                Text("Integritetspolicy").frame(minHeight: Layout.target).contentShape(Rectangle())
            }.accessibilityIdentifier("privacy-policy")
            Link(destination: AppLanguage.webPage("support")) {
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
        case .quizzes: .sofa
        }
    }

    private var title: String {
        switch intent {
        case .friends: String(localized: "Vänner")
        case .quizzes: String(localized: "Mina quiz")
        default: String(localized: "Duell")
        }
    }

    private var heading: String {
        switch intent {
        case .friends: String(localized: "Vänner kräver konto")
        case .quizzes: String(localized: "Egna frågor i Soffquiz")
        default: String(localized: "Dueller kräver konto")
        }
    }

    private var detail: String {
        switch intent {
        case .friends: String(localized: "Logga in för att lägga till vänner, chatta och utmana varandra.")
        case .quizzes: String(localized: "Logga in för att skapa och spara egna quiz. Vännerna kan spela som gäster.")
        default: String(localized: "Båda spelarna behöver ett konto. Logga in med Apple eller Google för att fortsätta.")
        }
    }

    var body: some View {
        Page(title: title, root: game.activeTab == .friends) {
            FeatureHeading(title: heading, icon: illustration,
                           color: intent == .friends ? .lavender : .sea)
            VStack(alignment: .leading, spacing: Space.row) {
                Text(detail)
                    .font(.gameBody).lineSpacing(2).foregroundStyle(Color.muted)
                if case .join(let code) = intent, !code.isEmpty {
                    Text(String(localized: "Din duellkod är \(code)")).font(.gameLabel(17)).foregroundStyle(Color.accentPlum)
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

struct QuestionLanguagePicker: View {
    @Environment(Game.self) private var game
    @AppStorage(QuestionLanguage.key) private var language = QuestionLanguage.automatic
    @State private var languages = QuestionLanguage.builtIn

    var body: some View {
        VStack(alignment: .leading, spacing: Space.item) {
            Link(destination: URL(string: UIApplication.openSettingsURLString)!) {
                HStack {
                    Label("Appens språk", systemImage: "globe").font(.gameLabel(17))
                    Spacer()
                    Text(AppLanguage.current == .sv ? "Svenska" : "English").font(.gameText(16))
                    Image(systemName: "arrow.up.right").font(.system(size: 16, weight: .semibold))
                }
                .frame(minHeight: Layout.target).contentShape(Rectangle())
            }
            .accessibilityIdentifier("app-language")
            Divider()
            Text("Frågornas språk").font(.gameLabel(16))
            Picker("Frågornas språk", selection: $language) {
                Text("Som appen").tag(QuestionLanguage.automatic)
                ForEach(languages) { Text($0.name).tag($0.id) }
            }
            .pickerStyle(.segmented).labelsHidden()
            .accessibilityIdentifier("question-language")
            Text("Du och din motståndare kan läsa samma fråga på olika språk. I Soffquiz väljer värden språket på tv:n.")
                .font(.gameCaption).foregroundStyle(Color.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, Space.row).padding(.vertical, Space.item).panel(radius: Layout.buttonRadius)
        .onChange(of: language) { game.changeQuestionLanguage() }
        .task {
            if let list: [QuestionLanguage] = try? await API(token: nil).get("languages"), !list.isEmpty { languages = list }
        }
    }
}
