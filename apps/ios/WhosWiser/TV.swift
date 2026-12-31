import SwiftUI
import CoreImage.CIFilterBuiltins

private extension RoomMove {
    func stillOpen(in room: Room) -> Bool {
        stillOpen(code: room.code, game: room.gameNumber, index: room.index,
                  canAnswer: room.phase == .question && room.choice == nil && room.you != nil &&
                      ((room.map != nil) == (pin != nil)),
                  canAdvance: (room.phase == .lobby || room.phase == .reveal) && !room.players.isEmpty)
    }
}

private enum LobbyAction: String { case cancel, rematch }

private struct Removal {
    let code: String
    let game: Int
    let name: String

    func isValid(in room: Room) -> Bool {
        room.code == code && room.gameNumber == game && name != room.you &&
            room.players.contains { $0.name == name }
    }
}

/// Shared question, feedback and recovery flow. Only a host may attach a
/// television, drive the game or use the signed-in room endpoints.
struct LiveRoom: View {
    var guest: RoomGuest? = nil
    var initial: Room? = nil
    private var hosting: Bool { guest == nil }
    @Environment(Game.self) private var game
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.scenePhase) private var phase
    @Environment(\.isSceneCaptured) private var captured
    @Environment(\.dismiss) private var dismiss
    @State private var room: Room?
    @State private var receipt: AnswerRuns.Receipt?
    @State private var pending: RoomMove?
    @State private var draftPin: RoomMap.Pin?
    @State private var recovery = RoomRecovery()
    @State private var needsRetry = false
    @State private var personalFeedback = UINotificationFeedbackGenerator()
    @State private var failed = false
    @StateObject private var cast = RoomCast()
    @State private var castSound = true
    @State private var qr: UIImage?
    @State private var socket: URLSessionWebSocketTask?
    @State private var reconnecting = false
    @State private var clock: RoomQuestionClock?
    @State private var started = false
    @State private var expired = false
    @State private var presenting = false
    @State private var displayOptions = false
    @State private var channel = TelevisionChannel()
    @State private var previousIdleSetting: Bool?
    private let television = Television.shared

    @State private var showVote = false
    @State private var showQuizzes = false
    @State private var quizSignIn = false
    @State private var showName = false
    @State private var preferredName: String?
    @State private var cancelTarget: Room?
    @State private var removal: Removal?
    @State private var leaveTarget: Room?
    @State private var leaving = false
    @State private var departure: String?

    private var external: Bool { hosting && television.connected && television.channel === channel }
    private var keepAwake: Bool {
        phase == .active && room != nil && (presenting || (external && !channel.paused))
    }

    private func maintainDisplay(_ active: Bool) {
        if active {
            if previousIdleSetting == nil { previousIdleSetting = UIApplication.shared.isIdleTimerDisabled }
            UIApplication.shared.isIdleTimerDisabled = true
        } else if let previousIdleSetting {
            UIApplication.shared.isIdleTimerDisabled = previousIdleSetting
            self.previousIdleSetting = nil
        }
    }

    private var activeCode: String? {
        guard phase == .active, !failed else { return nil }
        return room?.code
    }

    private var pick: RoomMove? { pending?.isAnswer == true ? pending : nil }
    private var advancing: Bool { pending != nil && pick == nil }

    private var deliverable: RoomMove? {
        guard let pending, activeCode == pending.code, !needsRetry,
              recovery.route(for: pending) != .wait else { return nil }
        return pending
    }

    private var phone: some View {
        // Keep the Cast sender and WebSocket independent of toolbar and board layout.
        ZStack {
            board
                .opacity(presenting ? 0 : 1)
                .accessibilityHidden(presenting)
                .allowsHitTesting(!presenting)
            if hosting, presenting, let room {
                SofaScreen(room: room, qr: qr, clock: clock, started: started, expired: expired,
                           reconnecting: reconnecting, advancing: advancing,
                           canAdvance: canAdvance(room), sending: pick != nil,
                           needsRetry: needsRetry, choose: { answer(room, choice: $0) }, retry: retry,
                           close: { presenting = false },
                           advance: { advance(room) }, restart: { returnToLobby(room, action: .rematch) },
                           cancel: { requestCancel(room) })
            }
        }
        .statusBarHidden(presenting)
        .persistentSystemOverlays(presenting ? .hidden : .automatic)
        .toolbar(.hidden, for: .navigationBar)
        .disabled(leaving)
        .alert("Lämna rummet?", isPresented: Binding(
            get: { leaveTarget != nil },
            set: { if !$0 { leaveTarget = nil } }
        ), presenting: leaveTarget) { previous in
            Button("Avbryt", role: .cancel) {}
            Button("Lämna rummet", role: .destructive) { leave(previous) }
        } message: { _ in
            Text("Du försvinner från poänglistan. Gå tillbaka till startsidan om du vill behålla din plats.")
        }
        .alert("Avbryt quizet?", isPresented: Binding(
            get: { cancelTarget != nil },
            set: { if !$0 { cancelTarget = nil } }
        ), presenting: cancelTarget) { previous in
            Button("Fortsätt spela", role: .cancel) {}
            Button("Avbryt quiz", role: .destructive) { returnToLobby(previous, action: .cancel) }
        } message: { _ in
            Text("Alla återgår till lobbyn och poängen nollställs. Spelarna behåller sina namn. Rumskoden och tv-anslutningen är kvar.")
        }
        .alert(String(localized: "Ta bort \(removal?.name ?? "")?"), isPresented: Binding(
            get: { removal != nil },
            set: { if !$0 { removal = nil } }
        ), presenting: removal) { target in
            Button("Avbryt", role: .cancel) {}
            Button("Ta bort", role: .destructive) { kick(target) }
        } message: { target in
            Text(String(localized: "\(target.name) lämnar rummet och försvinner från poänglistan."))
        }
        .sheet(isPresented: $displayOptions) { televisionOptions }
        .sheet(isPresented: $showQuizzes, onDismiss: {
            if quizSignIn {
                quizSignIn = false
                game.openFeature(.quizzes)
            }
        }) {
            if hosting, let room {
                RoomQuizzes(room: room, changed: { updated in
                    if updated.code == self.room?.code { apply(updated) }
                }, signIn: { quizSignIn = true; showQuizzes = false })
                .presentationDragIndicator(.visible)
            }
        }
        .sheet(isPresented: $showVote) {
            if let room, let voting = room.voting {
                RoomBallot(code: room.code, gameNumber: room.gameNumber, voting: voting,
                           guest: guest, onDeparture: handleDeparture) { updated in
                    if updated.code == self.room?.code { apply(updated) }
                }
            }
        }
        .sheet(isPresented: $showName) {
            if let room {
                PlayerNameForm(name: room.you ?? preferredName ?? game.player?.name ?? "", scope: .room(room) { updated in
                    if updated.code == self.room?.code { apply(updated) }
                })
            }
        }
        .onChange(of: room?.you) { if room?.you == nil { showVote = false } }
        .onChange(of: room?.voting == nil) { if room?.voting == nil { showVote = false } }
    }

    var body: some View {
        phone
            .task(id: room?.code) {
                guard hosting, game.api.castAvailable else { return }
                if let room { cast.attach(code: room.code, sound: castSound) }
                else { cast.detach() }
            }
            .onChange(of: castSound) {
                if hosting, game.api.castAvailable, let room { cast.update(code: room.code, sound: castSound) }
            }
            .onAppear {
                guard hosting else { return }
                channel.active = phase == .active
                channel.reconnecting = reconnecting
                television.show(channel)
                if let room { channel.publish(room, qr: qr, clock: clock, origin: game.api.origin) }
            }
            .onChange(of: external) {
                if external {
                    presenting = false
                    displayOptions = false
                }
            }
            .onChange(of: reconnecting) { channel.reconnecting = reconnecting }
            .onChange(of: keepAwake, initial: true) { maintainDisplay(keepAwake) }
            .onDisappear {
                pauseConnection()
                guard hosting else { return }
                television.end(channel)
                maintainDisplay(false)
                if !Settings.castID.isEmpty { cast.detach() }
            }
            .onChange(of: phase) {
                channel.active = phase == .active
                if phase != .active { pauseConnection() }
            }
            .task(id: phase == .active && !failed) {
                if phase == .active && room == nil && !failed { await load() }
            }
            .task(id: activeCode) {
                guard let code = activeCode else { return }
                await watch(code)
            }
            .task(id: activeCode != nil && room?.phase == .question ? clock : nil) {
                guard activeCode != nil, let clock, room?.phase == .question else { return }
                if clock.start > .now { try? await Task.sleep(until: clock.start, clock: .continuous) }
                guard !Task.isCancelled, self.clock == clock else { return }
                started = true
                try? await Task.sleep(until: clock.deadline, clock: .continuous)
                guard !Task.isCancelled, self.clock == clock else { return }
                expired = true
                // Only an open question promises another frame. An idle lobby
                // or scoreboard must not produce heartbeat traffic.
                try? await Task.sleep(for: .seconds(2))
                if !Task.isCancelled, self.clock == clock, room?.phase == .question {
                    socket?.cancel(with: .goingAway, reason: nil)
                }
            }
            .task(id: room?.phase) {
                if room?.phase != .lobby {
                    showVote = false
                    showName = false
                    showQuizzes = false
                }
            }
    }

    private func canAdvance(_ room: Room) -> Bool {
        hosting && !game.busy && !room.players.isEmpty && pending == nil &&
            (room.phase == .lobby || room.phase == .reveal)
    }

    @ViewBuilder private var board: some View {
        if let room, let question = room.question, let clock {
            if !presenting {
                playing(room, question, clock)
            }
        } else {
            Page(title: String(localized: "Soffquiz"), icon: room == nil ? nil : .sofa) {
                if let room {
                    controls(room)
                    if room.phase == .lobby {
                        if hosting {
                            Button { showQuizzes = true } label: { quizTile(room) }
                                .disabled(advancing).accessibilityIdentifier("room-select-quiz")
                            if room.quiz == nil, room.voting != nil, let available = room.mapAvailable {
                                mapSetting(room, available: available)
                            }
                            lobby(room)
                        } else {
                            guestLobby(room)
                            if room.quiz != nil { quizTile(room) }
                            else if room.maps == true { mapLabel(enabled: true).padding(Space.row).panel() }
                        }
                        if room.quiz == nil, let voting = room.voting { ballotSummary(room, voting) }
                    } else if room.phase == .finished {
                        RoomFinaleHeader(room: room)
                        ScorePodium(room: room)
                        RoomAwards(room: room)
                        if hosting {
                            Button { returnToLobby(room, action: .rematch) } label: { ActionLabel(String(localized: "Spela igen"), "arrow.clockwise") }
                                .accessibilityIdentifier("room-rematch")
                            if !room.players.isEmpty {
                                Text("Alla spelare stannar kvar i samma rum.")
                                    .font(.gameCaption).foregroundStyle(Color.muted)
                                    .frame(maxWidth: .infinity)
                            }
                        } else {
                            waiting(String(localized: "Stanna kvar om ni vill spela igen. Värden startar nästa omgång."))
                        }
                    }
                    if hosting || room.phase != .lobby { ranking(room) }
                    if hosting && room.phase == .finished {
                        Button { create() } label: {
                            Label("Skapa nytt rum", systemImage: "plus.circle").font(.gameLabel(17)).padding(12)
                        }.accessibilityIdentifier("room-new")
                    }
                } else if let departure {
                    FeatureHeading(title: departure, icon: .sofa, color: .rose)
                    Button { dismiss() } label: { ActionLabel(String(localized: "Till startsidan"), "house") }
                        .accessibilityIdentifier("guest-home")
                } else if !hosting {
                    ProgressView("Ansluter …")
                } else if !failed {
                    FeatureHeading(title: reconnecting ? String(localized: "Återansluter …") : String(localized: "Samla gänget"),
                                   icon: .sofa, color: .rose,
                                   detail: reconnecting ? String(localized: "Rummet öppnas automatiskt när du har kontakt igen.") :
                                    String(localized: "När rummet är klart kan vännerna skanna koden med mobilkameran och rösta på ämnen."))
                }
                if failed && hosting {
                    RetryView { failed = false }
                }
            }
        }
    }

    private func playing(_ room: Room, _ question: Question, _ clock: RoomQuestionClock) -> some View {
        VStack(spacing: 0) {
            controls(room).padding(.vertical, Space.compact)
            GeometryReader { geo in
                ScrollView {
                    VStack(alignment: .leading, spacing: Space.section) {
                        if let map = room.map {
                            RoomMapPlay(room: room, question: question, map: map, clock: clock,
                                        started: started, expired: expired, shared: captured,
                                        pending: pick != nil, retrying: needsRetry,
                                        draft: $draftPin, lock: { lockPin(room) }, retry: retry)
                                .frame(height: max(geo.size.width > 460 && geo.size.height < 450 ? 310 : 550,
                                                   geo.size.height - (room.phase == .reveal ? 98 : 4)))
                            if room.phase == .reveal {
                                mapResults(room)
                            }
                        } else { prompt(room, question, clock, size: geo.size) }
                        if started { ranking(room) }
                    }
                    .frame(width: geo.size.width).padding(.bottom, Space.bottom)
                }
                .scrollDisabled(!started)
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    if room.phase == .reveal {
                        AnswerActions {
                            if hosting { nextButton(room) }
                            else { waiting(String(localized: "Väntar på värden …")) }
                        }
                    }
                }
                .id(clock.start)
            }
        }
        .padding(.horizontal, Space.page).frame(maxWidth: Layout.pageLimit)
        .frame(maxWidth: .infinity).foregroundStyle(Color.ink).buttonStyle(Press())
        .background(LinearGradient.gameBackground.ignoresSafeArea())
        .pointFlight(captured || presenting ? nil : receipt)
    }

    private func roomCode(_ room: Room) -> some View {
        Text(String(localized: "Rum \(room.code)")).font(room.phase == .lobby ? .heading(18) : .topBarTitle)
            .lineLimit(1).minimumScaleFactor(0.75).textSelection(.enabled)
            .accessibilityValue(socket == nil ? String(localized: "Frånkopplad") : String(localized: "Ansluten"))
            .accessibilityIdentifier("room-code")
    }

    private func gameToolbar(_ room: Room) -> some View {
        HStack {
            if room.question != nil {
                Button { dismiss() } label: {
                    Image(systemName: "chevron.left").font(.system(size: 18, weight: .medium))
                        .frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22)
                }.accessibilityLabel("Tillbaka")
            }
            roomCode(room).layoutPriority(1)
            Spacer(minLength: 0)
            if !hosting {
                Button { leaveTarget = room } label: {
                    Label("Lämna", systemImage: "rectangle.portrait.and.arrow.right")
                        .font(.gameLabel(15)).padding(.horizontal, Space.item).frame(minHeight: Layout.target)
                        .panel(.white, radius: 22)
                }.accessibilityLabel("Lämna rummet").accessibilityIdentifier("room-leave")
            } else if room.phase == .question || room.phase == .reveal {
                Button { requestCancel(room) } label: {
                    ViewThatFits(in: .horizontal) {
                        Text("Avbryt quiz").font(.gameLabel(15)).fixedSize().padding(.horizontal, 10)
                        Image(systemName: "xmark.circle.fill").font(.system(size: 21, weight: .medium))
                    }.frame(minWidth: Layout.target, minHeight: Layout.target).panel(.white, radius: 22)
                }
                .accessibilityLabel("Avbryt quiz")
                .accessibilityIdentifier("room-cancel")
                .disabled(game.busy || advancing)
            }
            if hosting && game.api.castAvailable && !external {
                CastButton()
                    .frame(width: Layout.target, height: Layout.target)
                    .disabled(cast.state == .stopping)
            }
            if external {
                Button { displayOptions = true } label: {
                    Image(systemName: channel.paused ? "pause.fill" : "airplayvideo")
                        .font(.system(size: 19, weight: .medium))
                        .frame(width: Layout.target, height: Layout.target)
                        .panel(channel.paused ? .lavender : .sea, radius: 22)
                }.accessibilityLabel("Tv-visning").accessibilityIdentifier("external-settings")
            } else if hosting {
                fullscreenButton(iconOnly: true)
            }
        }
    }

    private func controls(_ room: Room) -> some View {
        VStack(spacing: Space.item) {
            if !hosting || room.phase != .lobby { gameToolbar(room) }
            if hosting && game.api.castAvailable && cast.state != .idle { connectedTV }
            if hosting && room.phase == .lobby {
                VStack(alignment: .leading, spacing: Space.compact) {
                    if game.api.isReview && !external {
                        Text("Vill du testa Google Cast? Logga ut från demokontot och spela som gäst.")
                            .font(.gameCaption).foregroundStyle(Color.muted)
                    }
                    if game.api.castAvailable && !external && cast.state == .idle {
                        HStack(spacing: 0) {
                            CastButton().frame(width: Layout.target, height: Layout.target)
                            Button {
                                cast.error = nil
                                Cast.chooseTV()
                            } label: {
                                Text("Välj tv med Google Cast").font(.gameLabel(17))
                                    .frame(maxWidth: .infinity, minHeight: Layout.target)
                                    .padding(.trailing, Layout.target)
                                    .contentShape(Rectangle())
                            }
                        }.foregroundStyle(Color.accentPlum).panel(.white, radius: 22)
                    }
                    if external {
                        Button { displayOptions = true } label: {
                            HStack(spacing: Space.item) {
                                Image(systemName: "airplayvideo").font(.title2)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(channel.paused ? String(localized: "Tv-visningen är pausad") : String(localized: "Egen vy på tv:n")).font(.gameLabel(17))
                                    Text(channel.paused ? String(localized: "Tryck för att hantera visningen") : String(localized: "Spela och styr quizet här"))
                                        .font(.gameText(14))
                                }
                                Spacer()
                                Image(systemName: "chevron.right")
                            }
                            .padding(Space.row).foregroundStyle(Color.ink)
                            .panel(channel.paused ? .lavender : .sea)
                        }.accessibilityIdentifier("external-settings")
                    } else {
                        HStack(spacing: Space.item) {
                            Button { displayOptions = true } label: {
                                Label("AirPlay", systemImage: "airplayvideo").font(.gameLabel(17))
                                    .frame(maxWidth: .infinity, minHeight: Layout.target)
                                    .panel(.white, radius: 22)
                            }.accessibilityIdentifier("airplay-help")
                            fullscreenButton(iconOnly: false)
                        }.foregroundStyle(Color.accentPlum)
                    }
                    participation(room)
                    if captured && !external && room.you != nil {
                        Text("Hela skärmen delas. Välj Helskärm för att dölja ditt svar.")
                            .font(.gameText(14)).foregroundStyle(Color.muted)
                    }
                }
            }
            if reconnecting {
                Label("Återansluter till rummet …", systemImage: "wifi.exclamationmark").font(.gameText(13))
            }
            if let error = cast.error { Text(error) }
        }
    }

    private func participation(_ room: Room) -> some View {
        HStack(spacing: Space.item) {
            VStack(alignment: .leading, spacing: Space.detail) {
                Text("Jag spelar också").font(.heading(18)).lineLimit(1).minimumScaleFactor(0.85)
                Text(verbatim: room.you ?? String(localized: "Du leder bara quizet"))
                    .accessibilityLabel(room.you.map { String(localized: "Ditt namn är \($0)") } ?? String(localized: "Du leder bara quizet"))
                    .font(.gameCaption).foregroundStyle(Color.muted).lineLimit(2)
            }.frame(maxWidth: .infinity, alignment: .leading)
            if room.you != nil {
                Button { showName = true } label: {
                    ViewThatFits(in: .horizontal) {
                        Text("Byt namn").font(.gameLabel(16)).fixedSize()
                        Image(systemName: "pencil").font(.system(size: 18, weight: .medium))
                    }
                    .frame(minWidth: Layout.target, minHeight: Layout.target)
                    .foregroundStyle(Color.accentPlum).contentShape(Rectangle())
                }
                .accessibilityLabel("Byt namn").accessibilityIdentifier("room-edit-name")
            }
            Toggle("Jag spelar också", isOn: Binding(get: { room.you != nil }, set: { participate($0, in: room) }))
                .labelsHidden().tint(.accentPlum).accessibilityIdentifier("room-participate")
        }
        .padding(.horizontal, Space.detail).padding(.top, Space.compact)
        .disabled(game.busy || advancing)
    }

    private func fullscreenButton(iconOnly: Bool) -> some View {
        Button { presenting = true } label: {
            if iconOnly {
                Image(systemName: "arrow.up.left.and.arrow.down.right").font(.system(size: 17, weight: .medium))
                    .frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22)
            } else {
                Label("Helskärm", systemImage: "arrow.up.left.and.arrow.down.right")
                    .font(.gameLabel(17)).frame(maxWidth: .infinity, minHeight: Layout.target)
                    .panel(.white, radius: 22)
            }
        }.accessibilityLabel("Visa i helskärm").accessibilityIdentifier("present-room")
    }

    private var televisionOptions: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.section) {
                HStack {
                    Image(systemName: "airplayvideo").font(.title2).foregroundStyle(Color.accentPlum)
                    Text(external ? String(localized: "Tv-visning") : "AirPlay").font(.pageHeading)
                    Spacer()
                    Button { displayOptions = false } label: {
                        Image(systemName: "xmark").frame(width: Layout.target, height: Layout.target)
                            .panel(.white, radius: 22)
                    }.accessibilityLabel("Stäng").accessibilityIdentifier("airplay-close")
                }
                if external {
                    Text("På tv:n ser ni frågorna och poängen. Alla svar visas när frågan stängs.")
                    @Bindable var settings = channel
                    Toggle(isOn: $settings.soundEnabled) {
                        Label("Tv-ljud", systemImage: channel.soundEnabled ? "speaker.wave.2.fill" : "speaker.slash.fill")
                            .font(.gameLabel(17))
                    }.tint(.accentPlum).accessibilityIdentifier("external-sound")
                    Button {
                        channel.paused.toggle()
                        displayOptions = false
                    } label: {
                        ActionLabel(channel.paused ? String(localized: "Visa quizet på tv:n") : String(localized: "Pausa tv-visningen"),
                                    channel.paused ? "play.fill" : "pause.fill")
                    }.accessibilityIdentifier("external-pause")
                    Text("Quizet fortsätter under pausen. Avsluta AirPlay under Skärmdubblering i Kontrollcenter eller koppla ur kabeln.")
                        .font(.gameCaption).foregroundStyle(Color.muted)
                } else {
                    Text("Visa quizet på tv:n och spela samtidigt på mobilen.").font(.gameLabel(19))
                    Label("Anslut mobilen och tv:n till samma wifi.", systemImage: "wifi")
                    Label("Öppna Kontrollcenter, tryck på Skärmdubblering och välj din tv.", systemImage: "rectangle.on.rectangle")
                    Label("Gå tillbaka hit. När du ser ”Egen vy på tv:n” kan du spela direkt på mobilen.", systemImage: "iphone")
                    Text("Du kan också ansluta med HDMI. Om tv:n visar mobilens skärm kan du välja Helskärm och vrida mobilen.")
                        .font(.gameCaption).foregroundStyle(Color.muted)
                }
            }
            .foregroundStyle(Color.ink).font(.gameBody)
            .frame(maxWidth: Layout.pageLimit, alignment: .leading)
            .padding(Space.page)
        }
        .background(LinearGradient.gameBackground.ignoresSafeArea())
        .presentationDetents([.height(430), .large])
        .presentationDragIndicator(.visible)
    }

    private var connectedTV: some View {
        HStack(spacing: 10) {
            if room?.phase == .lobby && !external && game.api.castAvailable {
                CastButton().frame(width: Layout.target, height: Layout.target)
            }
            Button(action: cast.stop) {
                Label(cast.state == .stopping ? String(localized: "Stoppar cast …") : String(localized: "Stoppa cast"), systemImage: "stop.circle.fill")
                    .font(.gameLabel(17)).frame(maxWidth: .infinity, minHeight: Layout.target)
                    .panel(.coral, radius: 16)
            }.accessibilityIdentifier("cast-stop")
            Button {
                cast.error = nil
                castSound.toggle()
            } label: {
                Image(systemName: castSound ? "speaker.wave.2.fill" : "speaker.slash.fill")
                    .font(.system(size: 18, weight: .medium)).frame(width: 48, height: 44)
                    .panel(.mist, radius: 16)
            }
            .accessibilityLabel(castSound ? String(localized: "Stäng av tv-ljud") : String(localized: "Slå på tv-ljud"))
            .accessibilityIdentifier("cast-sound")
        }.disabled(cast.state == .stopping)
    }

    private func mapLabel(enabled: Bool, waiting: String? = nil) -> some View {
        HStack(spacing: Space.item) {
            CategoryIcon(category: "Geografi", size: 42)
            VStack(alignment: .leading, spacing: Space.detail) {
                Text("Kartfrågor").font(.heading(18))
                Text(verbatim: waiting ?? String(localized: "Peka ut platser i Sverige och världen."))
                    .font(.gameCaption).foregroundStyle(waiting == nil ? Color.muted : .accentPlum)
                    .fixedSize(horizontal: false, vertical: true)
            }.frame(maxWidth: .infinity, alignment: .leading)
            Label(enabled ? String(localized: "På") : String(localized: "Av"),
                  systemImage: enabled ? "checkmark.circle.fill" : "circle")
                .font(.gameLabel(15)).fixedSize()
                .foregroundStyle(enabled ? Color.white : .muted)
                .padding(.horizontal, Space.compact).padding(.vertical, Space.detail)
                .background(enabled ? Color.accentPlum : .mist, in: Capsule())
        }
    }

    private func mapSetting(_ lobby: Room, available: Bool) -> some View {
        let waiting = lobby.mapWaitMessage()
        return Toggle(isOn: Binding(get: { lobby.maps == true }, set: { enabled in
            guard !advancing, available || !enabled else { return }
            game.perform {
                let updated: Room = try await game.api.post("rooms/\(lobby.code)/maps",
                                                            ["game": lobby.gameNumber, "enabled": enabled])
                if updated.code == room?.code { apply(updated) }
            }
        })) {
            VStack(alignment: .leading, spacing: Space.compact) {
                mapLabel(enabled: lobby.maps == true, waiting: waiting)
                if waiting != nil {
                    Text("Be spelarna uppdatera appen och öppna rummet igen. De kan också lämna rummet och skanna QR-koden med mobilkameran för att spela i webbläsaren.")
                        .font(.gameCaption).foregroundStyle(Color.muted).fixedSize(horizontal: false, vertical: true)
                }
            }
            .multilineTextAlignment(.leading).padding(Space.row)
            .panel(edge: lobby.maps == true ? .accentPlum : nil)
        }
        .toggleStyle(.button)
        .disabled(game.busy || advancing || (!available && lobby.maps != true))
        .accessibilityIdentifier("room-maps")
    }

    private func mapResults(_ room: Room) -> some View {
        let guesses = room.revealedGuesses
        return VStack(alignment: .leading, spacing: Space.compact) {
            if !captured {
                AnswerDetails(elapsed: room.answerTime, explanation: nil, prefix: "room")
            }
            if !guesses.isEmpty {
                Text("Närmast först").font(.sectionHeading).accessibilityAddTraits(.isHeader)
                ForEach(guesses.indices, id: \.self) { i in
                    MapGuessRow(index: i, guess: guesses[i], mine: !captured && room.you == guesses[i].name)
                }
            }
        }
    }

    private func quizTile(_ room: Room) -> some View {
        HStack(spacing: Space.item) {
            QuizSymbol(kind: room.quiz?.kind)
            VStack(alignment: .leading, spacing: Space.detail) {
                Text(verbatim: room.quiz?.title ?? String(localized: "Välj quiz")).font(.heading(19))
                Text(room.quiz != nil ? room.questionCount : String(localized: "Röstning, Året 2026 eller egna frågor"))
                    .font(.gameCaption).foregroundStyle(Color.muted)
            }.multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            if hosting { RowIndicator() }
        }
        .padding(.horizontal, Space.row).padding(.vertical, Space.item).panel()
    }

    private func lobby(_ room: Room) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: Space.row) {
                invitation(room).frame(minWidth: 128, idealWidth: 128, maxWidth: .infinity, alignment: .leading)
                if let qr { RoomQR(image: qr, code: room.code, side: 156) }
            }
            VStack(spacing: Space.card) {
                invitation(room, centered: true)
                if let qr { RoomQR(image: qr, code: room.code, side: 180) }
            }.frame(maxWidth: .infinity)
        }
        .padding(Space.row)
        .feature(.rose, source: UnitPoint(x: 0.72, y: 0.5))
    }

    // Guest sockets only receive changes of phase, departures and private
    // acknowledgements. Show the guest's own ballot instead of a stale tally.
    @ViewBuilder private func guestLobby(_ room: Room) -> some View {
        FeatureHeading(title: String(localized: "Du är med, \(room.you ?? "")!"), icon: .friends, color: .sea,
                       detail: String(localized: "Frågorna dyker upp här när värden startar quizet."))
        waiting(String(localized: "Väntar på värden …"))
    }

    private func waiting(_ message: String) -> some View {
        Label(message, systemImage: "hourglass").font(.gameLabel(16)).foregroundStyle(Color.accentPlum)
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, minHeight: Layout.target)
            .accessibilityIdentifier("guest-waiting")
    }

    private func guestVote(_ voting: Room.Voting) -> String {
        guard let mine = voting.mine else { return String(localized: "Välj antal frågor, ämnen eller båda.") }
        var choices = mine.categories.map { CategoryArtwork.label(for: $0) }
        if let count = mine.count {
            choices.insert(count == 1 ? String(localized: "1 fråga") : String(localized: "\(count) frågor"), at: 0)
        }
        return choices.joined(separator: " · ")
    }

    private func invitation(_ room: Room, centered: Bool = false) -> some View {
        VStack(alignment: centered ? .center : .leading, spacing: Space.compact) {
            Text("Samla gänget!").font(.sectionHeading).lineLimit(1).minimumScaleFactor(0.78)
                .accessibilityAddTraits(.isHeader)
            Text("Skanna eller ange koden i appen.").font(.gameCaption)
            roomCode(room)
            ShareLink(item: game.api.guest(room.code)) {
                Label("Dela länk", systemImage: "square.and.arrow.up").font(.gameLabel(15))
                    .padding(.horizontal, Space.item).padding(.vertical, Space.compact)
                    .background(.white, in: Capsule())
                    .frame(minHeight: Layout.target)
            }
        }
        .multilineTextAlignment(centered ? .center : .leading)
        .foregroundStyle(Color.ink)
    }

    private func ballotSummary(_ room: Room, _ voting: Room.Voting) -> some View {
        HStack(spacing: Space.item) {
            VStack(alignment: .leading, spacing: Space.compact) {
                if hosting {
                    Text(String(localized: "\(room.questionCount) · \(voting.voters) har röstat"))
                        .font(.heading(18)).accessibilityIdentifier("room-voting-result")
                    HStack(spacing: Space.compact) {
                        CategoryIcon(category: voting.leaders.first?.category, size: 24).pop(on: voting.voters)
                        Text(voting.summary).font(.gameCaption).foregroundStyle(Color.muted)
                    }
                } else {
                    Text(voting.mine == nil ? String(localized: "Din röst") : String(localized: "Din röst är sparad"))
                        .font(.heading(18)).accessibilityIdentifier("room-voting-result")
                    Text(guestVote(voting)).font(.gameCaption).foregroundStyle(Color.muted)
                }
            }
            Spacer(minLength: 0)
            if room.you != nil {
                Button { showVote = true } label: {
                    Text(voting.mine == nil ? String(localized: "Rösta") : String(localized: "Ändra")).font(.gameLabel(16))
                        .padding(.horizontal, Space.row).frame(height: Layout.target)
                        .foregroundStyle(Color.accentPlum).panel(.mist, radius: 22)
                }.fixedSize().accessibilityIdentifier("room-vote")
            }
        }.padding(Space.row).panel()
    }

    private func nextButton(_ room: Room) -> some View {
        Button { advance(room) } label: {
            ActionLabel(room.advanceTitle(pending: advancing), advancing ? "hourglass" : room.phase == .lobby ? "play.fill" : "arrow.right")
        }.disabled(!canAdvance(room))
            .accessibilityIdentifier("room-next")
    }

    @ViewBuilder private func ranking(_ room: Room) -> some View {
        if room.phase == .lobby || room.phase == .reveal {
            if hosting && room.phase == .lobby { nextButton(room) }
            if room.phase == .reveal {
                RoomFact(room: room, showExplanation: room.map != nil || captured || presenting)
            }
            let missed = room.names(for: nil)
            if !missed.isEmpty {
                VStack(alignment: .leading, spacing: 5) {
                    Label("Inget svar", systemImage: "timer").font(.gameCaption).foregroundStyle(Color.muted)
                    VoterNames(names: missed, you: captured || presenting ? nil : room.you)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityElement(children: .combine)
                .accessibilityIdentifier("room-missed")
            }
            if room.phase == .lobby && Settings.isLoopback {
                Text("Lokal testserver. Andra enheter behöver en delad serveradress.")
                    .font(.gameText(13)).foregroundStyle(Color.muted)
            }
        }
        if room.phase != .finished {
            Text(room.phase == .lobby ? String(localized: "Spelare (\(room.players.count))") : String(localized: "Poängställning"))
                .font(.sectionHeading).accessibilityAddTraits(.isHeader)
        }
        ForEach(room.players.indices, id: \.self) { i in
            let guest = room.players[i]
            let rank = room.phase == .finished ? room.rank(at: i) : nil
            let mine = room.phase == .finished && guest.name == room.you
            HStack(spacing: 10) {
                if let rank {
                    Text("\(rank)").font(.scoreNumber(18))
                        .frame(width: 38, height: 38)
                        .background(rank == 1 ? Color.sun : .mist, in: Circle())
                        .accessibilityLabel(String(localized: "Plats \(rank)"))
                } else {
                    Avatar(name: guest.name, color: .roomPlayer(guest.name))
                }
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: Space.compact) {
                        Text(guest.name).font(rank == 1 || mine ? .heading(18) : .gameLabel(18))
                            .lineLimit(2).minimumScaleFactor(0.82)
                        if guest.name == room.you {
                            Text("Du").font(.gameLabel(13)).padding(.vertical, 4).padding(.horizontal, 9)
                                .foregroundStyle(mine ? Color.white : .ink)
                                .background(mine ? Color.accentPlum : .mist, in: Capsule())
                        }
                        Spacer(minLength: 0)
                        if room.phase != .lobby { Text(String(localized: "\(guest.score) p")).fixedSize().pop(on: guest.score) }
                        if hosting && guest.name != room.you {
                            Button {
                                removal = Removal(code: room.code, game: room.gameNumber, name: guest.name)
                            } label: {
                                Text("Ta bort").font(.gameLabel(14)).fixedSize()
                                    .padding(.horizontal, 10).frame(height: 32)
                                    .background(Color.coral.opacity(0.24), in: Capsule())
                                    .frame(height: Layout.target).contentShape(Rectangle())
                            }
                            .accessibilityLabel(String(localized: "Ta bort \(guest.name)"))
                            .accessibilityIdentifier("room-kick-\(guest.name)")
                            .disabled(game.busy || advancing)
                        }
                    }
                    if room.phase == .reveal {
                        HStack(spacing: 7) {
                            if let mark = room.mark(for: guest) {
                                MarkView(value: mark)
                            } else { Image(systemName: "timer").foregroundStyle(Color.muted) }
                            Text(room.answerText(for: guest)).font(.gameCaption)
                        }
                    }
                }
            }.font(.gameLabel(18))
                .padding(.horizontal, Space.row)
                .padding(.vertical, rank == nil ? Space.row : Space.item)
                .panel(rank == 1 ? .butter : .white, edge: mine ? .lavender : nil)
        }
        if room.players.isEmpty {
            Text(room.phase == .finished ? String(localized: "Inga spelare kvar i rummet.") : String(localized: "Väntar på första spelaren …"))
                .foregroundStyle(Color.muted)
        }
    }

    private func prompt(_ room: Room, _ question: Question, _ clock: RoomQuestionClock, size: CGSize) -> some View {
        let wide = size.height < 450 && size.width >= 460
        let compact = size.height < 600
        let spacing = compact ? Space.compact : Space.item
        let inset = compact ? Space.item : Space.row
        let content = CGSize(width: size.width - 2 * inset, height: size.height)
        let title = TopicHeading(question, content: content, compact: wide, size: compact ? 0.92 : 1)
        let font: CGFloat = compact || question.question.count > 85 ? 22 : 24
        let showDetails = started && !captured && !presenting && (room.phase == .reveal ||
            (room.you != nil && room.choice != nil && room.yourAnswerCorrect != nil))
        return VStack(spacing: spacing) {
            HStack {
                if hosting || room.phase == .reveal {
                    Label("\(room.answered)/\(room.players.count)", systemImage: "person.2.fill")
                        .accessibilityLabel(String(localized: "\(room.answered) av \(room.players.count) svar"))
                        .font(.gameLabel(15)).foregroundStyle(Color.accentPlum)
                        .lineLimit(1).minimumScaleFactor(0.76).pop(on: room.answered)
                }
                Spacer()
                RoomTime(room: room, clock: clock, size: compact ? 40 : 46)
            }
            .overlay { QuestionCounter(index: room.index, total: room.total, scale: compact ? 0.9 : 1, room: true) }
            TopicTimeline(start: clock.start, started: started) { motion in
                VStack(spacing: spacing) {
                    VStack(alignment: .leading, spacing: wide ? Space.detail : spacing) {
                        title.view(motion)
                        Text(question.question).font(.questionText(font)).lineSpacing(compact ? 1 : 2)
                            .accessibilityIdentifier("question-text")
                            .multilineTextAlignment(.leading)
                            .lineLimit(wide ? 3 : 6).minimumScaleFactor(0.72)
                            .frame(maxWidth: .infinity, maxHeight: wide ? 59 : compact ? 120 : 170, alignment: .leading)
                            .topicEntrance(motion.question).accessibilityHidden(!started)
                        if showDetails {
                            AnswerDetails(elapsed: room.answerTime, explanation: room.details?.explanation, prefix: "room")
                        }
                    }
                    .padding(.horizontal, inset).padding(.vertical, wide ? Space.compact : inset)
                    .frame(width: size.width).questionPanel(motion)
                    VStack(spacing: spacing) {
                        ForEach(0..<(wide ? 2 : 4), id: \.self) { row in
                            HStack(spacing: spacing) {
                                ForEach(0..<(wide ? 2 : 1), id: \.self) { col in
                                    let i = wide ? row * 2 + col : row
                                    answerCard(room, question.options[i], i, compact: compact)
                                        .topicEntrance(motion.answer(i))
                                }
                            }
                        }
                    }.accessibilityHidden(!started)
                }
                .animation(reduced || !showDetails ? nil : .easeOut(duration: 0.17), value: showDetails)
            }
            if started, let name = room.you {
                HStack(spacing: 9) {
                    Avatar(name: name, color: .roomPlayer(name), size: 32)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(name).font(.gameLabel(16)).lineLimit(1)
                        Text(String(localized: "\(room.myScore) poäng")).font(.gameText(14)).foregroundStyle(Color.muted).pop(on: room.myScore)
                    }
                    Spacer()
                    feedback(room)
                }.frame(minHeight: 44).padding(.top, 5)
            }
            if room.phase == .question && room.choice != nil && !captured && !presenting {
                RoomFact(room: room, showExplanation: false)
            }
        }
    }

    private func answerCard(_ room: Room, _ title: String, _ index: Int, compact: Bool) -> some View {
        let shared = captured || presenting
        let mine = (room.choice ?? pick?.choice) == index && (!shared || room.phase == .reveal)
        let correct = (room.phase == .reveal && room.correctChoice == index) || (mine && room.yourAnswerCorrect == true)
        let wrong = mine && (room.yourAnswerCorrect == false || (room.phase == .reveal && !correct))
        let mark: Mark? = correct ? .right : wrong ? .wrong : nil
        let pending = mine && mark == nil
        let names = room.names(for: index)
        return Button { answer(room, choice: index) } label: {
            HStack(spacing: Space.item) {
                AnswerKey(index: index, mark: mark, size: 32,
                          celebrate: mine && correct && !shared)
                    .pointSource(mine && correct && !shared)
                VStack(alignment: .leading, spacing: 4) {
                    Text(title).font(.answerText(compact ? 17 : 18))
                    if !names.isEmpty {
                        VoterNames(names: names, you: shared ? nil : room.you, colored: mark != nil || pending)
                    }
                }
                .multilineTextAlignment(.leading).lineLimit(nil)
                .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                if room.phase != .reveal {
                    Image(systemName: "person.fill").accessibilityLabel("Ditt svar")
                        .opacity(mine ? 1 : 0).accessibilityHidden(!mine)
                }
            }.padding(.horizontal, compact ? Space.item : Space.row).padding(.vertical, 6)
                // Leave room for one line of names without moving the next answer on reveal.
                .frame(maxWidth: .infinity, minHeight: compact ? 56 : 64).answerPanel(mark)
        }
        .buttonStyle(AnswerPress(shared: shared, pending: pending))
        .disabled(!started || expired || room.you == nil || room.phase != .question || room.choice != nil || pick != nil)
        .accessibilityIdentifier("room-answer-\(index)")
        .accessibilityValue(correct ? String(localized: "Rätt svar") : wrong ? String(localized: "Fel svar") : mine ? String(localized: "Valt") : "")
    }

    @ViewBuilder private func feedback(_ room: Room) -> some View {
        if needsRetry && !expired {
            Button(action: retry) {
                Label("Skicka igen", systemImage: "arrow.clockwise")
                    .padding(.horizontal, Space.item).frame(minHeight: Layout.target).foregroundStyle(Color.white).panel(.ink, radius: 22)
            }
        } else if let correct = room.yourAnswerCorrect,
                  room.phase == .reveal || (!captured && !presenting) {
            let verdict: Mark = correct ? .right : .wrong
            Text(correct ? String(localized: "Rätt! +1 poäng") : String(localized: "Fel svar")).font(.heading(16))
                .lineLimit(1).minimumScaleFactor(0.8).accessibilityIdentifier("room-verdict")
                .verdictBadge(verdict, streak: captured || presenting ? 0 : receipt?.count ?? 0)
                .layoutPriority(1)
        } else {
            Text(room.choice != nil ? String(localized: "Svar låst") : room.phase == .reveal || expired ? String(localized: "Tiden är ute") :
                    pick != nil ? String(localized: "Svar valt") : String(localized: "Välj ett svar"))
                .font(.gameLabel(16)).foregroundStyle(Color.accentPlum)
                .pop(on: (captured || presenting) && (pick != nil || room.choice != nil))
        }
    }

    private func apply(_ value: Room) {
        if let guest {
            guard departure == nil, game.guestRoom?.seat == guest, value.code == guest.code else { return }
            guard value.you != nil else { expire(); return }
        }
        // A rematch resets the question index, but old HTTP replies may still be in flight.
        if let room, room.code == value.code {
            guard value.gameNumber >= room.gameNumber else { return }
            if value.gameNumber == room.gameNumber {
                if value.index < room.index || (value.index == room.index && value.serverNow < room.serverNow) { return }
                if value.index == room.index && room.phase == .reveal && value.phase == .question { return }
            } else {
                showVote = false
                leaveTarget = nil
                if let guest { game.roomSeats?.update(guest, .joined) }
            }
        }
        if let correct = value.yourAnswerCorrect, let choice = value.choice, value.question != nil {
            let mine = pending?.choice == choice && pending?.code == value.code &&
                pending?.game == value.gameNumber && pending?.index == value.index
            receipt = game.answerRuns.record("room/\(value.code)/\(value.gameNumber)", round: 0,
                                             index: value.index, correct: correct,
                                             submitted: mine && !captured && !presenting)
        } else {
            receipt = nil
        }
        if let move = pending, !move.stillOpen(in: value) {
            if move.isAnswer, value.code == move.code, value.gameNumber == move.game, value.index == move.index,
               let correct = value.yourAnswerCorrect, !captured && !presenting {
                personalFeedback.notificationOccurred(correct ? .success : .error)
            }
            recovery.cancelDelivery()
            pending = nil
            needsRetry = false
        }
        if hosting && value.code != room?.code {
            pauseConnection()
            reconnecting = false
            cast.error = nil
            preferredName = nil
            let filter = CIFilter.qrCodeGenerator()
            filter.message = Data(game.api.guest(value.code).absoluteString.utf8)
            filter.correctionLevel = "M"
            if let output = filter.outputImage, let image = CIContext().createCGImage(output, from: output.extent) {
                qr = UIImage(cgImage: image)
            }
        }
        if let name = value.you { preferredName = name }
        if let question = value.question {
            let now = ContinuousClock.now
            let sample = RoomQuestionClock(code: value.code, game: value.gameNumber, index: value.index,
                                           startsAt: question.startsAt, serverNow: question.serverNow,
                                           limitMs: question.timeLimitMs, previous: clock, now: now)
            clock = sample
            started = value.phase == .reveal || now >= sample.start
            expired = value.phase == .reveal || now >= sample.deadline
        } else {
            clock = nil
            started = false
            expired = false
        }
        if hosting && (value.code != room?.code || value.gameNumber != room?.gameNumber) {
            UserDefaults.standard.set(value.code, forKey: game.roomKey)
        }
        if let target = cancelTarget, value.code != target.code || value.gameNumber != target.gameNumber ||
            value.phase == .lobby || value.phase == .finished { cancelTarget = nil }
        if let target = removal, !target.isValid(in: value) { removal = nil }
        if value.code != room?.code || value.gameNumber != room?.gameNumber || value.index != room?.index || value.phase != .question {
            draftPin = nil
        }
        room = value
        if hosting { channel.publish(value, qr: qr, clock: clock, origin: game.api.origin) }
        failed = false
    }

    private func leave(_ previous: Room) {
        guard let guest, previous.gameNumber == room?.gameNumber, !leaving else { return }
        leaving = true
        Task {
            defer { leaving = false }
            do {
                _ = try await guest.send(.leave(game: previous.gameNumber))
                finishGuest(.left)
            } catch {
                guard game.guestRoom?.seat == guest, departure == nil, !handleDeparture(error) else { return }
                // A concurrent rematch must never turn a stale leave into a new one.
                if let latest = try? await guest.send(.snapshot) { apply(latest) }
                if game.guestRoom?.seat == guest, departure == nil {
                    game.error = String(localized: "Kunde inte lämna rummet. Försök igen.")
                }
            }
        }
    }

    private func finishGuest(_ status: RoomSeats.Status, _ message: String? = nil) {
        guard let guest, game.guestRoom?.seat == guest, departure == nil else { return }
        game.roomSeats?.update(guest, status)
        pauseConnection()
        leaveTarget = nil
        showVote = false
        pending = nil
        room = nil
        clock = nil
        failed = true
        departure = message
        if message == nil { game.path = [] }
    }

    private func handleDeparture(_ error: Error) -> Bool {
        guard !hosting else { return false }
        switch (error as? Failure)?.code {
        case "not_found": expire()
        case "guest_removed", "unauthorized":
            finishGuest(.removed, String(localized: "Du är inte längre med i rummet."))
        default: return false
        }
        return true
    }

    private func expire() {
        guard hosting else {
            finishGuest(.left, String(localized: "Rummet har stängts."))
            return
        }
        UserDefaults.standard.removeObject(forKey: game.roomKey)
        room = nil
        channel.clear()
        clock = nil
        pauseConnection()
        cancelTarget = nil
        removal = nil
        pending = nil
        needsRetry = false
        presenting = false
        failed = true
        reconnecting = false
    }

    private func load() async {
        if let guest {
            guard let initial, guest.code == initial.code else { expire(); return }
            receiveSnapshot(initial, socket: false)
            return
        }
        guard let code = UserDefaults.standard.string(forKey: game.roomKey) else {
            failed = false
            create()
            return
        }
        failed = false
        var failures = 0
        while !Task.isCancelled && room == nil {
            do {
                let update = try await game.api.roomSnapshot(code)
                guard !Task.isCancelled, room == nil else { return }
                guard update.code == code else { expire(); return }
                receiveSnapshot(update, socket: false)
                return
            } catch {
                guard !Task.isCancelled, room == nil else { return }
                if (error as? Failure)?.code == "not_found" { expire(); return }
                guard isTransient(error) else {
                    if (error as? Failure)?.code == "unauthorized" { game.handle(error) }
                    failed = true
                    reconnecting = false
                    return
                }
                reconnecting = true
                try? await Task.sleep(for: RoomRecovery.delay(after: failures))
                failures += 1
            }
        }
    }

    private func create() {
        guard hosting else { return }
        game.perform {
            do {
                let created: Room = try await game.api.post("rooms", ["play": true])
                apply(created)
            } catch { failed = room == nil; throw error }
        }
    }

    private func kick(_ target: Removal) {
        guard hosting, let current = room, target.isValid(in: current), !advancing else { return }
        game.perform {
            let path = "rooms/\(target.code)"
            do {
                let updated: Room = try await game.api.post("\(path)/kick", ["game": target.game, "name": target.name])
                if updated.code == room?.code { apply(updated) }
            } catch {
                // A guest may leave between confirmation and the server processing the kick.
                guard let current = room, target.isValid(in: current) else { return }
                if (error as? Failure)?.code == "not_found",
                   let latest: Room = try? await game.api.get(path),
                   latest.code == room?.code, !target.isValid(in: latest) {
                    apply(latest)
                    return
                }
                throw error
            }
        }
    }

    private func requestCancel(_ previous: Room) {
        guard !game.busy, !advancing, previous.code == room?.code,
              previous.gameNumber == room?.gameNumber, room?.phase == .question || room?.phase == .reveal else { return }
        cancelTarget = previous
    }

    private func returnToLobby(_ previous: Room, action: LobbyAction) {
        guard hosting, let current = room, previous.code == current.code, previous.gameNumber == current.gameNumber,
              !advancing else { return }
        switch action {
        case .cancel: guard current.phase == .question || current.phase == .reveal else { return }
        case .rematch: guard current.phase == .finished else { return }
        }
        game.perform {
            let path = "rooms/\(previous.code)"
            do {
                let updated: Room = try await game.api.post("\(path)/\(action.rawValue)", ["game": previous.gameNumber])
                if updated.code == room?.code { apply(updated) }
            } catch {
                // A lost response must not create another game or discard a newer socket update.
                if let latest: Room = try? await game.api.get(path),
                   latest.code == room?.code, latest.gameNumber > previous.gameNumber {
                    apply(latest)
                } else {
                    if (error as? Failure)?.code == "not_found" { expire() }
                    throw error
                }
            }
        }
    }

    private func isTransient(_ error: Error) -> Bool {
        error is URLError || (error as? Failure)?.code == "network"
    }

    private func pauseConnection() {
        recovery.suspend()
        socket?.cancel(with: .goingAway, reason: nil)
        socket = nil
        // A normal foreground transition should not shift the board.
        reconnecting = false
    }

    private func snapshot(_ code: String) async throws -> Room {
        if let guest { return try await guest.send(.snapshot) }
        return try await game.api.roomSnapshot(code)
    }

    // One foreground connection. Its first frame is a fresh snapshot after a resume.
    // HTTP snapshots are only needed while recovering from a failed socket.
    private func watch(_ code: String) async {
        var failures = 0
        while !Task.isCancelled && activeCode == code {
            var receivedFrame = false
            var closeCode = 0
            do {
                let task = try guest?.socket() ?? game.api.roomSocket(code)
                let began = ContinuousClock.now
                let handshake = Task {
                    try await Task.sleep(for: .seconds(5))
                    task.cancel(with: .goingAway, reason: nil)
                }
                defer {
                    handshake.cancel()
                    closeCode = task.closeCode.rawValue
                    task.cancel(with: .normalClosure, reason: nil)
                    if socket === task { socket = nil }
                    if receivedFrame && began.duration(to: .now) > .seconds(30) { failures = 0 }
                }
                task.resume()
                try await withTaskCancellationHandler {
                    if let guest { try await task.send(guest.identify()) }
                    while !Task.isCancelled {
                        let message = try await task.receive()
                        guard !Task.isCancelled, activeCode == code else { return }
                        let data: Data
                        switch message {
                        case .string(let text): data = Data(text.utf8)
                        case .data(let bytes): data = bytes
                        @unknown default: continue
                        }
                        if let failure = try? JSONDecoder().decode(API.ErrorBody.self, from: data) {
                            if failure.error.code == "not_found" { expire(); return }
                            // A rejected move may already have succeeded on
                            // another connection. Reconcile from a fresh frame.
                            throw Failure(failure.error.code)
                        }
                        let update = try JSONDecoder().decode(Room.self, from: data)
                        guard update.code == code else { throw Failure("bad_request") }
                        handshake.cancel()
                        receivedFrame = true
                        reconnecting = false
                        socket = task
                        // The standings stay live while guests leave or the host starts a rematch.
                        receiveSnapshot(update, socket: true)
                    }
                } onCancel: {
                    task.cancel(with: .goingAway, reason: nil)
                }
            } catch {
                guard !Task.isCancelled, activeCode == code else { return }
                if !hosting {
                    switch closeCode {
                    case 4002: finishGuest(.left); return
                    case 4003: finishGuest(.removed, String(localized: "Värden tog bort dig från quizet.")); return
                    case 4004: expire(); return
                    default: if handleDeparture(error) { return }
                    }
                }
                reconnecting = true
                try? await Task.sleep(for: RoomRecovery.delay(after: failures))
                guard !Task.isCancelled, activeCode == code else { return }
                failures += 1
                // A reconnect starts with the complete view. Avoid a second
                // round trip unless even the new handshake failed.
                if receivedFrame { continue }
                do {
                    let update = try await snapshot(code)
                    guard !Task.isCancelled, activeCode == code else { return }
                    guard update.code == code else { continue }
                    receiveSnapshot(update, socket: false)
                } catch {
                    guard !Task.isCancelled, activeCode == code else { return }
                    if handleDeparture(error) { return }
                    if (error as? Failure)?.code == "not_found" { expire(); return }
                    if hosting && (error as? Failure)?.code == "unauthorized" { game.handle(error); return }
                }
            }
        }
    }

    private func participate(_ play: Bool, in room: Room) {
        guard hosting, room.phase == .lobby, play != (room.you != nil), !advancing else { return }
        game.perform {
            var body: [String: Any] = ["game": room.gameNumber, "play": play]
            if play, let preferredName { body["name"] = preferredName }
            do {
                let update: Room = try await game.api.post("rooms/\(room.code)/participation", body)
                if update.code == self.room?.code { apply(update) }
            } catch {
                if play && (error as? Failure)?.code == "bad_request" { showName = true }
                else { throw error }
            }
        }
    }

    private func answer(_ room: Room, choice: Int) {
        submit(RoomMove(code: room.code, game: room.gameNumber, index: room.index, choice: choice))
    }

    private func lockPin(_ room: Room) {
        guard let draftPin else { return }
        submit(RoomMove(code: room.code, game: room.gameNumber, index: room.index, pin: draftPin))
    }

    private func submit(_ move: RoomMove) {
        guard pending == nil, let current = self.room, move.stillOpen(in: current), clock?.isOpen() == true else { return }
        pending = move
        updateDelivery()
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        personalFeedback.prepare()
    }

    private func retry() {
        guard needsRetry, let pick, clock?.isOpen() == true else { return }
        needsRetry = false
        pending = RoomMove(code: pick.code, game: pick.game, index: pick.index, choice: pick.choice, pin: pick.pin)
        updateDelivery()
    }

    private func advance(_ room: Room) {
        let move = RoomMove(code: room.code, game: room.gameNumber, index: room.index)
        guard let current = self.room, canAdvance(current), move.stillOpen(in: current) else { return }
        pending = move
        updateDelivery()
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    // Reconcile first. The server may already have accepted an interrupted move.
    private func receiveSnapshot(_ update: Room, socket: Bool) {
        apply(update)
        recovery.received(socket: socket)
        updateDelivery()
    }

    private func updateDelivery() {
        guard let move = deliverable else { return }
        recovery.deliver(move, send: send)
    }

    private func awaiting(_ move: RoomMove) -> Bool {
        guard !Task.isCancelled, deliverable == move, let room, move.stillOpen(in: room) else { return false }
        if recovery.route(for: move) == .expired { pending = nil; return false }
        return !move.isAnswer || clock?.isOpen() == true
    }

    private func send(_ move: RoomMove) async {
        guard awaiting(move) else { return }
        if let socket {
            if recovery.route(for: move) == .socket, let message = try? move.message() {
                // Start the deadline before the write. A half-open socket can
                // stall in send() itself, without ever returning a failure.
                let write = Task {
                    guard !Task.isCancelled else { return }
                    do { try await socket.send(.string(message)) }
                    catch { if !Task.isCancelled { socket.cancel(with: .goingAway, reason: nil) } }
                }
                defer { write.cancel() }
                try? await Task.sleep(for: .milliseconds(1200))
                guard awaiting(move) else { return }
            }
            // No acknowledgement, or an idle socket. The watcher replaces it
            // while HTTP delivers the identical, slot-bound command.
            if self.socket === socket { socket.cancel(with: .goingAway, reason: nil) }
        }
        for attempt in 0...1 {
            guard awaiting(move) else { return }
            do {
                let update: Room
                if let guest { update = try await guest.send(.answer(move)) }
                else { update = try await game.api.send(move) }
                guard !Task.isCancelled, pending == move else { return }
                guard update.code == move.code else { throw Failure("network") }
                apply(update)
                break
            } catch {
                guard !Task.isCancelled, pending == move else { return }
                if handleDeparture(error) { return }
                if (error as? Failure)?.code == "not_found" { expire(); return }
                // The command might already have succeeded. Check the player's
                // current seat, answer and game before a single automatic retry.
                let latest = try? await snapshot(move.code)
                guard !Task.isCancelled, pending == move else { return }
                if let latest, latest.code == move.code { apply(latest) }
                else if socket == nil && isTransient(error) {
                    // Both transports are offline. Let the existing watcher
                    // wake this task with a fresh snapshot once service returns.
                    recovery.suspend()
                    return
                }
                guard awaiting(move) else { return }
                if !isTransient(error) || attempt == 1 { break }
                try? await Task.sleep(for: .milliseconds(250))
            }
        }
        guard awaiting(move) else { return }
        if move.isAnswer { needsRetry = true }
        else { pending = nil }
    }
}

/// Shared by the host and the post-reveal presentation. Its caller gates private facts.
struct RoomFact: View {
    let room: Room
    var showExplanation = true
    var body: some View {
        if room.details != nil || room.phase == .reveal {
            let summary = room.phase == .reveal ? String(localized: "\(room.numberCorrect) av \(room.players.count) svarade rätt") : nil
            FactPanel(level: room.details?.level, summary: summary,
                      explanation: showExplanation ? room.details?.explanation : nil,
                      source: room.details?.source, prefix: "room")
        }
    }
}
