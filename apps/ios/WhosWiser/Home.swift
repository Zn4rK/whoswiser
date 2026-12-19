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
                    Spacer(minLength: 18)
                    ZStack {
                        Circle().fill(Color.mist).padding(3)
                        Circle().fill(Color.sun.gradient).padding(15)
                        Glint(color: .coral, width: 42).offset(x: -125, y: -70)
                        Glint(color: .violet, width: 26).offset(x: 125, y: 62)
                        Glint(color: .sea, width: 26).offset(x: -115, y: 92)
                        Glint(color: .sun, width: 35).offset(x: 114, y: -107)
                        Owl()
                    }.frame(height: min(292, max(160, geo.size.height * 0.36)))
                    BrandTitle(size: 55).rotationEffect(.degrees(-2))
                        .padding(.top, 5)
                    Text(game.pendingCode.isEmpty ? "Vem är gängets klokaste uggla?" : "Du är inbjuden till en duell!")
                        .font(.rounded(18, .bold)).foregroundStyle(Color.muted).padding(.top, 14)
                        .multilineTextAlignment(.center)

                    Spacer(minLength: 40)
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
                            ActionLabel("Nu kör vi!", "arrow.right")
                        }.accessibilityIdentifier("signup").buttonStyle(Press()).disabled(!valid).padding(.top, 7)
                    }
                    Spacer(minLength: 25)
                }
                .frame(maxWidth: 450, minHeight: geo.size.height)
                .padding(.horizontal, 26).frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.immediately)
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
            VStack(alignment: .leading, spacing: 20) {
                HStack {
                    BrandTitle(size: 31).layoutPriority(1)
                    Spacer()
                    Button { game.path.append(.profile) } label: {
                        HStack(spacing: 9) {
                            Text("Profil").font(.rounded(15))
                            Avatar(name: player.name, size: 37)
                        }.padding(.leading, 14).padding(.trailing, 5).padding(.vertical, 5).background(Color.mist, in: Capsule())
                    }.accessibilityLabel("Din profil, \(player.name)").accessibilityIdentifier("profile")
                }.padding(.bottom, 6)

                Button {
                    game.perform {
                        let duel: Duel = try await game.api.post("duels")
                        game.path.append(.duel(duel.id))
                    }
                } label: {
                    ZStack(alignment: .leading) {
                        HStack(spacing: 0) {
                            VStack(alignment: .leading, spacing: 12) {
                                Text("Utmana\nen vän").font(.rounded(34, .black)).tracking(-1).lineLimit(2)
                                    .lineSpacing(-3).minimumScaleFactor(0.78)
                                Label("Ny duell", systemImage: "plus").font(.rounded(16)).lineLimit(1).minimumScaleFactor(0.8)
                                    .padding(.horizontal, 17).padding(.vertical, 11)
                                    .foregroundStyle(Color.ink).background(Color.sun, in: Capsule())
                            }.frame(maxWidth: .infinity, alignment: .leading)
                            Color.clear.frame(width: 115, height: 130)
                        }.padding(.leading, 22).padding(.vertical, 20)
                        HStack {
                            Spacer()
                            Owl().frame(width: 162, height: 168).offset(x: 3, y: 0)
                                .overlay {
                                    Glint(color: .sun, width: 21).offset(x: -80, y: -49)
                                    Glint(color: .white, width: 16).offset(x: 55, y: -61)
                                }
                        }
                    }
                    .foregroundStyle(.white).spotlight(radius: 32)
                }.accessibilityIdentifier("challenge")

                HStack(spacing: 14) {
                    mode("Mot alla", "10 frågor", "trophy.fill", .sun, .pool)
                    mode("Soffquiz", "Spela på tv", "tv.fill", .sea, .host)
                }
                Button { game.path.append(.join("")) } label: {
                    HStack(spacing: 12) {
                        Text("ABC").font(.rounded(14)).foregroundStyle(Color.violet)
                            .padding(9).background(Color.mist, in: Capsule()).accessibilityHidden(true)
                        Text("Ange duellkod").font(.rounded(18))
                        Spacer()
                        Image(systemName: "arrow.right").font(.rounded(17)).foregroundStyle(Color.violet)
                    }.padding(.horizontal, 16).padding(.vertical, 12).panel(.white, radius: 20)
                }
                HStack {
                    Text("Mina dueller").font(.rounded(24))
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
                            Text("Här dyker dina dueller upp när du har utmanat en vän.").font(.rounded(15, .medium))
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

    private func mode(_ title: String, _ detail: String, _ symbol: String, _ color: Color, _ screen: Screen) -> some View {
        Button { game.path.append(screen) } label: {
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    Image(systemName: symbol).font(.rounded(24))
                        .frame(width: 40, height: 40).background(.white.opacity(0.45), in: Circle())
                    Spacer()
                    Image(systemName: "arrow.up.right").font(.rounded(17))
                }.padding(.bottom, 8)
                Text(title).font(.rounded(24, .black)).lineLimit(1).minimumScaleFactor(0.75)
                Text(detail).font(.rounded(15, .semibold))
            }.padding(18).frame(maxWidth: .infinity, alignment: .leading).panel(color, radius: 25, edge: 5)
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
        Page(title: "Gå med") {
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
