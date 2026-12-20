import SwiftUI

/// A second layout of the host's live room. No independent session or network requests.
struct SofaScreen: View {
    let room: Room
    let qr: UIImage?
    let clock: RoomQuestionClock?
    let started, expired: Bool
    let reconnecting, advancing: Bool
    let canAdvance: Bool
    let sending, needsRetry: Bool
    let choose: (Int) -> Void
    let retry: () -> Void
    let close, advance, restart, cancel: () -> Void
    @State private var showAnswers = false
    @Environment(\.scenePhase) private var scenePhase
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1
    @State private var previousIdleSetting: Bool?

    var body: some View {
        GeometryReader { geo in
            let scale = min(1.7, max(0.9, min(geo.size.width, geo.size.height) / 370))
            let compact = geo.size.height < 390 && room.question != nil
            VStack(spacing: (compact ? 4 : 10) * scale) {
                header(scale)
                GeometryReader { content in
                    switch room.phase {
                    case .lobby: welcome(content.size)
                    case .question, .reveal:
                        if let q = room.question, let clock { board(q, clock, size: content.size, scale: scale) }
                    case .finished: podium(scale)
                    }
                }
                footer(scale)
            }
            .padding(.horizontal, Space.page * scale)
            .padding(.vertical, (compact ? 4 : 8) * scale)
            .foregroundStyle(Color.ink)
            .buttonStyle(Press())
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .background {
            Sky(veil: room.phase == .lobby ? 0.06 : 0.4).ignoresSafeArea()
        }
        .onChange(of: scenePhase, initial: true) { _, phase in
            if phase == .active {
                if previousIdleSetting == nil { previousIdleSetting = UIApplication.shared.isIdleTimerDisabled }
                UIApplication.shared.isIdleTimerDisabled = true
            } else { restoreSleep() }
        }
        .onDisappear { restoreSleep() }
        .onChange(of: room.index) { showAnswers = false }
    }

    private func restoreSleep() {
        if let previousIdleSetting {
            UIApplication.shared.isIdleTimerDisabled = previousIdleSetting
            self.previousIdleSetting = nil
        }
    }

    private func header(_ scale: CGFloat) -> some View {
        HStack(spacing: 10) {
            Button(action: close) {
                Image(systemName: "arrow.down.right.and.arrow.up.left")
                    .font(.rounded(18 * scale)).frame(width: max(Layout.target, 44 * scale), height: max(Layout.target, 44 * scale))
                    .panel(radius: 40)
            }.accessibilityLabel("Stäng helskärm").accessibilityIdentifier("close-presentation")
            if room.phase == .question || room.phase == .reveal {
                Text("Fråga \(room.index + 1) av \(room.total)").font(.rounded(19 * scale))
                    .accessibilityIdentifier("room-progress")
            } else {
                BrandTitle(size: 23 * scale)
            }
            Spacer(minLength: 0)
            if reconnecting {
                Label("Återansluter", systemImage: "wifi.exclamationmark")
            } else if room.phase == .question {
                Label("\(room.answered) av \(room.players.count) svar", systemImage: "person.2.fill").pop(on: room.answered)
            } else if room.phase == .reveal {
                Text("\(room.numberCorrect) av \(room.players.count) rätt").foregroundStyle(Color.violet)
            } else {
                Text("Rum \(room.code)").foregroundStyle(Color.violet)
            }
            if room.phase == .question || room.phase == .reveal {
                Button(action: cancel) {
                    ViewThatFits(in: .horizontal) {
                        Text("Avbryt quiz").font(.rounded(15 * scale)).fixedSize()
                        Image(systemName: "xmark.circle.fill").font(.rounded(21 * scale))
                    }
                    .padding(.horizontal, 10 * scale).frame(minWidth: Layout.target, minHeight: max(Layout.target, 44 * scale))
                    .panel(radius: 16)
                }
                .accessibilityLabel("Avbryt quiz").accessibilityIdentifier("room-cancel")
            }
        }.font(.rounded(17 * scale)).lineLimit(1).minimumScaleFactor(0.72)
    }

    private func welcome(_ size: CGSize) -> some View {
        let wide = size.width > size.height
        let span = min(size.width, size.height)
        let layout = wide ? AnyLayout(HStackLayout(spacing: Space.bottom)) : AnyLayout(VStackLayout(spacing: Space.section))
        return layout {
            VStack(spacing: max(Space.compact, span * 0.035)) {
                Owl().frame(height: span * (wide ? 0.38 : 0.32))
                    .overlay(alignment: .topTrailing) {
                        Glint(color: .sun, width: span * 0.1)
                            .offset(x: span * 0.04, y: -3)
                    }
                Text("Häng med!").font(.rounded(min(66, span * 0.143), .heavy)).foregroundStyle(Color.violet)
                Text("Skanna för att gå med och rösta.").font(.rounded(min(32, max(17, span * 0.07)), .semibold))
                    .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.78)
                if let voting = room.voting {
                    Text("\(room.questionCount) • \(voting.summary)").foregroundStyle(Color.violet)
                        .font(.rounded(min(25, span * 0.063), .bold)).multilineTextAlignment(.center)
                        .lineLimit(2).minimumScaleFactor(0.75)
                } else if !room.players.isEmpty {
                    Text(room.players.map(\.name).prefix(4).joined(separator: "  ·  "))
                        .lineLimit(1).font(.rounded(min(25, span * 0.068), .bold))
                }
            }.frame(maxWidth: .infinity)
            if let qr {
                let length = min(wide ? size.width * 0.42 : size.width * 0.84,
                                 size.height * (wide ? 0.91 : 0.47))
                RoomQR(image: qr, code: room.code, side: length)
            }
        }.frame(width: size.width, height: size.height)
    }

