import SwiftUI

struct WelcomeView: View {
    @Environment(Game.self) private var game
    @State private var name = ""
    @State private var guest = false
    private var trimmed: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var valid: Bool { (1...16).contains(trimmed.utf16.count) }
    private var naming: Bool { guest || game.registration != nil }

    var body: some View {
        GeometryReader { geo in
            ScrollView {
                VStack(spacing: Space.section) {
                    Spacer(minLength: 0)
                    BrandTitle(size: 46).padding(.top, Space.page)
                    let side = min(226, max(140, geo.size.height * 0.27))
                    Owl(interactive: true).frame(width: side, height: side)
                        .background {
                            RadialGradient(colors: [Color(rgb: 0xFFD19D).opacity(0.65),
                                                    Color(rgb: 0xFFD19D).opacity(0)],
                                           center: .center, startRadius: 0, endRadius: side)
                                .frame(width: side * 2, height: side * 2)
                                .allowsHitTesting(false)
                        }
                    VStack(spacing: Space.row) {
                        if !game.pendingCode.isEmpty {
                            Text("Du är inbjuden till en duell!").font(.gameLabel(17)).foregroundStyle(Color.accentPlum)
                        }
                        if naming {
                            nickname
                        } else {
                            Text("Spela tillsammans").font(.pageHeading).tracking(-0.4)
                            ProviderChoices()
                            Button { guest = true } label: {
                                ActionLabel("Spela som gäst", "arrow.right")
                            }.accessibilityIdentifier("play-guest")
                            Text("Som gäst kan du spela Mot alla och Soffquiz.")
                                .font(.gameCaption).foregroundStyle(Color.muted)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .multilineTextAlignment(.center)
                    .padding(Space.card).padding(.vertical, Space.compact)
                    .panel().arrive(delay: 0.06)
                    Spacer(minLength: 0)
                }
                .buttonStyle(Press())
                .frame(maxWidth: 450, minHeight: geo.size.height)
                .padding(.horizontal, Space.page).frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.immediately)
            .background(LinearGradient.gameBackground.ignoresSafeArea())
        }
    }

    private var nickname: some View {
        VStack(spacing: Space.row) {
            HStack(spacing: Space.compact) {
                Text("Vad vill du kallas?").font(.sectionHeading)
                Spacer()
                Text("\(trimmed.utf16.count)/16").font(.gameLabel(14))
                    .foregroundStyle(trimmed.utf16.count > 16 ? Color.red : Color.muted)
            }
            TextField("Ditt namn", text: $name)
                .textContentType(.nickname).autocorrectionDisabled().field()
                .multilineTextAlignment(.leading)
                .submitLabel(.go).onSubmit { submitName() }
                .accessibilityLabel("Ditt namn")
                .accessibilityIdentifier("nickname")
            Button { submitName() } label: {
                ActionLabel(game.busy ? "Skapar profil …" : guest ? "Nu kör vi!" : "Skapa konto", "arrow.right")
            }.accessibilityIdentifier("signup").disabled(!valid)
            Button {
                game.registration = nil
                name = ""
                guest = false
            } label: {
                Text("Tillbaka").font(.gameLabel(16)).foregroundStyle(Color.accentPlum)
                    .frame(minHeight: Layout.target)
            }
        }
    }

    private func submitName() {
        guard valid else { return }
        if guest { game.createGuest(trimmed) }
        else { game.finishRegistration(trimmed) }
    }
}

struct HomeView: View {
    let player: Player
    @State private var duels: [Duel]?
    @State private var unavailable = false
    @Environment(Game.self) private var game
    @Environment(\.scenePhase) private var phase

    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: Space.section) {
                    BrandTitle(size: 31).frame(maxWidth: .infinity).id("home-header")
                    playerHeader
                    invitation
                    HStack(spacing: Space.item) {
                        mode("Soffquiz", "Spela på tv", .sofa, .rose) {
                            game.path.append(.host)
                        }.accessibilityIdentifier("host")
                        mode("Ny duell", game.busy && game.signedIn ? "Skapar duell …" :
                             game.signedIn ? "Utmana en vän" : "Kräver konto",
                             .duel, .sea, locked: !game.signedIn) {
                            game.openFeature(.start)
                        }.accessibilityIdentifier("challenge")
                    }.padding(.top, Space.detail).arrive(delay: 0.04)
                    if game.signedIn { duelList }
                }
                .frame(maxWidth: Layout.pageLimit)
                .padding(.horizontal, Space.page).padding(.vertical, Space.row)
                .padding(.bottom, Space.section).frame(maxWidth: .infinity)
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                dock {
                    withAnimation(reduced ? nil : .easeOut(duration: 0.22)) {
                        proxy.scrollTo("home-header", anchor: .top)
                    }
                }
            }
        }
        .background(LinearGradient.gameBackground.ignoresSafeArea())
        .buttonStyle(Press())
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { if game.signedIn { await load() } }
        .task(id: phase == .active && game.signedIn) {
            guard phase == .active, game.signedIn else { return }
            while !Task.isCancelled {
                await load()
                try? await Task.sleep(for: .seconds(6))
            }
        }
    }

    private var playerHeader: some View {
        HStack(spacing: Space.item) {
            Button { game.path.append(.profile) } label: {
                HStack(spacing: Space.item) {
                    Avatar(name: player.name, color: .lavender, size: 50)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(player.name).font(.heading(22)).tracking(-0.4)
                            .lineLimit(1).minimumScaleFactor(0.75)
                        Text(game.signedIn ? "Profil" : "Gäst").font(.gameLabel(15))
                            .foregroundStyle(Color.muted)
                    }
                }
                .contentShape(Rectangle())
            }
            .accessibilityLabel("Din profil, \(player.name)").accessibilityIdentifier("profile")
            Spacer(minLength: 0)
            Button { game.openFeature(.join(game.pendingCode)) } label: {
                Label("Duellkod", systemImage: "number").font(.gameLabel(16))
                    .padding(.horizontal, Space.row).frame(height: Layout.target)
                    .panel(.white, radius: Layout.target / 2)
            }
            .fixedSize()
            .accessibilityLabel("Ange duellkod")
            .accessibilityHint(game.signedIn ? "" : "Kräver konto")
            .accessibilityIdentifier("enter-duel-code")
        }
        .padding(.bottom, Space.compact)
    }

    private func dock(scrollToTop: @escaping () -> Void) -> some View {
        let count = game.social?.snapshot?.badge ?? 0
        let box = UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28)
        return HStack(spacing: Space.item) {
            Button(action: scrollToTop) {
                dockLabel("Spela", "house.fill", active: true)
            }
            .accessibilityHint("Gå till toppen av startsidan")
            .accessibilityAddTraits(.isSelected)
            .accessibilityIdentifier("home-play")
            Button { game.openFeature(.friends) } label: {
                dockLabel("Vänner", "person.2", count: count)
            }
            .accessibilityIdentifier("friends")
            .accessibilityHint(game.signedIn ? "" : "Kräver konto")
            .accessibilityValue(count == 0 ? "" : "\(count) nya")
            Button { game.path.append(.profile) } label: {
                dockLabel("Profil", "person")
            }.accessibilityIdentifier("home-profile")
        }
        .padding(.horizontal, Space.page).padding(.vertical, Space.item)
        .frame(maxWidth: Layout.pageLimit)
        .background(box.fill(.white).ignoresSafeArea(edges: .bottom))
        .background(box.fill(Color.outline).offset(y: -1))
    }

    private func dockLabel(_ title: String, _ symbol: String, active: Bool = false, count: Int = 0) -> some View {
        let chip = RoundedRectangle(cornerRadius: Layout.buttonRadius, style: .continuous)
        return VStack(spacing: Space.detail) {
            Image(systemName: symbol).font(.system(size: 20, weight: .medium))
                .frame(width: 26, height: 22)
                .overlay(alignment: .topTrailing) {
                    if count > 0 { UnreadBadge(count: count).offset(x: 18, y: -4) }
                }
            Text(title).font(.gameLabel(14))
        }
        .frame(maxWidth: .infinity, minHeight: 58)
        .foregroundStyle(active ? Color.accentPlum : .muted)
        .background(active ? Color.selectedTab : .clear, in: chip)
        .contentShape(chip)
    }

    @ViewBuilder private var duelList: some View {
        HStack {
            Text("Mina dueller").font(.sectionHeading)
            if let duels, !duels.isEmpty {
                Text(String(duels.count)).font(.gameLabel(14)).foregroundStyle(Color.accentPlum)
                    .padding(.horizontal, 10).padding(.vertical, 4)
                    .background(Color.mist, in: Capsule()).pop(on: duels.count)
            }
        }.padding(.top, Space.compact)
        if let duels {
            if duels.isEmpty {
                HStack(spacing: Space.item) {
                    Image(systemName: "bubble.left.and.bubble.right.fill").font(.title2).foregroundStyle(Color.accentPlum)
                    Text("Dina dueller dyker upp här när du utmanar en vän.").font(.gameCaption)
                }.foregroundStyle(Color.muted).padding(.horizontal, 4)
            }
            ForEach(duels.filter(\.mine) + duels.filter { $0.action == .wait } + duels.filter { $0.action == .done }) { duel in
                Button { game.showDuel(duel) } label: { duelRow(duel) }
            }
        } else if unavailable {
            RetryView { await load() }
        } else {
            Text("Hämtar dina dueller …").font(.gameCaption).foregroundStyle(Color.muted)
        }
    }

    private func load() async {
        guard game.signedIn else { return }
        do { duels = try await game.api.get("duels"); unavailable = false }
        catch {
            if (error as? Failure)?.code == "unauthorized" { game.handle(error) }
            unavailable = true
        }
    }

    private var invitation: some View {
        let owlCenter = UnitPoint(x: 0.75, y: 0.5)
        return Button { game.path.append(.pool) } label: {
            VStack(alignment: .leading, spacing: Space.compact) {
                Text("Mot alla").font(.heading(36)).tracking(-1)
                Text("10 frågor").font(.gameLabel(17))
                HStack(spacing: Space.item) {
                    Text("Spela").font(.primaryAction)
                    Image(systemName: "arrow.up.right").font(.system(size: 16, weight: .medium))
                }
                .foregroundStyle(.white)
                .padding(.horizontal, Space.card).frame(height: 46)
                .background(Color.ink, in: Capsule())
                .padding(.top, Space.card)
            }
            .padding(.horizontal, Space.card)
            .frame(maxWidth: .infinity, minHeight: 210, alignment: .leading)
            .feature(source: owlCenter)
        }
        .accessibilityLabel("Mot alla, 10 frågor")
        .accessibilityIdentifier("pool")
        .overlay {
            GeometryReader { geo in
                let side = min(192, geo.size.width * 0.48)
                Owl(interactive: true)
                    .frame(width: side, height: side)
                    .position(x: geo.size.width * owlCenter.x, y: geo.size.height * owlCenter.y)
            }
        }
    }

    private func mode(_ title: String, _ detail: String, _ icon: GameIcon, _ color: Color,
                      locked: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.sectionHeading).tracking(-0.4).lineLimit(1).minimumScaleFactor(0.8)
                Text(detail).font(.gameCaption).lineLimit(1).minimumScaleFactor(0.76)
                Spacer(minLength: Space.item)
                Image(systemName: locked ? "lock" : "arrow.up.right")
                    .font(.system(size: 17, weight: .medium)).foregroundStyle(.white)
                    .frame(width: 40, height: 40)
                    .background(Color.ink, in: Circle())
                    .accessibilityHidden(true)
            }
            .padding(Space.row)
            .frame(maxWidth: .infinity, alignment: .leading)
            .frame(height: 196)
            .background {
                GeometryReader { geo in
                    let side = min(130, geo.size.width * 0.75)
                    icon.art(side)
                        .position(x: geo.size.width - side * 0.52, y: geo.size.height - 70)
                }
                .clipShape(RoundedRectangle(cornerRadius: Layout.cardRadius, style: .continuous))
            }
            .feature(color, source: nil)
        }
    }

    private func duelRow(_ duel: Duel) -> some View {
        HStack(spacing: Space.item) {
            Avatar(name: duel.opponent, color: duel.mine ? .sun : .mist)
            VStack(alignment: .leading, spacing: 3) {
                Text(duel.opponent ?? "Bjud in en vän").font(.gameLabel(18)).lineLimit(1)
                Text(duel.statusLine).font(.gameLabel(14)).foregroundStyle(duel.mine ? Color.accentPlum : .muted)
            }
            Spacer()
            Text(duel.score).font(.scoreNumber(22)).monospacedDigit()
            RowIndicator()
        }.padding(Space.row).panel()
    }
}

