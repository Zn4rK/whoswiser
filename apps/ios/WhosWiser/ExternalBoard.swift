import SwiftUI

/// A passive second screen. It receives the public room state and uses the
/// phone's existing question clock. No host controls or separate connection.
struct ExternalBoard: View {
    let room: Room
    let qr: UIImage?
    let clock: RoomQuestionClock?
    let origin: URL
    let reconnecting: Bool
    @Environment(\.displayScale) private var displayScale

    var body: some View {
        // Keep 5% clear for overscan at any TV resolution. Extend the moving
        // backdrop to the edges even on a 4:3 projector or an ultrawide panel.
        GeometryReader { screen in
            let scale = min(screen.size.width / 1280, screen.size.height / 720)
            Group {
                switch room.phase {
                case .lobby: lobby(scale)
                case .question, .reveal:
                    if let question = room.question, let clock {
                        if let map = room.map {
                            ExternalMapQuestion(room: room, question: question, map: map, clock: clock,
                                                reconnecting: reconnecting)
                                .id("\(room.gameNumber)-\(room.index)")
                        } else {
                            ExternalQuestion(room: room, question: question, clock: clock, reconnecting: reconnecting)
                        }
                    } else { ReconnectingLabel() }
                case .finished: podium
                }
            }
            .frame(width: 1152, height: 648)
            .foregroundStyle(Color.ink)
            .accessibilityElement(children: .contain)
            .accessibilityIdentifier("airplay-\(room.phase.rawValue)")
            .scaleEffect(scale)
            .position(x: screen.size.width / 2, y: screen.size.height / 2)
        }
        .background { MirroredBackdrop() }
        .environment(\.locale, room.boardLanguage.locale)
        .allowsHitTesting(false)
    }

    private func lobby(_ scale: CGFloat) -> some View {
        HStack(spacing: 64) {
            VStack(spacing: 16) {
                Owl().frame(width: 170, height: 170)
                BrandTitle(size: 68)
                if reconnecting {
                    ReconnectingLabel()
                } else {
                    Text("SOFFQUIZ").tracking(4).font(.questionText(25)).foregroundStyle(Color.accentPlum)
                }
                VStack(spacing: 18) {
                    HStack(spacing: Space.row) {
                        GameIcon.sofa.art(60)
                        Group {
                            if room.players.isEmpty { Text("Vem tar första platsen?") }
                            else { Text("\(room.players.count) i soffan") }
                        }
                            .font(.heading(32)).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    if !room.players.isEmpty {
                        NamePages(names: room.players.map(\.name), width: 528, style: .roster)
                    }
                    if let quiz = room.quiz {
                        HStack(spacing: Space.row) {
                            QuizSymbol(kind: quiz.kind)
                            VStack(alignment: .leading, spacing: 6) {
                                Text(verbatim: quiz.title).font(.heading(26)).foregroundStyle(Color.accentPlum)
                                    .lineLimit(2).minimumScaleFactor(0.65)
                                Text(room.questionCount(in: room.boardLanguage)).font(.gameLabel(24))
                            }
                        }
                        .padding(.horizontal, 12).frame(width: 528, height: 116).panel(.mist)
                    } else if let voting = room.voting {
                        VStack(spacing: 8) {
                            HStack(spacing: 12) {
                                CategoryIcon(category: voting.leaders.first?.category, size: 40)
                                Text(voting.summary(in: room.boardLanguage)).font(.heading(26)).foregroundStyle(Color.accentPlum)
                                    .lineLimit(2).minimumScaleFactor(0.64)
                            }
                            HStack(spacing: 10) {
                                Text("\(room.questionCount(in: room.boardLanguage)) · \(voting.voters) har röstat")
                                if room.maps == true {
                                    Label("Kartfrågor", systemImage: "map.fill").foregroundStyle(Color.accentPlum)
                                }
                            }.font(.gameLabel(24)).lineLimit(1).minimumScaleFactor(0.7)
                        }
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 12).frame(width: 528, height: 116).panel(.mist)
                    }
                }
                .frame(width: 600, height: 304).panel(radius: 48)
            }
            .frame(width: 600)
            VStack(spacing: 22) {
                Text(room.quiz == nil ? LocalizedStringKey("Skanna för att\nspela och rösta") : "Skanna för att spela")
                    .font(.heading(36)).multilineTextAlignment(.center)
                if let qr {
                    // RoomQR rounds module widths in physical display pixels.
                    RoomQR(image: qr, code: room.code, side: 324)
                        .environment(\.displayScale, max(0.1, displayScale * scale))
                }
                VStack(spacing: 4) {
                    Text("Ange koden i appen eller på").font(.gameText(23))
                        .lineLimit(1).minimumScaleFactor(0.8)
                    Text(verbatim: origin.appending(path: "play").formatted(.url.scheme(.never).port(.always)))
                        .font(.heading(25)).lineLimit(2).minimumScaleFactor(0.64).multilineTextAlignment(.center)
                    Text(verbatim: room.code).tracking(7).font(.scoreNumber(49))
                        .padding(.leading, 7).padding(.horizontal, 32).frame(height: 68)
                        .background(.white, in: Capsule()).padding(.top, 8)
                        .accessibilityIdentifier("airplay-code")
                }
            }
            .foregroundStyle(Color.ink)
            .padding(.horizontal, 30)
            .frame(width: 488, height: 648).feature(.rose, source: .center, radius: 48)
        }
    }

