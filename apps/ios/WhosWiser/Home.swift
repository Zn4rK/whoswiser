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
                    BrandTitle(size: 46)
                    let side = min(226, max(140, geo.size.height * 0.27))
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
                            Text("Spela tillsammans").font(.rounded(26, .heavy)).tracking(-0.4)
                            ProviderChoices()
                            Button { guest = true } label: {
                                ActionLabel("Spela som gäst", "arrow.right", .sun)
                            }.accessibilityIdentifier("play-guest")
                            Text("Som gäst kan du spela Mot alla och Soffquiz.")
                                .font(.gameCaption).foregroundStyle(Color.muted)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .multilineTextAlignment(.center)
                    .padding(Space.card).padding(.vertical, Space.compact)
                    .panel(radius: 28).arrive(delay: 0.06)
                    Spacer(minLength: 0)
                }
                .buttonStyle(Press())
                .frame(maxWidth: 450, minHeight: geo.size.height)
                .padding(.horizontal, Space.page).frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.immediately)
            .background { Sky(height: min(600, geo.size.height * 0.7), veil: 0.12).ignoresSafeArea() }
        }
    }

    private var nickname: some View {
        VStack(spacing: Space.row) {
            HStack(spacing: Space.compact) {
                Text("Vad vill du kallas?").font(.rounded(20, .heavy))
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
                ActionLabel(game.busy ? "Skapar profil …" : guest ? "Nu kör vi!" : "Skapa konto", "arrow.right", .sun)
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
                        HStack(spacing: Space.compact) {
                            Text("Profil").font(.rounded(15))
                            Avatar(name: player.name, size: 36)
                        }.padding(.leading, Space.row).padding(.trailing, Space.detail)
                            .padding(.vertical, Space.detail).panel(radius: 26).fixedSize()
                    }.accessibilityLabel("Din profil, \(player.name)").accessibilityIdentifier("profile")
                }

                Button { game.openFeature(.start) } label: {
                    VStack(spacing: Space.row) {
                        invitation
                        HStack(spacing: Space.item) {
                            GameIcon.duel.art(54)
                            VStack(alignment: .leading, spacing: 0) {
                                Text(game.busy && game.signedIn ? "Skapar duell …" : "Ny duell").font(.sectionHeading)
                                Text(game.signedIn ? "Spela mot en vän" : "Kräver konto")
                                    .font(.rounded(14, .semibold))
                            }
                            Spacer()
                            Image(systemName: game.signedIn ? "arrow.right" : "lock").font(.system(size: 19, weight: .semibold))
                        }
                        .padding(.horizontal, Space.card)
                        .frame(maxWidth: .infinity, minHeight: 80)
                        .panel(.sun)
                    }
                }.accessibilityIdentifier("challenge")

                HStack(spacing: Space.row) {
                    mode("Mot alla", "10 frågor", .trophy, .butter, .pool)
                    mode("Soffquiz", "Spela på tv", .sofa, .lagoon, .host)
                }.arrive(delay: 0.04)
                FriendsEntry()
                Button { game.openFeature(.join(game.pendingCode)) } label: {
                    HStack(spacing: Space.item) {
                        Image(systemName: "number").font(.system(size: 16, weight: .semibold)).foregroundStyle(Color.violet)
                            .frame(width: 36, height: 36).background(Color.mist, in: Circle()).accessibilityHidden(true)
                        Text("Ange duellkod").font(.rounded(18))
                        Spacer()
                        Image(systemName: game.signedIn ? "arrow.right" : "lock").font(.system(size: 17, weight: .semibold)).foregroundStyle(Color.violet)
                    }.padding(.horizontal, Space.card).padding(.vertical, Space.item).panel(.white, radius: Layout.buttonRadius)
                }.accessibilityIdentifier("enter-duel-code")
                if game.signedIn {
                    duelList
                } else {
                    Label("Logga in med Apple eller Google för att spela dueller och chatta med vänner.", systemImage: "person.crop.circle")
                        .font(.rounded(15, .semibold)).foregroundStyle(Color.muted)
                        .padding(.horizontal, Space.compact)
                }
            }
            .frame(maxWidth: Layout.pageLimit).padding(.horizontal, Space.page).padding(.vertical, Space.row)
            .padding(.bottom, Space.section).frame(maxWidth: .infinity)
        }
        .background { Sky(height: 370, veil: 0.22).ignoresSafeArea() }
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
            Text("Mina dueller").font(.sectionHeading)
            if let duels, !duels.isEmpty {
                Text(String(duels.count)).font(.rounded(14)).foregroundStyle(Color.violet)
                    .padding(.horizontal, 10).padding(.vertical, 4)
                    .background(Color.mist, in: Capsule()).pop(on: duels.count)
            }
        }.padding(.top, Space.compact)
        if let duels {
            if duels.isEmpty {
                HStack(spacing: Space.item) {
                    Image(systemName: "bubble.left.and.bubble.right.fill").font(.title2).foregroundStyle(Color.violet)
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
        GeometryReader { geo in
            let width = geo.size.width
            let side = min(geo.size.height, width * 0.47)
            HStack(spacing: 0) {
                VStack(alignment: .leading, spacing: Space.compact) {
                    Text("Hej, \(player.name)!").font(.rounded(17)).foregroundStyle(Color.violet)
                        .lineLimit(2).minimumScaleFactor(0.8)
                    Text(game.signedIn ? "Utmana\nen vän" : "Dags för\nquiz!")
                        .font(.rounded(min(44, width * 0.115), .heavy))
                        .tracking(-0.9).minimumScaleFactor(0.85)
                }.multilineTextAlignment(.leading).frame(width: width * 0.52, alignment: .leading)
                Spacer(minLength: 0)
            }
            .frame(width: width, height: geo.size.height)
            .overlay(alignment: .trailing) {
                Owl().frame(width: side, height: side)
                    .overlay {
                        Glint(color: .sun, width: 20).offset(x: -side * 0.41, y: -side * 0.34)
                        Glint(color: .white, width: 15).offset(x: side * 0.38, y: side * 0.28)
                    }
            }
        }.frame(height: 168)
    }

    private func mode(_ title: String, _ detail: String, _ icon: GameIcon, _ color: Color, _ screen: Screen) -> some View {
        Button { game.path.append(screen) } label: {
            VStack(alignment: .leading, spacing: Space.detail) {
                HStack(spacing: 0) {
                    icon.art(54)
                    Spacer(minLength: 2)
                    Image(systemName: "arrow.up.right").font(.system(size: 16, weight: .semibold))
                }.padding(.bottom, Space.compact)
                Text(title).font(.sectionHeading).lineLimit(1).minimumScaleFactor(0.82)
                Text(detail).font(.gameCaption)
            }
            .padding(.horizontal, Space.card).padding(.vertical, Space.row)
            .frame(maxWidth: .infinity, alignment: .leading).panel(color)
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
            VStack(alignment: .leading, spacing: Space.compact) {
                Text("Har du fått en inbjudan?").font(.pageHeading)
                Text("Skriv in de fem tecknen eller klistra in länken från din vän.")
                    .font(.gameBody).foregroundStyle(Color.muted)
            }
            TextField("Duellkod", text: $code).field().textInputAutocapitalization(.characters)
                .autocorrectionDisabled().submitLabel(.go).onSubmit(lookup)
                .onChange(of: code) { invite = nil }
            if let invite {
                Text("\(invite.hostName) utmanar dig!").font(.rounded(22))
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
