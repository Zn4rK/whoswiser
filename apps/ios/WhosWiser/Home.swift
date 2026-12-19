import SwiftUI

struct WelcomeView: View {
    @Environment(Game.self) private var game
    @State private var name = ""
    var trimmed: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    var valid: Bool { (1...16).contains(trimmed.utf16.count) }

    var body: some View {
        GeometryReader { geo in
            ScrollView {
                VStack(spacing: 0) {
                    Spacer(minLength: 16)
                    BrandTitle(size: 55)
                    ZStack {
                        Owl()
                        Glint(color: .sun, width: 35).offset(x: -116, y: -67)
                        Glint(color: .white, width: 26).offset(x: 125, y: 62)
                        Glint(color: .white, width: 26).offset(x: -108, y: 87)
                        Glint(color: .sun, width: 20).offset(x: 95, y: -95)
                    }.frame(height: min(320, max(165, geo.size.height * 0.39))).padding(.top, 22)
                    Text(game.pendingCode.isEmpty ? "Vem är gängets klokaste uggla?" : "Du är inbjuden till en duell!")
                        .font(.rounded(20, .heavy)).foregroundStyle(Color.ink).padding(.top, 17)
                        .multilineTextAlignment(.center)

                    Spacer(minLength: 25)
                    VStack(alignment: .leading, spacing: 13) {
                        HStack {
                            Text("Vad vill du kallas?").font(.rounded(18))
                            Spacer()
                            Text("\(trimmed.utf16.count)/16").font(.rounded(14, .bold))
                                .foregroundStyle(trimmed.utf16.count > 16 ? Color.red : Color.muted)
                        }.padding(.horizontal, 4)
                        TextField("Ditt namn", text: $name)
                            .textContentType(.nickname).autocorrectionDisabled().field()
                            .submitLabel(.go).onSubmit { if valid { game.signUp(trimmed) } }
                            .accessibilityLabel("Ditt namn")
                            .accessibilityIdentifier("nickname")
                        Button { game.signUp(trimmed) } label: {
                            ActionLabel("Nu kör vi!", "arrow.right", .sun)
                        }.accessibilityIdentifier("signup").buttonStyle(Press()).disabled(!valid).padding(.top, 7)
                    }.padding(20).panel(radius: 30, edge: 6)
                    Spacer(minLength: 25)
                }
                .frame(maxWidth: 450, minHeight: geo.size.height)
                .padding(.horizontal, 20).frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.immediately)
            .background { Sky(height: min(600, geo.size.height * 0.72)).ignoresSafeArea() }
        }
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
            VStack(alignment: .leading, spacing: 18) {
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

                Button {
                    game.perform {
                        let duel: Duel = try await game.api.post("duels")
                        game.path.append(.duel(duel.id))
                    }
                } label: {
                    VStack(spacing: 10) {
                        invitation
                        HStack(spacing: 12) {
                            GameIcon.duel.art(58).rotationEffect(.degrees(-8))
                            Text("Ny duell").font(.rounded(25, .black))
                            Spacer()
                            Image(systemName: "arrow.right").font(.rounded(20, .black))
                        }
                        .padding(.leading, 14).padding(.trailing, 24)
                        .frame(maxWidth: .infinity, minHeight: 70)
                        .panel(.sun, radius: 24, edge: 6)
                    }
                }.accessibilityIdentifier("challenge")

                HStack(spacing: 14) {
                    mode("Mot alla", "10 frågor", .trophy, .butter, .pool)
                    mode("Soffquiz", "Spela på tv", .sofa, .lagoon, .host)
                }
                Button { game.path.append(.join("")) } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "number").font(.rounded(16, .black)).foregroundStyle(Color.violet)
                            .frame(width: 36, height: 36).background(Color.mist, in: Circle()).accessibilityHidden(true)
                        Text("Ange duellkod").font(.rounded(18))
                        Spacer()
                        Image(systemName: "arrow.right").font(.rounded(17)).foregroundStyle(Color.violet)
                    }.padding(.horizontal, 16).padding(.vertical, 12).panel(.white, radius: 20)
                }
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
                        Button { game.path.append(.duel(duel.id)) } label: { duelRow(duel) }
                    }
                } else if unavailable {
                    RetryView { await load() }
                } else { ProgressView() }
            }
            .frame(maxWidth: 576).padding(.horizontal, 22).padding(.vertical, 15)
            .padding(.bottom, 20).frame(maxWidth: .infinity)
        }
        .background { Sky(height: 380).ignoresSafeArea() }
        .buttonStyle(Press())
        .toolbar(.hidden, for: .navigationBar)
        .refreshable { await load() }
        .task(id: phase) {
            guard phase == .active else { return }
            while !Task.isCancelled {
                await load()
                try? await Task.sleep(for: .seconds(6))
            }
        }
    }

    private func load() async {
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
            .padding(.horizontal, 15).padding(.top, 9).padding(.bottom, 15)
            .frame(maxWidth: .infinity, alignment: .leading).panel(color, radius: 25, edge: 5)
        }.accessibilityIdentifier(screen == .pool ? "pool" : "host")
    }

    private func duelRow(_ duel: Duel) -> some View {
        HStack(spacing: 12) {
            Avatar(name: duel.opponent, color: duel.mine ? .sun : .mist)
            VStack(alignment: .leading, spacing: 3) {
                Text(duel.opponent ?? "Bjud in en vän").font(.rounded(18)).lineLimit(1)
                Text(duel.statusLine).font(.rounded(14, .bold)).foregroundStyle(duel.mine ? Color.violet : .muted)
            }
            Spacer()
            Text(duel.score).font(.rounded(22))
            Image(systemName: "chevron.right").font(.rounded(14))
        }.padding(14).panel()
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
        guard let code = inviteCode(code) else { return }
        game.perform { invite = try await game.api.get("invites/\(code)") }
    }
}
