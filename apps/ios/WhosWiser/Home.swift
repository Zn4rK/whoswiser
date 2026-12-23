import SwiftUI

struct WelcomeView: View {
    @Environment(Game.self) private var game
    @State private var name = ""
    @State private var guest = false
    @State private var demo = false
    private var trimmed: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var valid: Bool { (1...16).contains(trimmed.utf16.count) }
    private var invited: Bool { !game.pendingCode.isEmpty }
    private var naming: Bool { (guest && !invited) || game.registration != nil }

    var body: some View {
        GeometryReader { geo in
            ScrollView {
                VStack(spacing: Space.section) {
                    Spacer(minLength: 0)
                    BrandTitle(size: geo.size.width < 375 ? 39 : 46).padding(.top, Space.page)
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
                        if invited {
                            HStack(spacing: Space.compact) {
                                GameIcon.duel.art(40)
                                Text(String(localized: "Din duellkod är \(game.pendingCode)")).font(.gameLabel(17))
                            }
                            .frame(maxWidth: .infinity).padding(Space.item)
                            .panel(.sea, radius: Layout.buttonRadius)
                        }
                        if naming {
                            nickname
                        } else {
                            if invited {
                                Text("Du är inbjuden till en duell!").font(.sectionHeading)
                                Text("Båda spelarna behöver ett konto. Logga in med Apple eller Google för att fortsätta.")
                                    .font(.gameBody).foregroundStyle(Color.muted)
                            } else {
                                Text("Spela tillsammans").font(.pageHeading).tracking(-0.4)
                            }
                            ProviderChoices()
                            if invited {
                                Button("Inte nu") { game.pendingCode = "" }
                                    .font(.gameLabel(16)).foregroundStyle(Color.accentPlum)
                                    .frame(minHeight: Layout.target).accessibilityIdentifier("cancel-duel-invite")
                            } else {
                                Button { guest = true } label: {
                                    ActionLabel(String(localized: "Spela som gäst"), "arrow.right")
                                }.accessibilityIdentifier("play-guest")
                                Text("Som gäst kan du spela Mot alla och Soffquiz.")
                                    .font(.gameCaption).foregroundStyle(Color.muted)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }
                    .multilineTextAlignment(.center)
                    .padding(Space.card).padding(.vertical, Space.compact)
                    .panel().arrive(delay: 0.06)
                    VStack(spacing: Space.detail) {
                        if !invited && !naming && game.canUseDemo {
                            Button("Demokonto") { demo = true }
                                .font(.gameLabel(15)).foregroundStyle(Color.muted)
                                .frame(minHeight: Layout.target).accessibilityIdentifier("demo-account")
                        }
                        HelpLinks()
                    }
                    Spacer(minLength: 0)
                }
                .buttonStyle(Press())
                .frame(maxWidth: 450, minHeight: geo.size.height)
                .padding(.horizontal, Space.page).frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.immediately)
            .background(LinearGradient.gameBackground.ignoresSafeArea())
        }
        .sheet(isPresented: $demo) { DemoSignIn() }
        .onChange(of: game.pendingCode) {
            if invited { guest = false; demo = false }
        }
    }

    private var nickname: some View {
        VStack(spacing: Space.row) {
            HStack(spacing: Space.compact) {
                Text("Vad vill du kallas?").font(.sectionHeading).lineLimit(1).minimumScaleFactor(0.78)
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
                ActionLabel(game.busy ? String(localized: "Skapar profil …") : guest ? String(localized: "Nu kör vi!") : String(localized: "Skapa konto"), "arrow.right")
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

struct ProfileAvatar: View {
    let category: String
    let size: CGFloat
    var body: some View {
        CategoryIcon(category: category, size: size * 0.70)
            .frame(width: size, height: size)
            .background(Color.topicPaper(for: category), in: Circle())
    }
}

struct GameTabs: View {
    let active: MainTab
    let scrollToTop: () -> Void
    @Environment(Game.self) private var game

    private func select(_ tab: MainTab) {
        if active == tab {
            if tab == .play { scrollToTop() }
            return
        }
        // Switching sections replaces the top level, never stacks tabs.
        var transition = Transaction()
        transition.disablesAnimations = true
        withTransaction(transition) {
            switch tab {
            case .play: game.path = []
            case .friends: game.openFeature(.friends)
            case .profile: game.path = [.profile]
            }
        }
    }

    var body: some View {
        let count = game.social?.snapshot?.badge ?? 0
        let box = UnevenRoundedRectangle(topLeadingRadius: 28, topTrailingRadius: 28)
        return HStack(spacing: Space.compact) {
            Button { select(.play) } label: {
                dockLabel(String(localized: "Spela"), active == .play ? "house.fill" : "house", active: active == .play)
            }
            .accessibilityHint(active == .play ? String(localized: "Gå till toppen av startsidan") : String(localized: "Gå till startsidan"))
            .accessibilityAddTraits(active == .play ? .isSelected : [])
            .accessibilityIdentifier("home-play")
            Button { select(.friends) } label: {
                dockLabel(String(localized: "Vänner"), active == .friends ? "person.2.fill" : "person.2", active: active == .friends, count: count)
            }
            .accessibilityIdentifier("friends")
            .accessibilityAddTraits(active == .friends ? .isSelected : [])
            .accessibilityHint(game.signedIn ? "" : String(localized: "Kräver konto"))
            .accessibilityValue(count == 0 ? "" : String(localized: "\(count) nya"))
            Button { select(.profile) } label: {
                dockLabel(String(localized: "Profil"), active == .profile ? "person.fill" : "person", active: active == .profile)
            }
            .accessibilityIdentifier("home-profile")
            .accessibilityAddTraits(active == .profile ? .isSelected : [])
        }
        .buttonStyle(Press())
        .padding(.horizontal, Space.row).padding(.vertical, Space.item)
        .frame(maxWidth: Layout.pageLimit)
        .background(box.fill(.white).ignoresSafeArea(edges: .bottom))
        .background(box.fill(Color.outline).offset(y: -1))
    }

    private func dockLabel(_ title: String, _ symbol: String, active: Bool, count: Int = 0) -> some View {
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
}

/// Mirrors Home.kt. Keep the daily shortcut above the dock even before its data arrives.
private struct HomeLayout {
    let compact: Bool
    let gap: CGFloat
    let inset: CGFloat
    let brand: CGFloat
    let modesHeight: CGFloat

    init(height: CGFloat, hasTurn: Bool, hasResume: Bool) {
        compact = height < 600
        gap = compact ? Space.item : Space.section
        inset = compact ? Space.item : Space.page
        brand = compact ? 190 : 222
        let headerHeight = brand * (177.0 / 1010.0) + 48
        let shortcutCount: CGFloat = 1 + (hasTurn ? 1 : 0) + (hasResume ? 1 : 0)
        let shortcutHeight = shortcutCount * (76 + gap)
        let reserved = headerHeight + shortcutHeight + inset * 2 + gap * 3
        modesHeight = min(498, max(348, height - reserved))
    }
}

struct HomeView: View {
    let player: Player
    let scrollRequest: Int
    @State private var duels: [Duel]?
    @State private var unavailable = false
    @State private var roomDestination: Screen?
    @Environment(Game.self) private var game
    @Environment(\.scenePhase) private var phase

    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        GeometryReader { geo in
            let layout = HomeLayout(height: geo.size.height - geo.safeAreaInsets.top - geo.safeAreaInsets.bottom,
                                    hasTurn: firstTurn != nil, hasResume: game.progress?.resume != nil)
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: layout.gap) {
                        BrandTitle(size: layout.brand / 6.7).frame(maxWidth: .infinity).id("home-header")
                        playerHeader
                        if let firstTurn {
                            shortcut(String(localized: "Din tur · Rond \(firstTurn.round + 1)"),
                                     firstTurn.opponent ?? String(localized: "Dela kod \(firstTurn.code)"), .selectedTab,
                                     icon: { GameIcon.duel.art(44) }) {
                                game.showDuel(firstTurn)
                            }.accessibilityIdentifier("my-turn")
                        } else if let resume = game.progress?.resume {
                            resumeButton(resume)
                        }
                        modes(height: layout.modesHeight, compact: layout.compact)
                        if firstTurn != nil, let resume = game.progress?.resume { resumeButton(resume) }
                        dailyButton
                        if game.signedIn { duelList }
                    }
                    .padding(.horizontal, geo.size.width < 360 ? Space.row : Space.page).padding(.vertical, layout.inset)
                    .frame(maxWidth: Layout.pageLimit).frame(maxWidth: .infinity)
                }
                .onChange(of: scrollRequest) {
                    withAnimation(reduced ? nil : .easeOut(duration: 0.22)) {
                        proxy.scrollTo("home-header", anchor: .top)
                    }
                }
            }
        }
        .background(LinearGradient.gameBackground.ignoresSafeArea())
        .buttonStyle(Press())
        .toolbar(.hidden, for: .navigationBar)
        .refreshable {
            await game.refreshProgress()
            if game.signedIn { await load() }
        }
        .sheet(isPresented: Bindable(game).showRoomMenu, onDismiss: {
            // Wait for UIKit to finish dismissing before pushing the live room.
            game.pendingRoomCode = ""
            if let roomDestination, game.path.isEmpty, game.player?.id == player.id {
                game.path = [roomDestination]
            }
            roomDestination = nil
        }) {
            RoomMenu(code: game.pendingRoomCode, name: player.name) { destination in
                roomDestination = destination
                game.showRoomMenu = false
            }
        }
        .task(id: phase) {
            guard phase == .active else { return }
            // Refresh once on rollover, independent of the duel polling clock.
            while !Task.isCancelled {
                await game.refreshProgress()
                do { try await Task.sleep(for: .seconds(PlayerProgress.untilTomorrow())) }
                catch { return }
            }
        }
        .task(id: phase == .active && game.signedIn) {
            guard phase == .active, game.signedIn else { return }
            while !Task.isCancelled {
                await load()
                try? await Task.sleep(for: .seconds(6))
            }
        }
    }

    private var firstTurn: Duel? { duels?.first(where: \.mine) }

    private func shortcut<Icon: View>(_ title: String, _ detail: String, _ tint: Color,
                                      @ViewBuilder icon: () -> Icon, action: @escaping () -> Void) -> some View {
        let artwork = icon()
        return Button(action: action) {
            HStack(spacing: Space.item) {
                artwork
                VStack(alignment: .leading, spacing: Space.detail) {
                    Text(title).font(.heading(18))
                    Text(detail).font(.gameText(14)).foregroundStyle(Color.muted)
                }
                .multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                RowIndicator()
            }
            .frame(minHeight: 48)
            .padding(.horizontal, Space.row).padding(.vertical, Space.item)
            .panel(tint, radius: Layout.buttonRadius)
        }
    }

    private var dailyButton: some View {
        let daily = game.progress?.daily
        let done = daily?.completed == true
        let detail = game.progressFailed ? String(localized: "Försök hämta dagens quiz igen") : daily?.detail ?? String(localized: "Nytt quiz varje dag")
        return shortcut(String(localized: "Dagens utmaning"), detail, .white, icon: {
            Image(systemName: done ? "checkmark" : "calendar")
                .font(.system(size: 21, weight: .semibold)).foregroundStyle(Color.ink)
                .frame(width: 42, height: 42)
                .background(done ? Color(rgb: 0xE2F1CB) : .butter, in: Circle())
        }) {
            if let daily, !game.progressFailed { game.openTicket(daily.ticket) }
            else {
                Task {
                    await game.refreshProgress()
                    guard game.player?.id == player.id, let next = game.progress?.daily, !game.progressFailed else { return }
                    game.openTicket(next.ticket)
                }
            }
        }.accessibilityIdentifier("daily")
    }

    private func resumeButton(_ ticket: PoolNext.Ticket) -> some View {
        let topic = ticket.category ?? "Blandat"
        return shortcut(String(localized: "Fortsätt · \(CategoryArtwork.label(for: topic))"), String(localized: "\(ticket.answered) av \(ticket.questionCount) svar"), .mist,
                        icon: { CategoryIcon(category: topic) }) { game.openTicket(ticket) }
            .accessibilityIdentifier("resume-set")
    }

    private var playerHeader: some View {
        HStack(spacing: Space.item) {
            Button { game.path.append(.profile) } label: {
                HStack(spacing: Space.item) {
                    ProfileAvatar(category: game.avatar, size: 48)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(player.name).font(.heading(22)).tracking(-0.4)
                            .lineLimit(1).minimumScaleFactor(0.75)
                        Text(game.progress.map { String(localized: "Nivå \(Collectibles.level($0.correct))") } ?? (game.signedIn ? String(localized: "Profil") : String(localized: "Gäst"))).font(.gameLabel(15))
                            .foregroundStyle(Color.muted)
                    }
                }
                .contentShape(Rectangle())
            }
            .accessibilityLabel(String(localized: "Din profil, \(player.name)")).accessibilityIdentifier("profile")
            Spacer(minLength: 0)
            Button { game.openFeature(.join(game.pendingCode)) } label: {
                Label("Duellkod", systemImage: "number").font(.gameLabel(15))
                    .padding(.horizontal, Space.row).frame(minHeight: 48)
                    .panel(.white, radius: 24)
            }
            .fixedSize(horizontal: true, vertical: false)
            .accessibilityLabel("Ange duellkod")
            .accessibilityHint(game.signedIn ? "" : String(localized: "Kräver konto"))
            .accessibilityIdentifier("enter-duel-code")
        }
    }

    @ViewBuilder private var duelList: some View {
        let pinned = firstTurn?.id
        let others = duels?.filter { $0.id != pinned }
        if pinned == nil || others?.isEmpty == false { remainingDuels(others) }
    }

    @ViewBuilder private func remainingDuels(_ duels: [Duel]?) -> some View {
        HStack {
            Text("Dina dueller").font(.sectionHeading)
            let turns = duels?.filter(\.mine).count ?? 0
            if turns > 0 {
                Spacer()
                Text(String(localized: "Din tur · \(turns)")).font(.gameLabel(14))
                    .padding(.horizontal, Space.item).padding(.vertical, Space.compact)
                    .background(Color.sea, in: Capsule()).pop(on: turns)
            }
        }
        if let duels {
            if duels.isEmpty {
                HStack(spacing: Space.item) {
                    GameIcon.code.art(32)
                    Text("Här ser du dina matcher när du utmanat en vän.").font(.gameCaption)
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

    @ViewBuilder private func modes(height: CGFloat, compact: Bool) -> some View {
        SoloMode(height: height * 0.46, accessory: game.accessory) { game.path.append(.pool) }
        let gap = compact ? Space.item : Space.section
        HStack(spacing: gap) {
            MultiplayerMode(sofa: true, height: height * 0.54, label: String(localized: "Värd eller gäst")) {
                game.showRoomMenu = true
            }.arrive(delay: 0.04)
            MultiplayerMode(sofa: false, height: height * 0.54,
                            label: !game.signedIn ? String(localized: "Logga in") : game.busy ? String(localized: "Skapar …") : String(localized: "Utmana"),
                            locked: !game.signedIn) {
                game.openFeature(.start)
            }.arrive(delay: 0.07)
        }
    }

    private func duelRow(_ duel: Duel) -> some View {
        HStack(spacing: Space.item) {
            Avatar(name: duel.opponent, color: duel.mine ? .sun : .mist)
            VStack(alignment: .leading, spacing: 3) {
                Text(duel.opponent ?? String(localized: "Bjud in en vän")).font(.gameLabel(18)).lineLimit(1)
                Text(duel.mine ? String(localized: "Din tur · rond \(duel.round + 1)") : duel.statusLine).font(.gameText(14)).foregroundStyle(duel.mine ? Color.accentPlum : .muted)
            }
            Spacer()
            Text(duel.score).font(.scoreNumber(22)).monospacedDigit()
            RowIndicator()
        }.padding(Space.row).panel()
    }
}

private struct SoloMode: View {
    let height: CGFloat
    let accessory: String?
    let action: () -> Void
    private let anchor = UnitPoint(x: 0.75, y: 0.5)

    var body: some View {
        GeometryReader { geo in
            let compact = geo.size.width < 326 || height < 175
            // The centre of the play button stays outside the owl's interactive frame.
            let side = min(height, geo.size.width * 0.47)
            Button(action: action) {
                VStack(alignment: .leading, spacing: Space.detail) {
                    Text("Mot alla").font(.heading(compact ? 30 : 36)).tracking(-0.75)
                        .minimumScaleFactor(0.58)
                    Text("10 frågor").font(.gameLabel(17))
                    HStack(spacing: Space.compact) {
                        Text("Spela").font(.heading(18))
                        Image(systemName: "arrow.up.right").font(.system(size: 17, weight: .semibold))
                    }
                    .foregroundStyle(.white)
                    .padding(.horizontal, Space.row).frame(height: 46)
                    .background(Color.ink, in: Capsule())
                    .padding(.top, compact ? Space.compact : Space.row)
                }
                .lineLimit(1).minimumScaleFactor(0.82)
                .padding(.leading, compact ? Space.row : Space.card)
                .frame(width: geo.size.width * 0.52, alignment: .leading)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .feature(.apricot, source: anchor)
            }
            .accessibilityLabel("Mot alla, 10 frågor")
            .accessibilityHint("Spela")
            .accessibilityIdentifier("pool")
            Owl(interactive: true, accessory: accessory).frame(width: side, height: side)
                .position(x: geo.size.width * anchor.x, y: geo.size.height * anchor.y)
        }
        .frame(height: height)
    }
}

private struct MultiplayerMode: View {
    let sofa: Bool
    let height: CGFloat
    let label: String
    var locked = false
    let action: () -> Void

    var body: some View {
        GeometryReader { geo in
            let compact = geo.size.width < 150
            let inset = compact ? Space.item : Space.row
            let side = min(geo.size.width - Space.row, height - 86)
            Button(action: action) {
                VStack(spacing: 0) {
                    ZStack {
                        Image(sofa ? "scene-sofa" : "scene-duel").resizable()
                            .frame(width: side, height: side)
                        // Keep the tiles staggered even when both illustrations shrink on a small phone.
                        (sofa ? GameIcon.sofa : .duel)
                            .art(side * (sofa ? 0.76 : 0.82), delay: sofa ? 1.65 : 3.35)
                            .offset(y: side * (sofa ? 0.07 : -0.02))
                    }.frame(maxHeight: .infinity).accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: Space.detail) {
                        Text(sofa ? String(localized: "Soffquiz") : String(localized: "Ny duell"))
                            .font(.heading(compact ? 23 : 26)).tracking(-0.55)
                        HStack(spacing: Space.detail) {
                            Text(label).font(.gameLabel(sofa ? (compact ? 14 : 15) : 16))
                                .minimumScaleFactor(sofa ? 0.75 : 0.8)
                            Spacer(minLength: 0)
                            Image(systemName: locked ? "lock.fill" : "arrow.up.right")
                                .font(.system(size: locked ? 14 : 16, weight: .semibold))
                        }
                    }
                    .lineLimit(1).minimumScaleFactor(0.8)
                    .padding(.horizontal, inset)
                }
                .padding(.top, Space.compact).padding(.bottom, inset)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .feature(sofa ? .rose : .sea, source: .center)
            }
            .accessibilityLabel(sofa ? String(localized: "Soffquiz, skapa eller gå med") : String(localized: "Ny duell, utmana en vän"))
            .accessibilityHint(locked ? String(localized: "Logga in för att utmana en vän") : label)
            .accessibilityIdentifier(sofa ? "host" : "challenge")
        }
        .frame(height: height)
    }
}

struct JoinView: View {
    @Environment(Game.self) private var game
    @State private var code: String
    @State private var invite: Invite?
    private var parsedCode: String? { Invite.parse(code, origin: game.api.origin) }
    init(code: String) { _code = State(initialValue: code) }

    var body: some View {
        Page(title: String(localized: "Gå med")) {
            FeatureHeading(title: invite.map { String(localized: "\($0.hostName) utmanar dig!") } ?? String(localized: "Har du en kod?"),
                           icon: invite == nil ? .code : .duel, color: .sea,
                           detail: invite == nil ? String(localized: "Skriv in de fem tecknen eller klistra in länken från din vän.") : nil)
            TextField("Duellkod", text: $code).field().textInputAutocapitalization(.characters)
                .autocorrectionDisabled().submitLabel(.go).onSubmit(lookup)
                .onChange(of: code) { invite = nil }
            if let invite {
                if invite.joinable || invite.yours {
                    Button {
                        game.perform {
                            guard game.signedIn else { throw Failure("account_required") }
                            if !invite.yours {
                                game.showDuel(try await game.api.post("invites/\(invite.code)/join"))
                            } else {
                                game.path = [.duel(invite.duelId)]
                            }
                        }
                    } label: { ActionLabel(game.busy ? String(localized: "Öppnar duellen …") : invite.yours ? String(localized: "Öppna duellen") : String(localized: "Anta utmaningen"), "arrow.right") }
                } else {
                    Text("Duellen är stängd.")
                }
            } else {
                Button(action: lookup) { ActionLabel(game.busy ? String(localized: "Söker …") : String(localized: "Hitta duellen"), "magnifyingglass") }
                    .disabled(parsedCode == nil)
            }
        }.onAppear { if parsedCode != nil { lookup() } }
    }

    private func lookup() {
        guard game.signedIn, let code = parsedCode else { return }
        game.perform { invite = try await game.api.get("invites/\(code)") }
    }
}
