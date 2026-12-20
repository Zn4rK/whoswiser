import SwiftUI

/// A passive second screen. It receives the public room state and uses the
/// phone's existing question clock. No host controls or separate connection.
struct ExternalBoard: View {
    let room: Room
    let qr: UIImage?
    let clock: RoomQuestionClock?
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
                        ExternalQuestion(room: room, question: question, clock: clock, reconnecting: reconnecting)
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
        .allowsHitTesting(false)
    }

    private func lobby(_ scale: CGFloat) -> some View {
        HStack(spacing: 64) {
            VStack(spacing: 16) {
                Owl().frame(width: 170, height: 170)
                BrandTitle(size: 80)
                if reconnecting {
                    ReconnectingLabel()
                } else {
                    Text("SOFFQUIZ").tracking(4).font(.gameLabel(24)).foregroundStyle(Color.violet)
                }
                VStack(spacing: 18) {
                    HStack(spacing: Space.row) {
                        GameIcon.sofa.art(60)
                        Text(room.players.isEmpty ? "Vem tar första platsen?" : "\(room.players.count) i soffan")
                            .font(.heading(32)).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    if !room.players.isEmpty {
                        NamePages(names: room.players.map(\.name), width: 528, style: .roster)
                    }
                    if let voting = room.voting {
                        VStack(spacing: 8) {
                            HStack(spacing: 12) {
                                CategoryIcon(category: voting.leaders.first?.category, size: 40)
                                Text(voting.summary).font(.heading(26)).foregroundStyle(Color.violet)
                                    .lineLimit(2).minimumScaleFactor(0.64)
                            }
                            Text("\(room.questionCount) · \(voting.voters) har röstat").font(.gameLabel(24))
                        }
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 12).frame(width: 528, height: 116).panel(.mist)
                    }
                }
                .frame(width: 600, height: 304).panel(radius: 40)
            }
            .frame(width: 600)
            VStack(spacing: 16) {
                Text("Skanna för att\nspela och rösta")
                    .font(.heading(36)).multilineTextAlignment(.center)
                if let qr {
                    // RoomQR rounds module widths in physical display pixels.
                    RoomQR(image: qr, code: room.code, side: 324)
                        .environment(\.displayScale, max(0.1, displayScale * scale))
                }
                VStack(spacing: 4) {
                    if qr != nil { Text("Eller öppna").font(.gameText(23)) }
                    Text(verbatim: Settings.origin.appending(path: "play").formatted(.url.scheme(.never).port(.always)))
                        .font(.heading(25)).lineLimit(1).minimumScaleFactor(0.64)
                    Text(verbatim: room.code).tracking(7).font(.scoreNumber(54))
                        .foregroundStyle(Color.sun).accessibilityIdentifier("airplay-code")
                }
            }
            .foregroundStyle(Color.white)
            .padding(.horizontal, 30)
            .frame(width: 488, height: 648).panel(.violet, radius: 40)
        }
    }

    private var winner: String {
        guard let first = room.players.first else { return "Quizet är slut!" }
        return room.players.dropFirst().first?.score == first.score ? "Delad seger!" : "\(first.name) vinner!"
    }

    private var podium: some View {
        VStack(spacing: 16) {
            if reconnecting {
                ReconnectingLabel()
            } else {
                HStack(spacing: Space.item) {
                    GameIcon.trophy.art(54)
                    Text("SLUTRESULTAT").tracking(3).font(.gameLabel(24)).foregroundStyle(Color.violet)
                }
            }
            Text(verbatim: winner).font(.welcomeHeadline(56)).lineLimit(1).minimumScaleFactor(0.62)
            let count = room.players.count
            if count > 0 {
                TVPages(count: (count + 4) / 5) { page in
                    VStack(spacing: 12) {
                        ForEach(room.players.indices.dropFirst(page * 5).prefix(5), id: \.self) { i in
                            let player = room.players[i]
                            let rank = (room.players.firstIndex { $0.score == player.score } ?? i) + 1
                            HStack(spacing: 20) {
                                Text("\(rank)").font(.scoreNumber(27)).foregroundStyle(.white)
                                    .frame(width: 44, height: 44).background(Color.violet, in: Circle())
                                Text(verbatim: player.name).font(.gameLabel(30)).lineLimit(1).minimumScaleFactor(0.65)
                                Spacer()
                                Text("\(player.score) / \(room.total)").font(.scoreNumber(30))
                            }
                            .padding(.horizontal, 22).frame(height: 68)
                            .panel(rank == 1 ? .sun : .mist, radius: 32)
                        }
                    }
                }.frame(height: CGFloat(min(5, count) * 80 - 12), alignment: .top)
            }
            if count > 5 {
                Text("\(count) spelare").font(.gameLabel(24)).foregroundStyle(Color.muted)
            }
        }
        .frame(width: 820)
        .padding(32).panel(radius: 40)
    }
}

private struct ExternalQuestion: View {
    let room: Room
    let question: Question
    let clock: RoomQuestionClock
    let reconnecting: Bool
    @State private var opened: ContinuousClock.Instant?

