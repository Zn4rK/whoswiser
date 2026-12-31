import SwiftUI

/// Both TV presentations use the same motion. This timeline is independent of the room
/// and the question clock, so a new snapshot cannot restart it or move the QR.
struct MirroredBackdrop: View {
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.scenePhase) private var phase

    var body: some View {
        LinearGradient.gameBackground.overlay {
            if !reduced && phase == .active {
                TimelineView(.animation(minimumInterval: 1.0 / 24)) { frame in
                    let seconds = frame.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 16)
                    let t = CGFloat(seconds) * .pi / 8
                    Canvas { context, size in
                        let bounds = Path(CGRect(origin: .zero, size: size))
                        // Keep the 16 s loop in sync with make-tv-background.mjs and mirrorLight.
                        let radius = min(size.width, size.height) * 0.72
                        func glow(_ rgb: Int, _ alpha: Double, _ x: CGFloat, _ y: CGFloat) {
                            let color = Color(rgb: rgb).opacity(alpha)
                            let center = CGPoint(x: x * size.width, y: y * size.height)
                            context.fill(bounds, with: .radialGradient(
                                Gradient(stops: [
                                    .init(color: color, location: 0),
                                    .init(color: color.opacity(0.73), location: 0.35),
                                    .init(color: color.opacity(0.22), location: 0.70),
                                    .init(color: color.opacity(0), location: 1)
                                ]),
                                center: center, startRadius: 0, endRadius: radius))
                        }
                        let x = cos(t), y = sin(t)
                        glow(0xFFCA84, 0.62, 0.04 + 0.06 * x, 0.40 + 0.38 * y)
                        glow(0xD8B5F0, 0.55, 0.96 - 0.06 * y, 0.58 + 0.38 * x)
                        glow(0xFFFDF6, 0.84, 0.50 - 0.48 * x, 0.01)
                        glow(0xFFF7DA, 0.76, 0.50 + 0.48 * y, 0.99)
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
    @ScaledMetric(relativeTo: .body) private var textScale: CGFloat = 1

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
                        if let q = room.question, let clock {
                            if let map = room.map {
                                if showAnswers { review(scale) }
                                else {
                                    RoomMapPlay(room: room, question: q, map: map, clock: clock,
                                                started: started, expired: expired, shared: true, mirrored: true,
                                                pending: sending, retrying: needsRetry,
                                                draft: .constant(nil), lock: close, retry: retry)
                                        .id("\(room.gameNumber)-\(room.index)")
                                }
                            } else { board(q, clock, size: content.size, scale: scale) }
                        }
                    case .finished: podium(scale, size: content.size)
                    }
                }
                if room.map == nil || room.phase != .question { footer(scale) }
            }
            .padding(.horizontal, Space.page * scale)
            .padding(.vertical, (compact ? 4 : 8) * scale)
            .foregroundStyle(Color.ink)
            .buttonStyle(Press())
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .background { MirroredBackdrop() }
        .onChange(of: room.index) { showAnswers = false }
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
                } else { Text(String(localized: "Rum \(room.code)")).foregroundStyle(Color.accentPlum) }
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
        let span = min(size.width, size.height * (wide ? 1 : 0.64))
        let layout = wide ? AnyLayout(HStackLayout(spacing: Space.page)) : AnyLayout(VStackLayout(spacing: Space.row))
        let names = room.players.map(\.name)
        return layout {
            VStack(spacing: max(Space.detail, span * 0.025)) {
                Owl().frame(height: span * (wide ? 0.39 : 0.28))
                Text("Häng med!").font(.heading(min(60, span * 0.14)))
                    .lineLimit(1).minimumScaleFactor(0.75).accessibilityAddTraits(.isHeader)
                if !names.isEmpty {
                    roster(names, size: min(27, span * 0.073))
                }
                if let quiz = room.quiz {
                    Text(verbatim: "\(quiz.title) • \(room.questionCount)")
                        .font(.gameLabel(min(25, span * 0.065)))
                        .lineLimit(2).minimumScaleFactor(0.70)
                } else if let voting = room.voting {
                    Text("\(room.questionCount) • \(voting.summary)")
                        .font(.gameText(min(25, span * 0.065)))
                        .lineLimit(2).minimumScaleFactor(0.75)
                    if room.maps == true {
                        Label("Kartfrågor", systemImage: "map.fill").font(.gameLabel(min(23, span * 0.06)))
                    }
                }
            }
            .multilineTextAlignment(.center).frame(maxWidth: .infinity)
            if let qr {
                let width = size.width * (wide ? 0.47 : 0.96)
                let height = size.height * (wide ? 0.98 : 0.53)
                let side = min(width * 0.90, height * 0.81)
                VStack(spacing: height * 0.025) {
                    Text(room.quiz == nil ? LocalizedStringKey("Skanna för att spela och rösta") : "Skanna för att spela")
                        .font(.heading(min(32, height * 0.077)))
                        .lineLimit(1).minimumScaleFactor(0.68).padding(.horizontal, Space.item)
                    RoomQR(image: qr, code: room.code, side: side)
                }
                .frame(width: width, height: height)
                .feature(.rose, source: UnitPoint(x: 0.54, y: 0.56), radius: min(42, span * 0.10))
            }
        }.frame(width: size.width, height: size.height)
    }

    private func roster(_ names: [String], size: CGFloat) -> some View {
        func row(_ limit: Int) -> some View {
            HStack(spacing: size * 0.35) {
                ForEach(names.prefix(limit), id: \.self) { name in
                    Text(verbatim: name).padding(.horizontal, size * 0.58)
                        .padding(.vertical, size * 0.16)
                        .background(Color.roomPlayer(name), in: Capsule())
                }
                if names.count > limit { Text("+\(names.count - limit)").fixedSize() }
            }
        }
        return ViewThatFits(in: .horizontal) {
            if names.count >= 4 { row(4).fixedSize() }
            if names.count >= 3 { row(3).fixedSize() }
            if names.count >= 2 { row(2).fixedSize() }
            row(1).minimumScaleFactor(0.68)
        }
        .font(.gameLabel(size)).lineLimit(1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(names.joined(separator: ", "))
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
                .questionPanel(motion, radius: (inline ? 20 : 30) * scale)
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
            AnswerKey(index: index, mark: correct ? .right : nil, size: min(rowHeight * 0.61, font * 1.52))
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
        .answerPanel(correct ? .right : nil, radius: font * 0.78)
        .opacity(room.phase != .reveal || correct ? 1 : names.isEmpty ? 0.62 : 0.90)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private func footer(_ scale: CGFloat) -> some View {
        if room.phase == .question {
            HStack(spacing: Space.row) {
                Label(String(localized: "\(room.answered) av \(room.players.count) svar"), systemImage: "person.2.fill")
                    .font(.gameLabel(17 * scale)).foregroundStyle(Color.accentPlum).pop(on: room.answered)
                if room.you != nil { Spacer(minLength: 0) }
                if needsRetry && !expired {
                    Button(action: retry) {
                        Text("Skicka igen").font(.gameLabel(16 * scale)).fixedSize().frame(minHeight: Layout.target)
                    }
                } else if room.you != nil {
                    // Shared screen. Never echo the host's private choice or result.
                    Text(room.choice != nil ? String(localized: "Svar låst") : sending ? String(localized: "Svar valt") : expired ? String(localized: "Tiden är ute") : String(localized: "Välj ett svar"))
                        .font(.gameLabel(16 * scale)).accessibilityIdentifier("shared-answer-status")
                        .foregroundStyle(sending || room.choice != nil ? Color.accentPlum : .ink)
                        .pop(on: sending || room.choice != nil)
                        .opacity(started ? 1 : 0)
                }
            }.lineLimit(1).minimumScaleFactor(0.72).frame(height: max(Layout.target, 44 * scale))
        } else {
            HStack(spacing: Space.item) {
                if room.phase == .lobby {
                    Label(String(localized: "\(room.players.count) i soffan"), systemImage: "person.2.fill")
                        .pop(on: room.players.count)
                } else if room.phase == .reveal {
                    Button { showAnswers.toggle() } label: {
                        Label(showAnswers ? String(localized: "Visa frågan") : String(localized: "Alla svar"), systemImage: showAnswers ? "rectangle.grid.2x2" : "list.bullet")
                            .padding(.horizontal, Space.item).frame(height: max(Layout.target, 44 * scale))
                            .panel(radius: 16)
                    }.accessibilityIdentifier("room-review")
                    ViewThatFits(in: .horizontal) {
                        Text(String(localized: "\(room.numberCorrect) av \(room.players.count) rätt")).foregroundStyle(Color.accentPlum).fixedSize()
                        EmptyView()
                    }
                    if let first = room.players.first {
                        ViewThatFits(in: .horizontal) { Text(String(localized: "\(first.name) • \(first.score) p")).fixedSize(); EmptyView() }
                    }
                }
                Spacer(minLength: 0)
                let end = room.phase == .finished
                let title = end ? String(localized: "Spela igen") : room.advanceTitle(pending: advancing)
                Button(action: end ? restart : advance) {
                    HStack {
                        Text(title)
                        Image(systemName: end ? "arrow.clockwise" : "arrow.right")
                    }
                    .foregroundStyle(Color.white).padding(.horizontal, 18)
                    .frame(height: max(Layout.target, 44 * scale)).panel(.ink, radius: 36)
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
                if room.map != nil {
                    let guesses = room.revealedGuesses
                    ForEach(guesses.indices, id: \.self) { i in
                        MapGuessRow(index: i, guess: guesses[i])
                    }
                    let missed = room.names(for: nil)
                    if !missed.isEmpty {
                        Label("Inget svar", systemImage: "timer").font(.gameCaption).foregroundStyle(Color.muted)
                        VoterNames(names: missed, mirrored: true)
                    }
                } else {
                    ForEach(room.players.indices, id: \.self) { i in
                        let guest = room.players[i]
                        HStack(spacing: 10) {
                            MarkView(value: room.mark(for: guest))
                            VoterPill(name: guest.name).fixedSize(horizontal: false, vertical: true)
                            Text(room.answerText(for: guest)).font(.gameText(16 * scale))
                            Spacer()
                            Text(String(localized: "\(guest.score) p")).font(.gameLabel(17 * scale)).fixedSize()
                        }.foregroundStyle(Color.ink).padding(10).panel(.white, radius: 15)
                    }
                }
            }.padding(.bottom, 6)
        }
    }

    private func podium(_ scale: CGFloat, size: CGSize) -> some View {
        let wide = size.width > 575 * scale
        let layout = wide ? AnyLayout(HStackLayout(spacing: 18)) : AnyLayout(VStackLayout(spacing: 16))
        let fit = min(scale, max(0.85, size.height / 242))
        return ScrollView {
            VStack(spacing: 14) {
                layout {
                    RoomFinaleHeader(room: room, scale: fit)
                    ScorePodium(room: room, scale: fit)
                }
                RoomAwards(room: room, scale: fit, wide: wide)
                ForEach(room.players.indices.dropFirst(3), id: \.self) { i in
                    let guest = room.players[i]
                    HStack {
                        Text("\(room.rank(at: i))").font(.scoreNumber(18 * scale))
                            .frame(width: 33 * scale, height: 33 * scale)
                            .background(Color.roomPlayer(guest.name), in: Circle())
                        Text(guest.name)
                        Spacer()
                        Text(String(localized: "\(guest.score) p"))
                    }.font(.gameLabel(20 * scale)).foregroundStyle(Color.ink)
                        .padding(10).panel(room.rank(at: i) == 1 ? .sun : .white, radius: 17)
                }
            }.padding(.vertical, 6)
        }
    }
}

/// Count on the local animation clock. Always announce the final score to VoiceOver.
struct CountedScore: View {
    let value: Int
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var entered = false

    var body: some View {
        let still = reduced
        KeyframeAnimator(initialValue: 0.0, trigger: entered) { progress in
            let count = still ? value : Int((Double(value) * progress).rounded())
            Text(String(count)).monospacedDigit()
        } keyframes: { _ in
            LinearKeyframe(1, duration: 0.68, timingCurve: .easeOut)
        }
        .accessibilityElement(children: .ignore).accessibilityLabel(String(value))
        .onAppear { entered = true }
    }
}

struct RoomFinaleHeader: View {
    let room: Room
    var scale: CGFloat = 1
    var tv = false

    var body: some View {
        let side = (tv ? 120 : 82) * scale
        let layout = tv ? AnyLayout(VStackLayout(spacing: 6)) : AnyLayout(HStackLayout(spacing: Space.item))
        layout {
            ZStack(alignment: .bottomTrailing) {
                Owl(mood: "cheer").frame(width: side, height: side)
                GameIcon.trophy.art(side * 0.48).offset(x: side * 0.05, y: side * 0.05)
            }
            VStack(alignment: tv ? .center : .leading, spacing: 4 * scale) {
                Text("Slutresultat").font(.gameLabel(15 * scale))
                    .foregroundStyle(tv ? Color(rgb: 0x713D21) : Color.ink)
                Text(verbatim: room.winnerTitle(in: tv ? room.boardLanguage : .current))
                    .font(.heading((tv ? 33 : 27) * scale)).tracking(tv ? -1.6 : -0.5).lineLimit(2).minimumScaleFactor(0.6)
                    .accessibilityAddTraits(.isHeader).accessibilityIdentifier("room-winner")
                if let first = room.players.first {
                    HStack(spacing: 4 * scale) {
                        CountedScore(value: first.score)
                        Text("av \(room.total) rätt")
                    }.font(.gameLabel(17 * scale)).lineLimit(1).minimumScaleFactor(0.7)
                }
            }
            .multilineTextAlignment(tv ? .center : .leading)
            .frame(maxWidth: .infinity, alignment: tv ? .center : .leading)
        }
        .padding(Space.row * scale)
        .feature(source: tv ? UnitPoint(x: 0.5, y: 0.32) : UnitPoint(x: 0.19, y: 0.5),
                 radius: tv ? 46 : Layout.cardRadius)
        .arrive()
    }
}

struct ScorePodium: View {
    let room: Room
    var scale: CGFloat = 1
    var tv = false
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var raised = false

    var body: some View {
        let positions = room.players.count >= 3 ? [1, 0, 2] : Array(room.players.indices)
        HStack(alignment: .bottom, spacing: 8 * scale) {
            ForEach(positions, id: \.self) { i in
                let player = room.players[i]
                let rank = room.rank(at: i)
                VStack(spacing: 5 * scale) {
                    Text(verbatim: player.name).font(.heading(17 * scale))
                        .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.58)
                    HStack(spacing: 3 * scale) {
                        CountedScore(value: player.score)
                        Text("/ \(room.total)")
                    }.font(.gameLabel(16 * scale)).lineLimit(1).minimumScaleFactor(0.7)
                }
                .padding(.horizontal, 4 * scale).padding(.top, 14 * scale)
                .padding(.bottom, tv ? 10 * scale : 0)
                .frame(maxWidth: .infinity, minHeight: CGFloat(136 - 16 * rank) * scale,
                       alignment: tv ? .bottom : .center)
                .background {
                    if tv {
                        let shape = RoundedRectangle(cornerRadius: 16 * scale, style: .continuous)
                        let top = rank == 1 ? 0xFFF4CA : rank == 2 ? 0xF3EAFF : 0xFFE6CB
                        let bottom = rank == 1 ? 0xFFDB77 : rank == 2 ? 0xDFC5FF : 0xFFE6CB
                        let lip = rank == 1 ? 0xE9B64D : rank == 2 ? 0xB599DC : 0xEAB585
                        shape.fill(LinearGradient(colors: [Color(rgb: top), Color(rgb: bottom)],
                                                  startPoint: .top, endPoint: .bottom))
                            .overlay(shape.strokeBorder(Color.ink.opacity(0.13), lineWidth: 2))
                            .background(shape.fill(Color(rgb: lip)).offset(y: 3))
                    } else {
                        Color.clear.panel(rank == 1 ? .sun : rank == 2 ? .lavender : Color(rgb: 0xFFE6CB), radius: 16 * scale)
                    }
                }
                .overlay(alignment: .top) {
                    Text("\(rank)").font(.scoreNumber(18 * scale)).foregroundStyle(.white)
                        .frame(width: (tv ? 25 : 32) * scale, height: (tv ? 25 : 32) * scale).background(Color.ink, in: Circle())
                        .offset(y: (tv ? -12 : -14) * scale)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text("Plats \(rank), \(player.name), \(player.score) av \(room.total) rätt"))
                .accessibilitySortPriority(Double(4 - rank))
                .offset(y: reduced || raised ? 0 : 16 * scale)
                .opacity(reduced || raised ? 1 : 0)
                .animation(reduced ? nil : .spring(duration: 0.46, bounce: 0.18)
                    .delay(Double(3 - rank) * 0.09), value: raised)
            }
        }
        .padding(.top, 16 * scale)
        .onAppear { raised = true }
    }
}

struct RoomAwards: View {
    let room: Room
    var scale: CGFloat = 1
    var wide = false
    var language: AppLanguage = .current

    var body: some View {
        if room.phase == .finished, let awards = room.awards, !awards.isEmpty {
            let layout = wide ? AnyLayout(HStackLayout(spacing: Space.row)) : AnyLayout(VStackLayout(spacing: Space.compact))
            layout {
                ForEach(awards, id: \.kind) { award in
                    VStack(alignment: .leading, spacing: 4 * scale) {
                        Label(award.title(in: language), systemImage: award.kind == "fastest" ? "bolt.fill" : "star.fill")
                            .font(.gameLabel(15 * scale)).foregroundStyle(Color.accentPlum)
                        HStack {
                            Text(verbatim: award.winners(in: language)).font(.heading(18 * scale)).lineLimit(2).minimumScaleFactor(0.65)
                                .accessibilityLabel(award.names.joined(separator: ", "))
                            Spacer(minLength: 4)
                            Text(award.detail(in: language)).font(.gameLabel(14 * scale)).foregroundStyle(Color.muted)
                                .lineLimit(1).minimumScaleFactor(0.75).layoutPriority(1)
                        }
                    }
                    .padding(10 * scale).panel(.white, radius: 16 * scale)
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}