    private var podium: some View {
        VStack(spacing: 32) {
            if reconnecting { ReconnectingLabel() }
            HStack(spacing: 44) {
                RoomFinaleHeader(room: room, scale: 1.67, tv: true).frame(width: 424)
                VStack(spacing: 16) {
                    let count = room.players.count
                    ScorePodium(room: room, scale: count > 3 ? 2.08 : 2.2, tv: true)
                    if count > 3 {
                        TVPages(count: (count - 2) / 2, interval: .milliseconds(3600)) { page in
                            VStack(spacing: 10) {
                                ForEach(room.players.indices.dropFirst(3 + 2 * page).prefix(2), id: \.self) { i in
                                    let player = room.players[i]
                                    let rank = room.rank(at: i)
                                    HStack(spacing: 20) {
                                        Text("\(rank)").font(.scoreNumber(25)).foregroundStyle(Color.ink)
                                            .frame(width: 40, height: 40).background(Color(rgb: 0xDFC5FF), in: Circle())
                                        Text(verbatim: player.name).font(.gameLabel(28)).lineLimit(1).minimumScaleFactor(0.6)
                                        Spacer()
                                        Text("\(player.score) / \(room.total)").font(.scoreNumber(28))
                                    }
                                    .padding(.horizontal, 18).frame(height: 58)
                                    .panel(rank == 1 ? .sun : .white, radius: 24)
                                }
                            }
                        }
                        .frame(height: count > 4 ? 126 : 58, alignment: .top)
                        if count > 5 {
                            Text("\(count) spelare").font(.gameLabel(23)).foregroundStyle(Color.muted)
                        }
                    }
                }
            }
            RoomAwards(room: room, scale: 1.65, wide: true, language: room.boardLanguage)
        }
    }
}

/// Render only the public geometry on the remote display. Names are native
/// and numbered in the same order as the server's nearest-first ranking.
private struct ExternalMapQuestion: View {
    let room: Room
    let question: Question
    let map: RoomMap
    let clock: RoomQuestionClock
    let reconnecting: Bool
    @State private var opened = false