    private func board(_ q: Question, _ clock: RoomQuestionClock, size: CGSize, scale: CGFloat) -> some View {
        let inline = size.width >= 460 && size.height < 460
        let title = TopicHeading(q, content: size, compact: inline, size: scale)
        return TopicTimeline(start: clock.start, started: started) { motion in
            VStack(spacing: inline ? Space.detail : Space.compact) {
                title.view(motion)
                GeometryReader { content in
                    if room.phase == .reveal && showAnswers { review(scale) }
                    else { answers(q, size: content.size, motion: motion) }
                }
            }.frame(width: size.width, height: size.height)
        }
    }

    private func answers(_ q: Question, size: CGSize, motion: TopicMotion) -> some View {
        let grid = RoomGrid(available: size)
        let scale = min(1.35, max(1, textScale))
        let heading = min(52, max(20, min(size.width * 0.085, grid.questionHeight * 0.45))) * scale
        let font = min(37, max(17, min(size.width * 0.057, grid.rowHeight * 0.38))) * scale
        return VStack(spacing: grid.gap) {
            Text(q.question)
                .font(.rounded(heading, .heavy)).multilineTextAlignment(.center)
                .lineLimit(grid.columns == 2 ? 4 : 6).minimumScaleFactor(0.36)
                .frame(maxWidth: .infinity).frame(height: grid.questionHeight)
                .topicEntrance(motion.question)
            ForEach(0..<grid.rows, id: \.self) { row in
                HStack(spacing: grid.gap) {
                    ForEach(0..<grid.columns, id: \.self) { col in
                        let i = row * grid.columns + col
                        Button { choose(i) } label: {
                            option(q.options[i], index: i, font: font, rowHeight: grid.rowHeight)
                        }
                        .buttonStyle(AnswerPress(shared: true))
                        .accessibilityIdentifier("room-answer-\(i)")
                        .disabled(!started || expired || room.you == nil || room.phase != .question || room.choice != nil || sending)
                        .topicEntrance(motion.answer(i))
                    }
                }.frame(height: grid.rowHeight)
            }
        }
        .frame(width: size.width, height: size.height)
        .accessibilityHidden(!started)
    }

