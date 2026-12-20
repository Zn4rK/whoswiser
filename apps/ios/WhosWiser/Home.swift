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
                    BrandTitle(size: 50)
                    let side = min(265, max(140, geo.size.height * 0.30))
                    ZStack {
                        Owl()
                        Glint(color: .sun, width: 30).offset(x: -side * 0.45, y: -side * 0.29)
                        Glint(color: .white, width: 24).offset(x: side * 0.47, y: side * 0.25)
                        Glint(color: .white, width: 20).offset(x: -side * 0.42, y: side * 0.33)
                        Glint(color: .sun, width: 16).offset(x: side * 0.42, y: -side * 0.36)
                    }.frame(width: side, height: side)
                    VStack(spacing: Space.row) {
                        if !game.pendingCode.isEmpty {
                            Text("Du är inbjuden till en duell!").font(.rounded(17)).foregroundStyle(Color.violet)
                        }
                        if naming {
                            nickname
                        } else {
                            Text("Spela tillsammans").font(.rounded(26, .black))
                            ProviderChoices()
                            Button { guest = true } label: {
                                ActionLabel("Spela som gäst", "arrow.right", .sun)
                            }.accessibilityIdentifier("play-guest")
                            Text("Som gäst kan du spela Mot alla och Soffquiz.")
                                .font(.rounded(15, .medium)).foregroundStyle(Color.muted)
                        }
                    }
                    .multilineTextAlignment(.center)
                    .padding(Space.card).panel(radius: 30, edge: 6)
                    Spacer(minLength: 0)
                }
                .buttonStyle(Press())
                .frame(maxWidth: 450, minHeight: geo.size.height)
                .padding(.horizontal, Space.page).frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.immediately)
            .background { Sky(height: min(600, geo.size.height * 0.70)).ignoresSafeArea() }
        }
    }

    private var nickname: some View {
        VStack(spacing: Space.row) {
            HStack {
                Text("Vad vill du kallas?").font(.rounded(19))
                Spacer()
                Text("\(trimmed.utf16.count)/16").font(.rounded(14, .bold))
                    .foregroundStyle(trimmed.utf16.count > 16 ? Color.red : Color.muted)
            }
            TextField("Ditt namn", text: $name)
                .textContentType(.nickname).autocorrectionDisabled().field()
                .multilineTextAlignment(.leading)
                .submitLabel(.go).onSubmit { submitName() }
                .accessibilityLabel("Ditt namn")
                .accessibilityIdentifier("nickname")
            Button { submitName() } label: {
                ActionLabel(guest ? "Nu kör vi!" : "Skapa konto", "arrow.right", .sun)
            }.accessibilityIdentifier("signup").disabled(!valid)
            Button {
                game.registration = nil
                name = ""
                guest = false
            } label: {
                Text("Tillbaka").font(.rounded(16)).foregroundStyle(Color.violet)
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

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.section) {
                HStack {
                    BrandTitle(size: 32)
                    Spacer()
                    Button { game.path.append(.profile) } label: {
                        HStack(spacing: 9) {
                            Text("Profil").font(.rounded(15))
                            Avatar(name: player.name, size: 37)
                        }.padding(.leading, 14).padding(.trailing, 5).padding(.vertical, 5).panel(radius: 25, edge: 3)
                    }.accessibilityLabel("Din profil, \(player.name)").accessibilityIdentifier("profile")
                }

                Button { game.requestDuel(.start) } label: {
                    VStack(spacing: 10) {
                        invitation
                        HStack(spacing: Space.item) {
                            GameIcon.duel.art(58).rotationEffect(.degrees(-8))
                            Text("Ny duell").font(.rounded(25, .black))
                            Spacer()
                            Image(systemName: game.signedIn ? "arrow.right" : "lock.fill").font(.rounded(20, .black))
                        }
                        .padding(.leading, 14).padding(.trailing, 24)
                        .frame(maxWidth: .infinity, minHeight: 70)
                        .panel(.sun, radius: 24, edge: 6)
                    }
                }.accessibilityIdentifier("challenge")

                HStack(spacing: Space.row) {
                    mode("Mot alla", "10 frågor", .trophy, .butter, .pool)
                    mode("Soffquiz", "Spela på tv", .sofa, .lagoon, .host)
                }
                Button { game.requestDuel(.join(game.pendingCode)) } label: {
                    HStack(spacing: Space.item) {
                        Image(systemName: "number").font(.rounded(16, .black)).foregroundStyle(Color.violet)
                            .frame(width: 36, height: 36).background(Color.mist, in: Circle()).accessibilityHidden(true)
                        Text("Ange duellkod").font(.rounded(18))
                        Spacer()
                        Image(systemName: game.signedIn ? "arrow.right" : "lock.fill").font(.rounded(17)).foregroundStyle(Color.violet)
                    }.padding(.horizontal, Space.row).padding(.vertical, Space.item).panel(.white, radius: 20)
                }.accessibilityIdentifier("enter-duel-code")
                if game.signedIn {
                    duelList
                } else {
                    Label("Logga in med Apple eller Google för att spela dueller.", systemImage: "person.crop.circle")
                        .font(.rounded(15, .semibold)).foregroundStyle(Color.muted)
                        .padding(.horizontal, Space.compact)
                }
            }
            .frame(maxWidth: Layout.pageLimit).padding(.horizontal, Space.page).padding(.vertical, Space.row)
            .padding(.bottom, Space.section).frame(maxWidth: .infinity)
        }
        .background { Sky(height: 380).ignoresSafeArea() }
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

    @ViewBuilder private var duelList: some View {
        HStack {
            Text("Mina dueller").font(.rounded(25, .black))
            if let duels, !duels.isEmpty {
                Text(String(duels.count)).font(.rounded(14)).foregroundStyle(Color.violet)
                    .padding(.horizontal, 10).padding(.vertical, 4)
                    .background(Color.mist, in: Capsule()).pop(on: duels.count)
            }
        }.padding(.top, 5)
        if let duels {
            if duels.isEmpty {
                HStack(spacing: 13) {
                    Image(systemName: "bubble.left.and.bubble.right.fill").font(.title2).foregroundStyle(Color.violet)
                    Text("Dina dueller dyker upp här när du utmanar en vän.").font(.rounded(15, .semibold))
                }.foregroundStyle(Color.muted).padding(.horizontal, 4)
            }
            ForEach(duels.filter(\.mine) + duels.filter { $0.action == .wait } + duels.filter { $0.action == .done }) { duel in
                Button { game.requestDuel(.existing(duel.id)) } label: { duelRow(duel) }
            }
        } else if unavailable {
            RetryView { await load() }
        } else { ProgressView() }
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
        GeometryReader { geo in
            let width = geo.size.width
            let side = min(geo.size.height, width * 0.51)
            HStack(spacing: 0) {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Hej, \(player.name)!").font(.rounded(19)).foregroundStyle(Color.violet)
                        .lineLimit(1).minimumScaleFactor(0.75)
                    Text("Utmana\nen vän").font(.rounded(min(53, width * 0.126), .black))
                        .tracking(-1.3).lineSpacing(-4).minimumScaleFactor(0.84)
                        .shadow(color: .white.opacity(0.90), radius: 0, y: 2)
                }.multilineTextAlignment(.leading).frame(width: width * 0.5, alignment: .leading)
                Spacer(minLength: 0)
            }
            .frame(width: width, height: geo.size.height)
            .overlay(alignment: .trailing) {
                Owl().frame(width: side, height: side)
                    .overlay {
                        Glint(color: .sun, width: 27).offset(x: -side * 0.41, y: -side * 0.34)
                        Glint(color: .white, width: 16).offset(x: side * 0.31, y: -side * 0.40)
                        Glint(color: .sun, width: 17).offset(x: side * 0.38, y: side * 0.28)
                    }
                    .offset(x: 7, y: -3)
            }
        }.frame(height: 178)
    }

    private func mode(_ title: String, _ detail: String, _ icon: GameIcon, _ color: Color, _ screen: Screen) -> some View {
        Button { game.path.append(screen) } label: {
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 0) {
                    icon.art(68)
                    Spacer(minLength: 2)
                    Image(systemName: "arrow.up.right").font(.rounded(14))
                        .frame(width: 30, height: 30).background(.white.opacity(0.55), in: Circle())
                }.padding(.bottom, 3)
                Text(title).font(.rounded(24, .black)).lineLimit(1).minimumScaleFactor(0.75)
                Text(detail).font(.rounded(15, .semibold))
            }
            .padding(.horizontal, Space.row).padding(.top, Space.compact).padding(.bottom, Space.row)
            .frame(maxWidth: .infinity, alignment: .leading).panel(color, radius: 25, edge: 5)
        }.accessibilityIdentifier(screen == .pool ? "pool" : "host")
    }

    private func duelRow(_ duel: Duel) -> some View {
        HStack(spacing: Space.item) {
            Avatar(name: duel.opponent, color: duel.mine ? .sun : .mist)
            VStack(alignment: .leading, spacing: 3) {
                Text(duel.opponent ?? "Bjud in en vän").font(.rounded(18)).lineLimit(1)
                Text(duel.statusLine).font(.rounded(14, .bold)).foregroundStyle(duel.mine ? Color.violet : .muted)
            }
            Spacer()
            Text(duel.score).font(.rounded(22))
            Image(systemName: "chevron.right").font(.rounded(14))
        }.padding(Space.row).panel()
    }
}