    var body: some View {
        let revealed = room.phase == .reveal
        let started = revealed || opened || ContinuousClock.now >= clock.start
        let title = TopicHeading(question, content: CGSize(width: 530, height: 420), compact: true,
                                 size: 1.5, language: room.boardLanguage)
        TopicTimeline(start: clock.start, started: started) { motion in
            HStack(spacing: 24) {
                QuizMap(drawing: .init(map: map, revealed: revealed, shared: true, interactive: false),
                        language: room.boardLanguage)
                    .frame(width: 554, height: 648).opacity(motion.question)
                VStack(alignment: .leading, spacing: 12) {
                    HStack {
                        QuestionCounter(index: room.index, total: room.total, scale: 1.55, room: true)
                        Spacer()
                        if reconnecting { ReconnectingLabel() }
                        RoomTime(room: room, clock: clock, size: 66)
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        title.view(motion)
                        Text(question.question).font(.questionText(35)).lineLimit(3).minimumScaleFactor(0.66)
                            .topicEntrance(motion.question)
                        Text("1 poäng inom \(map.radiusKm) km").font(.gameLabel(23)).foregroundStyle(Color.muted)
                            .opacity(motion.question)
                    }
                    .padding(22).frame(maxWidth: .infinity, alignment: .leading).questionPanel(motion, radius: 32)
                    if revealed {
                        result
                    } else {
                        Label("\(room.answered) av \(room.players.count) har svarat", systemImage: "person.2.fill")
                            .font(.questionText(29)).foregroundStyle(Color.accentPlum)
                            .padding(22).panel().pop(on: room.answered).opacity(motion.question)
                        NamePages(names: room.players.map(\.name), width: 574, style: .roster)
                            .opacity(motion.question)
                    }
                }.frame(width: 574)
            }
        }
        .task {
            try? await Task.sleep(until: clock.start, clock: .continuous)
            if !Task.isCancelled { opened = true }
        }
    }

    @ViewBuilder private var result: some View {
        if let target = map.target {
            Label(target.name, systemImage: "mappin.circle.fill")
                .font(.heading(32)).lineLimit(1).minimumScaleFactor(0.65)
        }
        if let fact = room.details?.explanation {
            Text(verbatim: fact).font(.gameText(23)).lineLimit(3).minimumScaleFactor(0.73)
        }
        let guesses = room.revealedGuesses
        if guesses.isEmpty {
            Text("Inget svar").font(.gameLabel(25))
        } else {
            Text("Närmast först").font(.gameLabel(21)).foregroundStyle(Color.accentPlum)
            TVPages(count: (guesses.count + 2) / 3, interval: .milliseconds(3500)) { page in
                VStack(spacing: 8) {
                    ForEach(guesses.indices.dropFirst(3 * page).prefix(3), id: \.self) { i in
                        MapGuessRow(index: i, guess: guesses[i], tv: true, language: room.boardLanguage)
                    }
                }
            }
            .frame(height: CGFloat(min(3, guesses.count) * 63 - 8), alignment: .top)
        }
    }
}

private struct ExternalQuestion: View {
    let room: Room
    let question: Question
    let clock: RoomQuestionClock
    let reconnecting: Bool
    @State private var opened: ContinuousClock.Instant?