    var body: some View {
        let title = TopicHeading(question, content: CGSize(width: 822, height: 648), compact: true, size: 1.8)
        let started = room.phase == .reveal || opened == clock.start || ContinuousClock.now >= clock.start
        TopicTimeline(start: clock.start, started: started) { motion in
            VStack(spacing: 16) {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 18) {
                        title.view(motion).offset(x: 133 * motion.travel)
                        Spacer(minLength: 0)
                        QuestionCounter(index: room.index, total: room.total, scale: 1.6, room: true)
                            .frame(maxWidth: 150).opacity(motion.question)
                        RoomTime(room: room, clock: clock, size: 76).opacity(motion.question)
                    }.frame(height: 76)
                    Text(question.question).font(.questionText(48))
                        .multilineTextAlignment(.leading).lineLimit(3).minimumScaleFactor(0.5)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                        .topicEntrance(motion.question).accessibilityHidden(!started)
                        .accessibilityIdentifier("question-text")
                }
                .padding(.horizontal, 32).padding(.vertical, 22)
                .frame(height: 260)
                .questionPaper(question.category, motion: motion, corner: 42)
                ForEach(0..<2, id: \.self) { row in
                    HStack(spacing: 16) {
                        ForEach(0..<2, id: \.self) { col in
                            let index = row * 2 + col
                            if question.options.indices.contains(index) {
                                option(index).topicEntrance(motion.answer(index))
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
        return HStack(spacing: 18) {
            AnswerKey(index: index, mark: correct ? "checkmark" : nil, size: 60)
            VStack(alignment: .leading, spacing: 5) {
                Text(question.options[index]).font(.answerText(34)).multilineTextAlignment(.leading)
                    .lineLimit(3).minimumScaleFactor(0.42)
                if !names.isEmpty {
                    NamePages(names: names, width: 442, style: correct ? .correct : .answer)
                        .layoutPriority(1)
                }
            }
            .frame(width: 442, height: 102, alignment: .leading)
        }
        .frame(width: 568, height: 124).panel(correct ? .sea : .white, radius: 32)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("airplay-option-\(index)")
    }

    @ViewBuilder private var summary: some View {
        if reconnecting {
            ReconnectingLabel()
        } else if room.phase == .reveal {
            let missed = room.names(for: nil)
            HStack(spacing: 24) {
                HStack(spacing: 16) {
                    if let fact = room.details?.explanation, !fact.isEmpty {
                        Text(fact).font(.gameText(24)).lineLimit(3).minimumScaleFactor(0.58)
                    }
                    VStack(spacing: 2) {
                        if let level = room.details?.level { Text(level) }
                        Text("\(room.numberCorrect) av \(room.players.count) rätt")
                    }
                    .font(.gameLabel(23)).foregroundStyle(Color.violet).fixedSize()
                }
                .padding(.horizontal, 20).frame(width: 748, height: 92).panel()
                if missed.isEmpty {
                    scores(width: 380)
                } else {
                    VStack(spacing: 8) {
                        Text("Inget svar").font(.gameLabel(23)).foregroundStyle(Color.muted)
                        NamePages(names: missed, width: 380, style: .answer)
                    }
                    .frame(width: 380)
                }
            }
        } else {
            HStack {
                Label("\(room.answered) av \(room.players.count) har svarat", systemImage: "person.2.fill")
                    .font(.gameLabel(30)).foregroundStyle(Color.violet).pop(on: room.answered)
                Spacer(minLength: 0)
                scores(width: 740)
            }
        }
    }

    private func scores(width: CGFloat) -> some View {
        NamePages(names: room.players.map { "\($0.name) · \($0.score)" }, width: width, style: .roster)
    }
}

private struct ReconnectingLabel: View {
    var body: some View {
        Label("Återansluter …", systemImage: "wifi.exclamationmark")
            .font(.gameLabel(25)).foregroundStyle(Color.violet)
            .accessibilityIdentifier("airplay-reconnecting")
    }
}

/// Keep each name intact. Page only the overflowing rows, without a scroll
/// view, so every guest can see where they landed from across the room.
private struct NamePages: View {
    enum Style { case roster, answer, correct }
    let names: [String]
    let width: CGFloat
    let style: Style

    private var size: CGFloat { style == .roster ? 25 : 23 }
    private var height: CGFloat { style == .roster ? 52 : 38 }

    private func color(_ index: Int) -> Color {
        switch style {
        case .correct: return .white
        case .answer: return .mist
        case .roster: return [Color.sea, .sun, Color(rgb: 0xD4C1FF), .coral][index % 4]
        }
    }

    private var pages: [[Int]] {
        let font = ReadingType.label.font(size)
        var rows: [[Int]] = []
        var used: CGFloat = 0
        for index in names.indices {
            let text = (names[index] as NSString).size(withAttributes: [.font: font])
            let length = ceil(text.width) + 30
            if rows.isEmpty || used + length > width {
                rows.append([])
                used = 0
            }
            rows[rows.count - 1].append(index)
            used += length + 10
        }
        return rows
    }

    var body: some View {
        let rows = pages
        TVPages(count: rows.count) { page in
            HStack(spacing: 10) {
                ForEach(rows[page], id: \.self) { index in
                    Text(verbatim: names[index]).font(.gameLabel(size))
                        .lineLimit(1).minimumScaleFactor(0.55)
                        .padding(.horizontal, 14).frame(height: height)
                        .background(color(index), in: Capsule())
                }
            }
        }
        .frame(width: width, height: height, alignment: style == .roster ? .center : .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(names.joined(separator: " · "))
    }
}

private struct TVPages<Content: View>: View {
    let count: Int
    @ViewBuilder let content: (Int) -> Content
    @State private var page = 0

    var body: some View {
        if count > 0 {
            content(page % count)
                .task(id: count) {
                    page = 0
                    guard count > 1 else { return }
                    while !Task.isCancelled {
                        do { try await Task.sleep(for: .seconds(2.6)) }
                        catch { return }
                        page = (page + 1) % count
                    }
                }
        }
    }
}
