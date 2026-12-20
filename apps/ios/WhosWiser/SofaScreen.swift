import SwiftUI

/// Only the mirrored screen moves. This timeline is independent of the room
/// and the question clock, so a new snapshot cannot restart it or move the QR.
private struct MirroredBackdrop: View {
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.scenePhase) private var phase

    var body: some View {
        Color.paper.overlay {
            if !reduced && phase == .active {
                TimelineView(.animation(minimumInterval: 1.0 / 24)) { frame in
                    let seconds = frame.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 20)
                    let t = CGFloat(seconds) * .pi / 10
                    Canvas { context, size in
                        let bounds = Path(CGRect(origin: .zero, size: size))
                        let radius = max(size.width, size.height) * 0.50
                        func glow(_ rgb: Int, _ x: CGFloat, _ y: CGFloat) {
                            let color = Color(rgb: rgb)
                            let center = CGPoint(x: x * size.width, y: y * size.height)
                            context.fill(bounds, with: .radialGradient(
                                Gradient(colors: [color.opacity(0.90), color.opacity(0)]),
                                center: center, startRadius: 0, endRadius: radius))
                        }
                        glow(0xD5C9FF, 0.05 + 0.08 * sin(t), 0.46 - 0.43 * cos(t))
                        glow(0xB6EFE5, 0.95 - 0.08 * sin(t), 0.46 + 0.43 * cos(t))
                        glow(0xFFE1A8, 0.50 + 0.45 * cos(t), 0.98 + 0.05 * sin(t))
                    }
                }
            }
        }
        .ignoresSafeArea().allowsHitTesting(false).accessibilityHidden(true)
    }
}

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
                header(scale, width: geo.size.width - Space.page * scale * 2)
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
        .background { MirroredBackdrop() }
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

    private func header(_ scale: CGFloat, width: CGFloat) -> some View {
        let compact = width < 500 * scale
        let side = max(Layout.target, 44 * scale)
        return HStack(spacing: compact ? 4 : 10) {
            Button(action: close) {
                Image(systemName: "arrow.down.right.and.arrow.up.left")
                    .font(.system(size: 18 * scale, weight: .medium)).frame(width: max(Layout.target, 44 * scale), height: max(Layout.target, 44 * scale))
                    .panel(radius: 40)
            }.accessibilityLabel("Stäng helskärm").accessibilityIdentifier("close-presentation")
            if let clock, room.question != nil {
                Button(action: cancel) {
                    Group {
                        if compact { Image(systemName: "xmark.circle.fill").font(.system(size: 21 * scale, weight: .medium)) }
                        else { Text("Avbryt quiz").font(.gameLabel(15 * scale)).fixedSize().padding(.horizontal, 10 * scale) }
                    }
                    .frame(minWidth: side, minHeight: side).panel(radius: 16)
                }
                .accessibilityLabel("Avbryt quiz").accessibilityIdentifier("room-cancel")
                Spacer(minLength: 0)
                if reconnecting { Image(systemName: "wifi.exclamationmark").accessibilityLabel("Återansluter") }
                RoomTime(room: room, clock: clock, size: side)
            } else {
                BrandTitle(size: 23 * scale)
                Spacer(minLength: 0)
                if reconnecting {
                    Label("Återansluter", systemImage: "wifi.exclamationmark")
                } else { Text("Rum \(room.code)").foregroundStyle(Color.violet) }
            }
        }.font(.gameLabel(17 * scale)).lineLimit(1).minimumScaleFactor(0.72)
        .overlay {
            if room.question != nil {
                QuestionCounter(index: room.index, total: room.total, scale: scale * (compact ? 0.9 : 1), room: true)
                    .frame(maxWidth: max(72, width - 4 * side - 16))
            }
        }
    }

    private func welcome(_ size: CGSize) -> some View {
        let wide = size.width > size.height
        let span = min(size.width, size.height)
        let layout = wide ? AnyLayout(HStackLayout(spacing: Space.bottom)) : AnyLayout(VStackLayout(spacing: Space.section))
        return layout {
            VStack(spacing: max(Space.compact, span * 0.035)) {
                Owl().frame(height: span * (wide ? 0.38 : 0.32))
                Text("Häng med!").font(.heading(min(60, span * 0.14))).foregroundStyle(Color.violet)
                Text("Skanna för att gå med och rösta.").font(.gameText(min(32, max(17, span * 0.07))))
                    .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.78)
                if let voting = room.voting {
                    Text("\(room.questionCount) • \(voting.summary)").foregroundStyle(Color.violet)
                        .font(.gameLabel(min(25, span * 0.063))).multilineTextAlignment(.center)
                        .lineLimit(2).minimumScaleFactor(0.75)
                } else if !room.players.isEmpty {
                    Text(room.players.map(\.name).prefix(4).joined(separator: "  ·  "))
                        .lineLimit(1).font(.gameText(min(25, span * 0.068)))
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
        let inset = (inline ? Space.row : Space.item) * scale
        let short = inline && size.height < 210
        let vertical = (short ? Space.detail : inline ? Space.compact : Space.item) * scale
        let gap = (short ? Space.detail : Space.compact) * scale
        let content = CGSize(width: size.width - 2 * inset, height: size.height)
        let title = TopicHeading(q, content: content, compact: inline, size: scale)
        let area = CGSize(width: size.width, height: size.height - title.restingHeight - vertical * 2 - gap)
        let grid = RoomGrid(available: area)
        // Keep the phone's type hierarchy when mirroring. Larger tablets and
        // accessibility settings can expand it within the measured grid.
        let base: CGFloat = q.question.count > 85 || grid.questionHeight < 60 ? 22 : 24
        let font = base * max(1, scale) * min(1.35, max(1, textScale))
        return TopicTimeline(start: clock.start, started: started) { motion in
            let reviewing = room.phase == .reveal && showAnswers
            VStack(spacing: grid.gap) {
                VStack(alignment: .leading, spacing: gap) {
                    title.view(motion)
                    if !reviewing {
                        Text(q.question)
                            .accessibilityIdentifier("question-text")
                            .font(.questionText(font)).multilineTextAlignment(.leading)
                            .lineLimit(grid.columns == 2 ? 4 : 6).minimumScaleFactor(0.36)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .topicEntrance(motion.question).accessibilityHidden(!started)
                    }
                }
                .frame(height: reviewing ? title.restingHeight : title.restingHeight + gap + grid.questionHeight, alignment: .leading)
                .padding(.horizontal, inset).padding(.vertical, vertical)
                .frame(width: size.width)
                .questionPaper(q.category, motion: motion, corner: (inline ? 20 : 30) * scale)
                if reviewing { review(scale) }
                else { answers(q, grid: grid, width: size.width, scale: scale, motion: motion) }
            }.frame(width: size.width, height: size.height)
        }
    }

    private func answers(_ q: Question, grid: RoomGrid, width: CGFloat, scale: CGFloat, motion: TopicMotion) -> some View {
        let base: CGFloat = grid.rowHeight < 60 ? 17 : 18
        let font = base * max(1, scale) * min(1.35, max(1, textScale))
        return VStack(spacing: grid.gap) {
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
        .frame(width: width)
        .accessibilityHidden(!started)
    }

    private func option(_ title: String, index: Int, font: CGFloat, rowHeight: CGFloat) -> some View {
        let correct = room.phase == .reveal && room.correctChoice == index
        let names = room.names(for: index)
        let compact = rowHeight < 60
        return HStack(spacing: compact ? 6 : 10) {
            AnswerKey(index: index, mark: correct ? "checkmark" : nil, size: min(rowHeight * 0.61, font * 1.52))
            VStack(alignment: .leading, spacing: compact ? 0 : 2) {
                Text(title).font(.answerText(font)).multilineTextAlignment(.leading)
                    .lineLimit(3).minimumScaleFactor(0.36)
                if !names.isEmpty {
                    VoterNames(names: names, colored: correct, mirrored: true)
                        .fixedSize(horizontal: false, vertical: true).layoutPriority(1)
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
        if room.phase == .question {
            HStack(spacing: Space.row) {
                Label("\(room.answered) av \(room.players.count) svar", systemImage: "person.2.fill")
                    .font(.gameLabel(17 * scale)).foregroundStyle(Color.violet).pop(on: room.answered)
                if room.you != nil { Spacer(minLength: 0) }
                if needsRetry && !expired {
                    Button(action: retry) {
                        Text("Skicka igen").font(.gameLabel(16 * scale)).fixedSize().frame(minHeight: Layout.target)
                    }
                } else if room.you != nil {
                    // Shared screen. Never echo the host's private choice or result.
                    Text(room.choice != nil ? "Svar låst" : sending ? "Svar valt" : expired ? "Tiden är ute" : "Välj ett svar")
                        .font(.gameLabel(16 * scale)).accessibilityIdentifier("shared-answer-status")
                        .opacity(started ? 1 : 0)
                }
            }.lineLimit(1).minimumScaleFactor(0.72).frame(height: max(Layout.target, 44 * scale))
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
                    ViewThatFits(in: .horizontal) {
                        Text("\(room.numberCorrect) av \(room.players.count) rätt").foregroundStyle(Color.violet).fixedSize()
                        EmptyView()
                    }
                    if let first = room.players.first {
                        ViewThatFits(in: .horizontal) { Text("\(first.name) • \(first.score) p").fixedSize(); EmptyView() }
                    }
                }
                Spacer(minLength: 0)
                let end = room.phase == .finished
                let title = end ? "Spela igen" : room.advanceTitle(pending: advancing)
                Button(action: end ? restart : advance) {
                    HStack {
                        Text(title)
                        Image(systemName: end ? "arrow.clockwise" : "arrow.right")
                    }
                    .foregroundStyle(Color.ink).padding(.horizontal, 18)
                    .frame(height: max(Layout.target, 44 * scale)).panel(.sun, radius: 16)
                }.disabled(!end && !canAdvance)
                    .opacity(end || canAdvance ? 1 : 0.6)
                    .accessibilityIdentifier("room-next")
            }.font(.gameLabel(17 * scale)).lineLimit(1).minimumScaleFactor(0.72)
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
                        VoterPill(name: guest.name).fixedSize(horizontal: false, vertical: true)
                        Text(room.answerText(for: guest)).font(.gameText(16 * scale))
                        Spacer()
                        Text("\(guest.score) p").font(.gameLabel(17 * scale)).fixedSize()
                    }.foregroundStyle(Color.ink).padding(10).panel(.white, radius: 15)
                }
            }.padding(.bottom, 6)
        }
    }

    private func podium(_ scale: CGFloat) -> some View {
        VStack(spacing: 10) {
            HStack(spacing: 9) {
                GameIcon.trophy.art(45 * scale)
                Text("Slutresultat").font(.heading(28 * scale)).foregroundStyle(Color.violet)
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
                        }.font(.gameLabel(20 * scale)).foregroundStyle(Color.ink)
                            .padding(10).panel(guest.score == room.players.first?.score ? .sun : .white, radius: 17)
                    }
                }.frame(maxWidth: 700).padding(.bottom, 8)
            }
        }
    }
}
