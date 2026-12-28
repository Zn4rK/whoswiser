import SwiftUI

/// The host and guest paths share an entry point, but only an explicit host
/// choice may create a room. A link prefills the guest form without joining.
struct RoomMenu: View {
    private enum Field { case code, name }
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss
    @FocusState private var focus: Field?
    @State private var joining: Bool
    @State private var input: String
    @State private var name: String
    @State private var busy = false
    @State private var issue: String?
    @State private var saved: String?
    let open: (Screen) -> Void

    init(code: String, name: String, open: @escaping (Screen) -> Void) {
        self.open = open
        _joining = State(initialValue: !code.isEmpty)
        _input = State(initialValue: code)
        _name = State(initialValue: name)
    }

    private var code: String? { RoomLink.parse(input, origin: game.api.origin) }
    private var trimmed: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var canResume: Bool { code.map { game.roomSeats?.canResume($0) == true } ?? false }
    private var host: String? { UserDefaults.standard.string(forKey: game.roomKey) }
    private var invalid: String? {
        if let code, code == host { return String(localized: "Du är värd för det här rummet. Välj Fortsätt som värd.") }
        if !input.isEmpty && code == nil && (focus != .code || input.count >= 6) {
            return String(localized: "Kontrollera rumskodens sex tecken.")
        }
        if !canResume && !(1...16).contains(trimmed.utf16.count) {
            return String(localized: "Skriv ett namn med 1–16 tecken.")
        }
        return nil
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.row) {
                HStack(spacing: Space.item) {
                    if joining {
                        Button {
                            focus = nil
                            joining = false
                            issue = nil
                        } label: { navigationIcon("chevron.left") }
                            .accessibilityLabel("Tillbaka")
                    }
                    Text(joining ? String(localized: "Gå med i rum") : String(localized: "Soffquiz"))
                        .font(.pageHeading).accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    Button { dismiss() } label: { navigationIcon("xmark") }
                        .accessibilityLabel("Stäng")
                }
                if joining { form }
                else { options }
            }
            .padding(Space.page).foregroundStyle(Color.ink).buttonStyle(Press())
        }
        .scrollDismissesKeyboard(.interactively).scrollBounceBehavior(.basedOnSize)
        .presentationBackground(Color.paper).presentationDragIndicator(.visible)
        .presentationDetents([.height(joining ? 442 : saved == nil ? 412 : 502), .large])
        .onAppear { saved = game.roomSeats?.recent }
        .disabled(busy).interactiveDismissDisabled(busy)
    }

    private func navigationIcon(_ icon: String) -> some View {
        Image(systemName: icon).font(.system(size: 17, weight: .semibold))
            .frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22)
    }

    @ViewBuilder private var options: some View {
        if let issue { warning(issue) }
        if let saved {
            Button { connect(saved, resume: true) } label: {
                row(String(localized: "Tillbaka till \(saved)"), String(localized: "Fortsätt som spelare"),
                    .friends, .lavender)
            }.accessibilityIdentifier("room-resume")
        }
        Button { open(.host) } label: {
            row(host == nil ? String(localized: "Skapa rum") : String(localized: "Fortsätt som värd"),
                host.map { String(localized: "Rum \($0)") } ?? String(localized: "Bjud in vänner och led quizet."),
                .sofa, .rose)
        }.accessibilityIdentifier("room-host")
        Button {
            issue = nil
            joining = true
            focus = .code
        } label: {
            row(String(localized: "Gå med i rum"), String(localized: "Ange värdens kod och spela på mobilen."),
                .code, .sea)
        }.accessibilityIdentifier("room-join")
        Button { open(game.signedIn ? .quizzes : .account(.quizzes)) } label: {
            HStack(spacing: Space.item) {
                QuizSymbol(kind: "custom")
                VStack(alignment: .leading, spacing: Space.detail) {
                    Text("Mina quiz").font(.heading(20))
                    Text(game.signedIn ? String(localized: "Skapa och redigera egna frågor.")
                         : String(localized: "Logga in och skriv egna frågor.")).font(.gameCaption)
                }.multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                RowIndicator(locked: !game.signedIn)
            }
            .padding(Space.row).panel()
        }.accessibilityIdentifier("room-quizzes")
    }

    private func row(_ title: String, _ detail: String, _ icon: GameIcon, _ tint: Color) -> some View {
        HStack(spacing: Space.item) {
            icon.art(44)
            VStack(alignment: .leading, spacing: Space.detail) {
                Text(title).font(.heading(20))
                Text(detail).font(.gameCaption)
            }.multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            Image(systemName: "chevron.right").font(.system(size: 15, weight: .semibold)).accessibilityHidden(true)
        }
        .padding(Space.row).feature(tint, source: UnitPoint(x: 0.12, y: 0.5))
    }

    @ViewBuilder private var form: some View {
        VStack(alignment: .leading, spacing: Space.compact) {
            Text("Rumskod").font(.gameLabel(16))
            TextField("Kod eller länk", text: $input)
                .textInputAutocapitalization(.characters).autocorrectionDisabled().focused($focus, equals: .code)
                .submitLabel(.next).onSubmit { if canResume { submit() } else { focus = .name } }
                .accessibilityLabel("Rumskod").accessibilityIdentifier("guest-code")
                .font(.heading(22)).padding(Space.row).panel(.white, radius: Layout.fieldRadius, edge: focus == .code ? .accentPlum : nil)
                .onChange(of: input) {
                    issue = nil
                    if let code, code != input { input = code }
                }
            Text("Skriv de sex tecknen eller klistra in länken från värden.")
                .font(.gameCaption).foregroundStyle(Color.muted)
        }
        if canResume {
            Text("Du behåller ditt namn och dina poäng i rummet.").font(.gameBody)
        } else {
            VStack(alignment: .leading, spacing: Space.compact) {
                Text("Namn i rummet").font(.gameLabel(16))
                HStack(spacing: Space.detail) {
                    TextField("Ditt namn", text: $name)
                        .textContentType(.nickname).autocorrectionDisabled().focused($focus, equals: .name)
                        .submitLabel(.go).onSubmit(submit).accessibilityIdentifier("guest-name")
                        .onChange(of: name) { issue = nil }
                    if !name.isEmpty {
                        Button { name = ""; focus = .name } label: {
                            Image(systemName: "xmark.circle.fill").foregroundStyle(Color.muted)
                                .frame(width: Layout.target, height: Layout.target).contentShape(Rectangle())
                        }.accessibilityLabel("Rensa namn").accessibilityIdentifier("guest-clear")
                    }
                }
                .font(.gameText(18)).padding(.leading, Space.row).padding(.trailing, Space.compact)
                .frame(minHeight: 56).panel(.white, radius: Layout.fieldRadius, edge: focus == .name ? .accentPlum : nil)
                Text("Ditt profilnamn ändras inte.").font(.gameCaption).foregroundStyle(Color.muted)
            }
        }
        if let message = invalid ?? issue { warning(message) }
        Button(action: submit) {
            ActionLabel(busy ? String(localized: "Ansluter …") : canResume ? String(localized: "Fortsätt spela") :
                            String(localized: "Gå med"), "arrow.right")
        }
        .disabled(code == nil || invalid != nil).accessibilityIdentifier("guest-submit")
    }

    private func warning(_ text: String) -> some View {
        Text(text).font(.gameCaption).foregroundStyle(Color(rgb: 0xA12243))
            .accessibilityIdentifier("guest-issue")
    }

    private func submit() {
        guard let code, invalid == nil else { return }
        connect(code, resume: canResume)
    }

    private func connect(_ code: String, resume: Bool) {
        guard !busy, let seats = game.roomSeats, code != host else { return }
        busy = true
        issue = nil
        focus = nil
        Task {
            defer { busy = false }
            do {
                let seat = try seats.seat(for: code)
                do {
                    let room = try await seat.send(resume ? .snapshot : .join(trimmed))
                    guard game.roomSeats === seats, game.showRoomMenu, game.path.isEmpty else { return }
                    seats.update(seat, .joined)
                    game.guestRoom = (seat, room)
                    open(.guest(code))
                } catch {
                    guard game.roomSeats === seats else { return }
                    switch (error as? Failure)?.code {
                    case "guest_removed": seats.update(seat, .removed)
                    case "not_found", "bad_request", "duel_full", "not_your_turn": seats.update(seat, .left)
                    default: break // Keep the seat if a successful join may have lost its reply.
                    }
                    saved = seats.recent
                    throw error
                }
            } catch {
                switch (error as? Failure)?.code {
                case "bad_request": issue = String(localized: "Namnet är upptaget. Välj ett annat.")
                case "not_found": issue = String(localized: "Rummet hittades inte. Kontrollera koden.")
                case "not_your_turn": issue = String(localized: "Quizet har redan börjat. Vänta tills värden startar en ny omgång.")
                case "duel_full": issue = String(localized: "Rummet är fullt.")
                case "guest_removed": issue = String(localized: "Du är inte längre med i rummet.")
                default: issue = (error as? Failure)?.errorDescription ?? Failure("network").errorDescription
                }
            }
        }
    }
}