    private func option(_ title: String, index: Int, font: CGFloat, rowHeight: CGFloat) -> some View {
        let correct = room.phase == .reveal && room.correctChoice == index
        let names = room.names(for: index)
        let compact = rowHeight < 60
        return HStack(spacing: compact ? 6 : 10) {
            AnswerKey(index: index, mark: correct ? "checkmark" : nil, size: min(rowHeight * 0.61, font * 1.52))
            VStack(alignment: .leading, spacing: compact ? 0 : 2) {
                Text(title).font(.rounded(font)).multilineTextAlignment(.leading)
                    .lineLimit(3).minimumScaleFactor(0.36)
                if let first = names.first {
                    // Keep the answer readable. The host can show the full list via Alla svar.
                    ViewThatFits(in: .horizontal) {
                        Text(names.joined(separator: " · ")).fixedSize()
                        HStack(spacing: 5) {
                            Text(first).lineLimit(1).minimumScaleFactor(0.72)
                            if names.count > 1 { Text("+\(names.count - 1)").fixedSize() }
                        }
                    }
                    .font(.rounded(min(rowHeight * 0.26, max(13, font * 0.65)), .bold))
                    .fixedSize(horizontal: false, vertical: true)
                    .layoutPriority(1)
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
        .foregroundStyle(Color.ink).padding(.horizontal, compact ? 8 : font * 0.5)
        .padding(.vertical, compact ? 2 : 4)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .panel(correct ? .sea : .white, radius: font * 0.78)
        .opacity(room.phase != .reveal || correct ? 1 : names.isEmpty ? 0.62 : 0.90)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private func footer(_ scale: CGFloat) -> some View {
        if room.phase == .question, let q = room.question, let clock {
            TimelineView(.periodic(from: .now, by: 0.1)) { _ in
                let left = clock.secondsLeft()
                HStack(spacing: 18) {
                    if needsRetry && !expired {
                        Button(action: retry) {
                            Text("Skicka igen").font(.rounded(16 * scale)).fixedSize().frame(minHeight: Layout.target)
                        }
                    } else if room.you != nil {
                        // Shared screen. Never echo the host's private choice or result.
                        Text(room.choice != nil ? "Svar låst" : sending ? "Svar valt" : expired ? "Tiden är ute" : "Välj ett svar")
                            .font(.rounded(16 * scale)).fixedSize().accessibilityIdentifier("shared-answer-status")
                            .opacity(started ? 1 : 0)
                    }
                    ProgressView(value: min(1, left * 1000 / q.timeLimitMs))
                        .tint(left <= 5 ? .red : .violet).scaleEffect(x: 1, y: 2)
                    Text("\(Int(ceil(left))) s").font(.rounded(23 * scale, .heavy)).monospacedDigit()
                }
            }.frame(height: max(Layout.target, 44 * scale))
        } else {
            HStack(spacing: Space.item) {
                if room.phase == .lobby {
                    Label("\(room.players.count) spelare", systemImage: "person.2.fill")
                } else if room.phase == .reveal {
                    Button { showAnswers.toggle() } label: {
                        Label(showAnswers ? "Visa frågan" : "Alla svar", systemImage: showAnswers ? "rectangle.grid.2x2" : "list.bullet")
                            .padding(.horizontal, Space.item).frame(height: max(Layout.target, 44 * scale))
                            .panel(radius: 16)
                    }.accessibilityIdentifier("room-review")
                    if let first = room.players.first {
                        ViewThatFits(in: .horizontal) {
                            Text("\(first.name) • \(first.score) p").fixedSize()
                            EmptyView()
                        }
                    }
                }
                Spacer(minLength: 0)
                let end = room.phase == .finished
                let title = end ? "Spela igen" : room.advanceTitle(pending: advancing)
                Button(action: end ? restart : advance) {
                    HStack {
                        Text(title)
                        if advancing { ProgressView() }
                        else { Image(systemName: end ? "arrow.clockwise" : "arrow.right") }
                    }
                    .foregroundStyle(Color.ink).padding(.horizontal, 18)
                    .frame(height: max(Layout.target, 44 * scale)).panel(.sun, radius: 16)
                }.disabled(!end && !canAdvance)
                    .opacity(end || canAdvance ? 1 : 0.6)
                    .accessibilityIdentifier("room-next")
            }.font(.rounded(17 * scale)).lineLimit(1).minimumScaleFactor(0.72)
        }
    }

    private func review(_ scale: CGFloat) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                RoomFact(room: room)
                ForEach(room.players.indices, id: \.self) { i in
                    let guest = room.players[i]
                    HStack(spacing: 10) {
                        MarkView(value: guest.choice == nil ? nil : guest.choice == room.correctChoice ? .right : .wrong)
                        Text(guest.name).font(.rounded(17 * scale))
                        Text(room.answerText(for: guest)).font(.rounded(16 * scale, .medium))
                        Spacer()
                        Text("\(guest.score) p").font(.rounded(17 * scale)).fixedSize()
                    }.foregroundStyle(Color.ink).padding(10).panel(.white, radius: 15)
                }
            }.padding(.bottom, 6)
        }
    }

    private func podium(_ scale: CGFloat) -> some View {
        VStack(spacing: 10) {
            HStack(spacing: 9) {
                GameIcon.trophy.art(45 * scale)
                Text("Slutresultat").font(.rounded(31 * scale, .heavy)).foregroundStyle(Color.violet)
            }
            ScrollView {
                VStack(spacing: 10) {
                    ForEach(room.players.indices, id: \.self) { i in
                        let guest = room.players[i]
                        HStack {
                            Avatar(name: guest.name, color: i.isMultiple(of: 2) ? .sun : .sea, size: 33 * scale)
                            Text(guest.name)
                            Spacer()
                            Text("\(guest.score) p")
                        }.font(.rounded(20 * scale)).foregroundStyle(Color.ink)
                            .padding(10).panel(guest.score == room.players.first?.score ? .sun : .white, radius: 17)
                    }
                }.frame(maxWidth: 700).padding(.bottom, 8)
            }
        }
    }
}