struct JoinView: View {
    @Environment(Game.self) private var game
    @State private var code: String
    @State private var invite: Invite?
    init(code: String) { _code = State(initialValue: code) }

    var body: some View {
        Page(title: "Gå med", icon: .code) {
            VStack(alignment: .leading, spacing: Space.compact) {
                Text("Har du fått en inbjudan?").font(.pageHeading)
                Text("Skriv in de fem tecknen eller klistra in länken från din vän.")
                    .font(.gameBody).foregroundStyle(Color.muted)
            }
            TextField("Duellkod", text: $code).field().textInputAutocapitalization(.characters)
                .autocorrectionDisabled().submitLabel(.go).onSubmit(lookup)
                .onChange(of: code) { invite = nil }
            if let invite {
                Text("\(invite.hostName) utmanar dig!").font(.sectionHeading)
                if invite.joinable || invite.yours {
                    Button {
                        game.perform {
                            if !invite.yours {
                                game.showDuel(try await game.api.post("invites/\(invite.code)/join"))
                            } else {
                                game.path = [.duel(invite.duelId)]
                            }
                        }
                    } label: { ActionLabel(game.busy ? "Öppnar duellen …" : invite.yours ? "Öppna duellen" : "Anta utmaningen", "arrow.right") }
                } else {
                    Text("Duellen är stängd.")
                }
            } else {
                Button(action: lookup) { ActionLabel(game.busy ? "Söker …" : "Hitta duellen", "magnifyingglass") }
                    .disabled(inviteCode(code) == nil)
            }
        }.onAppear { if inviteCode(code) != nil { lookup() } }
    }

    private func lookup() {
        guard game.signedIn, let code = inviteCode(code) else { return }
        game.perform { invite = try await game.api.get("invites/\(code)") }
    }
}