struct JoinView: View {
    @Environment(Game.self) private var game
    @State private var code: String
    @State private var invite: Invite?
    init(code: String) { _code = State(initialValue: code) }

    var body: some View {
        Page(title: "Gå med", icon: .duel) {
            Text("Har du fått en inbjudan?").font(.rounded(32, .black))
            Text("Skriv in de fem tecknen eller klistra in länken från din vän.").foregroundStyle(Color.muted)
            TextField("Duellkod", text: $code).field().textInputAutocapitalization(.characters)
                .autocorrectionDisabled().submitLabel(.go).onSubmit(lookup)
                .onChange(of: code) { invite = nil }
            if let invite {
                Text("\(invite.hostName) utmanar dig!").font(.rounded(22))
                if invite.joinable || invite.yours {
                    Button {
                        game.perform {
                            if !invite.yours {
                                let _: Duel = try await game.api.post("invites/\(invite.code)/join")
                            }
                            game.path = [.duel(invite.duelId)]
                        }
                    } label: { ActionLabel(invite.yours ? "Öppna duellen" : "Anta utmaningen", "arrow.right") }
                } else {
                    Text("Duellen är stängd.")
                }
            } else {
                Button(action: lookup) { ActionLabel("Hitta duellen", "magnifyingglass") }.disabled(inviteCode(code) == nil)
            }
        }.onAppear { if inviteCode(code) != nil { lookup() } }
    }

    private func lookup() {
        guard game.signedIn, let code = inviteCode(code) else { return }
        game.perform { invite = try await game.api.get("invites/\(code)") }
    }
}