    var body: some View {
        // Keep the last five seconds' owl inside the clock slot, clear of the counter.
        // Reserve both slots during the intro so the topic lands without a layout shift.
        let clockWidth: CGFloat = 144
        let counterWidth: CGFloat = room.total >= 1000 ? 230 : 154
        let trailingWidth = clockWidth + counterWidth + 2 * 18
        let titleWidth = 1152 - 2 * 32 - trailingWidth
        let title = TopicHeading(question, content: CGSize(width: titleWidth, height: 648), compact: true, size: 1.8, language: room.boardLanguage)
        // Give a third line to longer questions, keeping all four answers at
        // the same positions before and after the names are revealed.
        let font = ReadingType.question.font(53)
        let bounds = (question.question as NSString).boundingRect(
            with: CGSize(width: 1088, height: CGFloat.greatestFiniteMagnitude),
            options: .usesLineFragmentOrigin, attributes: [.font: font], context: nil)
        let tall = bounds.height > 2 * font.lineHeight + 1
        let started = room.phase == .reveal || opened == clock.start || ContinuousClock.now >= clock.start
        TopicTimeline(start: clock.start, started: started) { motion in
            VStack(spacing: 16) {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 18) {
                        title.view(motion).offset(x: trailingWidth / 2 * motion.travel)
                        QuestionCounter(index: room.index, total: room.total, scale: 1.6, room: true)
                            .frame(width: counterWidth, alignment: .trailing).opacity(motion.question)
                        RoomTime(room: room, clock: clock, size: 76)
                            .frame(width: clockWidth, alignment: .trailing).opacity(motion.question)
                    }.frame(height: 76)
                    Text(question.question).font(Font(font))
                        .multilineTextAlignment(.leading).lineLimit(3).minimumScaleFactor(0.5)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                        .topicEntrance(motion.question).accessibilityHidden(!started)
                        .accessibilityIdentifier("question-text")
                }
                .padding(.horizontal, 32).padding(.vertical, tall ? 16 : 22)
                .frame(height: tall ? 300 : 260)
                .questionPanel(motion, radius: 42)
                ForEach(0..<2, id: \.self) { row in
                    HStack(spacing: 16) {
                        ForEach(0..<2, id: \.self) { col in
                            let index = row * 2 + col
                            if question.options.indices.contains(index) {
                                option(index).frame(width: 568, height: tall ? 104 : 124)
                                    .topicEntrance(motion.answer(index))
                            }
                        }
                    }.accessibilityHidden(!started)
                }
                summary.frame(height: 92).opacity(motion.question)
            }
        }
        .task(id: clock.start) {
            // The paused timeline still needs a wake-up when Reduce Motion is on.
            try? await Task.sleep(until: clock.start, clock: .continuous)
            if !Task.isCancelled { opened = clock.start }
        }
    }

    private func option(_ index: Int) -> some View {
        let correct = room.phase == .reveal && room.correctChoice == index
        let names = room.names(for: index)
        let dimmed = room.phase == .reveal && !correct
        return HStack(spacing: 18) {
            AnswerKey(index: index, mark: correct ? .right : nil, size: 60, celebrate: correct)
                .opacity(dimmed ? 0.72 : 1)
            VStack(alignment: .leading, spacing: 5) {
                Text(question.options[index]).font(.answerText(35)).multilineTextAlignment(.leading)
                    .foregroundStyle(dimmed ? Color.muted : Color.ink)
                    .lineLimit(3).minimumScaleFactor(0.42)
                if !names.isEmpty {
                    NamePages(names: names, width: 442, style: correct ? .correct : .answer)
                        .layoutPriority(1)
                }
            }
            .frame(width: 442, alignment: .leading)
            .padding(.vertical, 6)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            if dimmed {
                RoundedRectangle(cornerRadius: 32, style: .continuous).fill(.white.opacity(names.isEmpty ? 0.68 : 0.85))
            } else {
                Color.clear.answerPanel(correct ? .right : nil, radius: 32)
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("airplay-option-\(index)")
    }

    @ViewBuilder private var summary: some View {
        if reconnecting {
            ReconnectingLabel()
        } else if room.phase == .reveal {
            let missed = room.names(for: nil)
            let fact = room.details?.explanation ?? ""
            HStack(spacing: 20) {
                HStack(spacing: 14) {
                    if !fact.isEmpty {
                        Text(fact).font(.gameText(25)).lineLimit(3).minimumScaleFactor(0.55)
                    }
                    HStack(spacing: 10) {
                        CategoryIcon(category: "Teknik och uppfinningar", size: 40)
                        if let level = room.details?.level(in: room.boardLanguage) {
                            Text(level).font(.questionText(23)).foregroundStyle(Color.accentPlum)
                                .padding(.horizontal, 14).padding(.vertical, 5)
                                .background(Color.mist, in: Capsule())
                        }
                        Text("\(room.numberCorrect) av \(room.players.count) rätt")
                            .font(.gameLabel(23)).foregroundStyle(Color.muted)
                    }
                    .fixedSize()
                }
                .padding(.horizontal, 18).padding(.vertical, 8)
                .frame(maxWidth: fact.isEmpty ? nil : 636, minHeight: fact.isEmpty ? 58 : 82,
                       maxHeight: fact.isEmpty ? 58 : 92, alignment: .leading)
                .panel(radius: 30)
                Spacer(minLength: 0)
                if missed.isEmpty {
                    scores(width: fact.isEmpty ? 740 : 496)
                } else {
                    VStack(spacing: 5) {
                        Text("Inget svar").font(.gameLabel(23)).foregroundStyle(Color.muted)
                        NamePages(names: missed, width: 440, style: .missed)
                    }
                    .frame(width: 472, height: 82).panel(radius: 30)
                }
            }
        } else {
            HStack {
                Label("\(room.answered) av \(room.players.count) har svarat", systemImage: "person.2.fill")
                    .font(.questionText(29)).foregroundStyle(Color.accentPlum)
                    .padding(.horizontal, 24).frame(height: 58)
                    .background(.white, in: Capsule()).pop(on: room.answered)
                Spacer(minLength: 0)
                scores(width: 740)
            }
        }
    }

    private func scores(width: CGFloat) -> some View {
        NamePages(names: room.players.map(\.name), width: width, style: .roster, scores: room.players.map(\.score))
    }
}

private struct ReconnectingLabel: View {
    var body: some View {
        Label("Återansluter …", systemImage: "wifi.exclamationmark")
            .font(.gameLabel(25)).foregroundStyle(Color.accentPlum)
            .accessibilityIdentifier("airplay-reconnecting")
    }
}

/// Keep each name intact. Page only the overflowing rows, without a scroll
/// view, so every guest can see where they landed from across the room.
private struct NamePages: View {
    enum Style { case roster, answer, correct, missed }
    let names: [String]
    let width: CGFloat
    let style: Style
    var scores: [Int]? = nil

    private func score(at index: Int) -> Int? {
        guard let scores, scores.indices.contains(index) else { return nil }
        return scores[index]
    }

    private func label(_ index: Int) -> String {
        guard let score = score(at: index) else { return names[index] }
        return "\(names[index]) · \(score)"
    }

    private var size: CGFloat { scores != nil ? 23 : style == .roster ? 28 : 25 }
    private var height: CGFloat { scores != nil ? 54 : style == .roster ? 60 : 40 }
    private var alignment: Alignment {
        if scores != nil { return .trailing }
        return style == .roster || style == .missed ? .center : .leading
    }

    private func badgeWidth(_ score: Int) -> CGFloat {
        let font = ReadingType.heading.font(24)
        return max(40, ceil((String(score) as NSString).size(withAttributes: [.font: font]).width) + 22)
    }

    private func color(_ index: Int) -> Color {
        switch style {
        case .correct: return .white
        case .answer, .missed: return .mist
        case .roster: return .roomPlayer(names[index])
        }
    }

    private let leading: CGFloat = 14
    private var trailing: CGFloat { scores == nil ? 14 : 6 }
    private let scoreGap: CGFloat = 8
    private let gap: CGFloat = 10

    private var pages: [[Int]] {
        let font = ReadingType.label.font(size)
        let edge = leading + trailing
        var rows: [[Int]] = []
        var used: CGFloat = 0
        for index in names.indices {
            let text = (names[index] as NSString).size(withAttributes: [.font: font])
            let badge = score(at: index).map { badgeWidth($0) + scoreGap } ?? 0
            let length = ceil(text.width) + edge + badge
            if rows.isEmpty || used + length > width {
                rows.append([])
                used = 0
            }
            rows[rows.count - 1].append(index)
            used += length + gap
        }
        return rows
    }

    var body: some View {
        let rows = pages
        TVPages(count: rows.count) { page in
            HStack(spacing: gap) {
                ForEach(rows[page], id: \.self) { index in
                    HStack(spacing: scoreGap) {
                        Text(verbatim: names[index]).font(.gameLabel(size))
                            .lineLimit(1).minimumScaleFactor(0.55)
                        if let score = score(at: index) {
                            Text(String(score)).font(.scoreNumber(24))
                                .frame(width: badgeWidth(score), height: 40)
                                .background(.white.opacity(0.8), in: Capsule())
                        }
                    }
                    .padding(.leading, leading).padding(.trailing, trailing)
                    .frame(height: height)
                    .background(color(index), in: Capsule())
                }
            }
        }
        .frame(width: width, height: height, alignment: alignment)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(names.indices.map(label).joined(separator: " · "))
    }
}

private struct TVPages<Content: View>: View {
    let count: Int
    var interval: Duration = .milliseconds(2600)
    @ViewBuilder let content: (Int) -> Content
    @State private var page = 0

    var body: some View {
        if count > 0 {
            content(page % count)
                .task(id: count) {
                    page = 0
                    guard count > 1 else { return }
                    while !Task.isCancelled {
                        do { try await Task.sleep(for: interval) }
                        catch { return }
                        page = (page + 1) % count
                    }
                }
        }
    }
}
