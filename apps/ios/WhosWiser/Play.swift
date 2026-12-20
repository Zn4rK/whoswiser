import SwiftUI

struct PlayView: View {
    let path: String
    let opponent: String?
    let opening: OpeningQuestion?
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss
    @State private var question: Question?
    @State private var started = false
    @State private var result: Verdict?
    @State private var choice: Int?
    @State private var submission: UUID?
    @State private var impact = UIImpactFeedbackGenerator(style: .light)
    @State private var feedback = UINotificationFeedbackGenerator()
    private var locked: Bool { submission != nil }
    @State private var failed = false
    @State private var failedAnswer = false
    @State private var reportSheet = false
    @State private var reported = false
    @State private var revealNumber = 0
    @State private var openingNext = false
    @State private var deadline = ContinuousClock.now
    @State private var showExit = false
    @Environment(\.accessibilityReduceMotion) private var reduced

    private var pool: Bool { path.hasPrefix("pool/") }

    init(path: String, opponent: String?, opening: OpeningQuestion?) {
        self.path = path
        self.opponent = opponent
        self.opening = opening
        if let opening {
            _question = State(initialValue: opening.value)
            _started = State(initialValue: opening.start <= .now)
            _deadline = State(initialValue: opening.start.advanced(by: .milliseconds(opening.value.timeLimitMs)))
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) {
                Button {
                    if result != nil || failed { dismiss() } else { showExit = true }
                } label: {
                    Image(systemName: "xmark").font(.system(size: 18, weight: .medium)).frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22)
                }.accessibilityLabel("Avsluta")
                Spacer()
                if let question { status(question) }
            }
            .frame(height: 52)
            .overlay {
                if let question { QuestionCounter(index: question.index, total: question.total) }
            }
            .padding(.horizontal, Space.page).padding(.vertical, Space.compact)
            if let question {
                GeometryReader { geo in
                    let compact = geo.size.height < 630
                    let inset = compact ? Space.item : Space.card
                    let width = max(1, geo.size.width - Space.page * 2)
                    let title = TopicHeading(question, content: CGSize(width: width - 2 * inset, height: geo.size.height),
                                             compact: geo.size.height < 400 && width > 460, size: compact ? 0.94 : 1)
                    let start = deadline.advanced(by: .milliseconds(-question.timeLimitMs))
                    TopicTimeline(start: start, started: started) { motion in
                        ScrollView {
                            VStack(spacing: compact ? Space.item : Space.card) {
                                VStack(spacing: compact ? Space.item : Space.row) {
                                    title.view(motion)
                                    Text(question.question)
                                        .accessibilityIdentifier("question-text")
                                        .font(.questionText(compact || question.question.count > 85 ? 22 : 24))
                                        .lineSpacing(compact ? 1 : 2)
                                        .multilineTextAlignment(.center).foregroundStyle(Color.ink)
                                        .lineLimit(compact ? 6 : 8).minimumScaleFactor(0.78)
                                        .frame(maxWidth: .infinity, maxHeight: compact ? 130 : 224)
                                        .topicEntrance(motion.question).accessibilityHidden(!started)
                                }
                                .padding(inset).frame(width: width).frame(minHeight: compact ? 174 : 208)
                                .questionPaper(question.category, motion: motion)
                                VStack(spacing: compact ? Space.compact : Space.item) {
                                    ForEach(question.options.indices, id: \.self) { i in
                                        option(question, i, compact: compact)
                                            .topicEntrance(motion.answer(i))
                                    }
                                }
                                .accessibilityHidden(!started)
                                if failedAnswer {
                                    Button {
                                        guard failedAnswer else { return }
                                        failedAnswer = false
                                        submission = UUID()
                                    } label: {
                                        ActionLabel("Skicka svaret igen", "arrow.clockwise", .sun)
                                    }
                                }
                                if let result { details(result) }
                            }
                            .frame(width: width)
                            .padding(.horizontal, Space.page).padding(.top, Space.item).padding(.bottom, Space.bottom)
                        }
                        .scrollDisabled(!started)
                        .id(question.startsAt)
                    }
                }
            } else if failed {
                RetryView { revealNumber += 1 }.panel().padding()
            } else {
                Spacer()
                Label("Hämtar frågan …", systemImage: "questionmark.bubble")
                    .font(.gameBody).foregroundStyle(Color.muted)
                Spacer()
            }
        }
        .frame(maxWidth: Layout.pageLimit).frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.paper.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .buttonStyle(Press())
        .task(id: revealNumber) { await reveal() }
        .task(id: submission) {
            guard let submission, let question, result == nil, !failedAnswer else { return }
            await send(question, attempt: submission)
        }
        .confirmationDialog("Tiden fortsätter om du lämnar frågan.", isPresented: $showExit, titleVisibility: .visible) {
            Button("Lämna frågan", role: .destructive) { dismiss() }
            Button("Fortsätt spela", role: .cancel) {}
        }
        .sheet(isPresented: $reportSheet) {
            if let result { ReportView(id: result.questionId, reported: $reported) }
        }
    }

    @ViewBuilder private func status(_ q: Question) -> some View {
        if let result {
            VStack(spacing: 0) {
                Text(result.correct ? "Rätt!" : result.timedOut ? "Tiden är ute" : "Fel svar")
                    .font(.heading(16)).lineLimit(2)
                if !result.timedOut { Text(seconds(result.elapsedMs)).font(.gameText(13)).monospacedDigit().lineLimit(1) }
            }.foregroundStyle(Color.ink).multilineTextAlignment(.center).minimumScaleFactor(0.78)
                .frame(width: 72, height: 50)
                .panel(result.correct ? .sea : result.timedOut ? .sun : .coral, radius: 18)
                .accessibilityElement(children: .combine).accessibilityIdentifier("verdict")
                .pop(on: result.correct)
        } else if locked {
            Text(failedAnswer ? "Avbrott" : choice == nil ? "Tiden är ute" : "Svar valt")
                .font(.gameLabel(15)).lineLimit(2).minimumScaleFactor(0.78)
                .multilineTextAlignment(.center).foregroundStyle(Color.ink)
                .frame(width: 72, height: 50).panel(.butter, radius: 18)
        } else {
            CountdownRing(deadline: deadline, limitMs: q.timeLimitMs)
        }
    }

    private func option(_ q: Question, _ i: Int, compact: Bool) -> some View {
        let right = result?.correctChoice == i
        let picked = choice == i
        let color: Color = right ? .sea : picked ? (result == nil ? .sun : .coral) : .white
        let mark = right ? "checkmark" : result == nil ? "checkmark.circle.fill" : "xmark"
        return Button {
            guard started, !locked, question?.index == q.index, question?.round == q.round else { return }
            choice = ContinuousClock.now < deadline ? i : nil
            submission = UUID()
            impact.impactOccurred()
            feedback.prepare()
        } label: {
            HStack(spacing: Space.item) {
                AnswerKey(index: i, mark: right || picked ? mark : nil, size: compact ? 32 : 36)
                Text(q.options[i]).font(.answerText(compact ? 17 : 18)).lineSpacing(1).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if opponent != nil {
                    Avatar(name: opponent, size: 30).opacity(result?.opponent?.choice == i ? 1 : 0)
                }
            }.padding(.horizontal, Space.row).padding(.vertical, compact ? Space.compact : Space.item)
                .frame(minHeight: compact ? 52 : 64)
                .panel(color, radius: Layout.buttonRadius)
        }
        .buttonStyle(AnswerPress())
        .disabled(!started || locked).accessibilityIdentifier("option-\(i)")
        .accessibilityLabel(q.options[i])
        .accessibilityValue(right ? "Rätt svar" : picked ? (result == nil ? "Valt" : "Fel svar") : "")
        .opacity(result == nil || picked || right || result?.opponent?.choice == i ? 1 : 0.62)
        .animation(reduced ? nil : .easeOut(duration: 0.1), value: result != nil)
    }

    @ViewBuilder private func details(_ result: Verdict) -> some View {
        Button {
            guard !openingNext, self.result?.questionId == result.questionId else { return }
            impact.impactOccurred()
            if !result.done {
                openingNext = true
                revealNumber += 1
            } else if pool, let id = path.split(separator: "/").last {
                game.path = [.pool, .results(String(id))]
            } else { dismiss() }
        } label: {
            ActionLabel(openingNext ? "Hämtar frågan …" : result.done ? (pool ? "Se resultatet" : "Se ronden") : "Nästa fråga", "arrow.right", .sun)
        }.disabled(openingNext).padding(.top, Space.compact).accessibilityIdentifier("continue")
        VStack(alignment: .leading, spacing: Space.item) {
            if let explanation = result.explanation {
                HStack(alignment: .top, spacing: Space.item) {
                    Image(systemName: "lightbulb.fill").foregroundStyle(Color.sun).accessibilityHidden(true)
                    Text(explanation).font(.gameBody)
                }
            }
            if let stats = result.stats {
                let difficulty = ["easy": "Lätt", "medium": "Medel", "hard": "Svår"][stats.difficulty] ?? ""
                let share = stats.correctShare.map { "\(percent($0)) svarade rätt" } ?? "För få svar för statistik"
                Text("\(difficulty) • \(share)").font(.gameText(14))
            }
            if let source = result.source, let url = URL(string: source.url), url.scheme == "https" {
                Link(destination: url) { Label(source.title, systemImage: "link").underline().frame(minHeight: Layout.target) }
            }
            Button { reportSheet = true } label: {
                Label(reported ? "Rapporterad" : "Rapportera frågan", systemImage: "flag")
                    .frame(minHeight: Layout.target).contentShape(Rectangle())
            }.disabled(reported || openingNext)
        }.font(.gameLabel(15)).foregroundStyle(Color.ink).tint(.violet)
            .frame(maxWidth: .infinity, alignment: .leading).padding(Space.card).panel().arrive()
    }

    // Only the Worker decides when an answer is late. Compensate for device clock skew,
    // preserving elapsed time on resume, including when a previously seen slot is reopened.
    private func reveal() async {
        let first = revealNumber == 0 ? opening : nil
        failed = false
        do {
            let opened: OpeningQuestion
            if let first { opened = first }
            else { opened = try await game.api.post("\(path)/reveal") }
            try Task.checkCancellation()
            let start = opened.start
            // Keep the previous verdict in place until the next real question arrives.
            openingNext = false
            started = start <= .now
            result = nil
            choice = nil
            submission = nil
            failedAnswer = false
            reported = false
            deadline = start.advanced(by: .milliseconds(opened.value.timeLimitMs))
            question = opened.value
            impact.prepare()
            if start > .now { try await Task.sleep(until: start, clock: .continuous) }
            try Task.checkCancellation()
            started = true
            try await Task.sleep(until: deadline, clock: .continuous)
            try Task.checkCancellation()
            if !locked { submission = UUID() }
        } catch {
            guard !Task.isCancelled else { return }
            openingNext = false
            question = nil
            failed = true
            game.handle(error)
        }
    }

    private func send(_ q: Question, attempt: UUID) async {
        do {
            try await game.api.answer(path, round: q.round, index: q.index, choice: choice) { verdict in
                guard !Task.isCancelled, submission == attempt else { return }
                if result == nil {
                    feedback.notificationOccurred(verdict.correct ? .success : verdict.timedOut ? .warning : .error)
                }
                result = verdict
            }
        } catch {
            guard !Task.isCancelled, submission == attempt, result == nil else { return }
            failedAnswer = true
            game.handle(error)
        }
    }
}

extension View {
    func topicEntrance(_ progress: CGFloat) -> some View {
        // Reduced motion produces only the binary hidden and resting states.
        opacity(progress).offset(y: 14 * (1 - progress))
    }
}

/// Draw only while the heading moves. The owning screen wakes at start even
/// with Reduce Motion, or if the device skipped the last animation frame.
struct TopicTimeline<Content: View>: View {
    let start: ContinuousClock.Instant
    let started: Bool
    @ViewBuilder let content: (TopicMotion) -> Content
    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60, paused: started || reduced)) { _ in
            let remaining = started ? Duration.zero : ContinuousClock.now.duration(to: start)
            content(TopicMotion(remaining: remaining, reduced: reduced))
        }
    }
}

/// Measure once per viewport, outside the display-link timeline. The icon, label,
/// title words and underline remain mounted all the way through the verdict.
@MainActor
struct TopicHeading {
    let question: Question
    let words: [String]
    let lines: TopicLines
    let gap: CGFloat
    let lineHeight: CGFloat

    let compact: Bool
    let size: CGFloat
    private let titleFont, categoryFont: Font
    private let compactZoom: CGFloat
    private let categoryWidth: CGFloat
    private let topicWidth: CGFloat
    var restingHeight: CGFloat {
        compact ? max(lineHeight, 26 * size) + 8 * size : 46 * size + lineHeight * CGFloat(lines.rows.count)
    }

    init(_ question: Question, content: CGSize, compact: Bool = false, size: CGFloat = 1) {
        self.question = question
        self.compact = compact
        self.size = size
        let fontSize = (compact ? 19 : 22) * size
        let font = TopicType.title(fontSize)
        titleFont = Font(font)
        func width(_ word: String) -> CGFloat { ceil((word as NSString).size(withAttributes: [.font: font]).width) }
        words = question.topic.split(whereSeparator: { $0.isWhitespace }).map(String.init)
        lineHeight = ceil(font.lineHeight)
        gap = width(" ")
        let widths = words.map(width)
        let available = max(1, content.width)
        let caption = TopicType.category(15 * size)
        categoryFont = Font(caption)
        let label = (question.category as NSString).size(withAttributes: [.font: caption]).width
        categoryWidth = min(available * 0.44, ceil(label) + 37 * size)
        let reserved = compact ? categoryWidth + Space.row * size : 0
        lines = TopicLines(words: widths, gap: gap, width: available - reserved,
                           height: content.height, singleLine: compact)
        topicWidth = (widths.reduce(0, +) + gap * CGFloat(max(0, words.count - 1))) * lines.restingScale
        compactZoom = min(1.65, available / max(1, reserved + topicWidth))
    }

    func view(_ motion: TopicMotion) -> some View {
        let travel = motion.travel
        let scale = lines.restingScale + (compact ? 0 : (lines.zoom - lines.restingScale) * travel)
        let extra = max(0, scale - 1) * lineHeight * CGFloat(lines.rows.count) / 2
        let layout = compact ? AnyLayout(HStackLayout(spacing: Space.row * size)) : AnyLayout(VStackLayout(spacing: Space.compact * size))
        return VStack(spacing: (compact ? Space.detail : Space.compact) * size) {
            layout {
                HStack(spacing: Space.compact * size) {
                    CategoryIcon(category: question.category, size: 26 * size)
                        .scaleEffect(1 + (compact ? 0 : 0.55 * travel), anchor: .trailing)
                    Text(question.category).font(categoryFont).foregroundStyle(Color.muted)
                        .lineLimit(1).minimumScaleFactor(0.72).accessibilityIdentifier("room-category")
                }
                .frame(width: compact ? categoryWidth : nil)
                .padding(.horizontal, compact ? 0 : Space.row)
                .offset(y: -extra - (compact ? 0 : 10 * travel) + 6 * (1 - motion.eyebrow))
                .opacity(motion.eyebrow)
                VStack(spacing: 0) {
                    ForEach(lines.rows.indices, id: \.self) { row in
                        HStack(spacing: gap) {
                            ForEach(lines.rows[row], id: \.self) { index in
                                let rise = motion.word(index)
                                Text(words[index]).fixedSize().opacity(rise).offset(y: 8 * (1 - rise))
                            }
                        }
                    }
                }
                .font(titleFont).foregroundStyle(Color.ink)
                .fixedSize().scaleEffect(scale)
                .frame(width: compact ? topicWidth : nil)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(question.topic).accessibilityIdentifier("play-topic")
                .accessibilityAddTraits(.isHeader)
            }
            Capsule().fill(Color.sun).frame(width: 50 * size, height: 4 * size)
                .scaleEffect(x: motion.underline * (1 + travel * 0.65), y: 1 + travel * 0.5)
                .offset(y: extra + 8 * travel).accessibilityHidden(true)
        }
        .scaleEffect(compact ? 1 + (compactZoom - 1) * travel : 1)
        .offset(y: (lines.distance + 8) * travel)
        .zIndex(1)
    }
}

struct AnswerPress: ButtonStyle {
    var shared = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label.overlay {
            if configuration.isPressed && !shared {
                RoundedRectangle(cornerRadius: Layout.buttonRadius).strokeBorder(Color.sun, lineWidth: 2)
            }
        }
    }
}

private struct ReportView: View {
    let id: String
    @Binding var reported: Bool
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss
    @State private var reason = "wrong_answer"
    @State private var note = ""
    @State private var sending = false
    @State private var status: String?

    var body: some View {
        NavigationStack {
            Form {
                Picker("Orsak", selection: $reason) {
                    Text("Fel svar i facit").tag("wrong_answer")
                    Text("Flera rätta svar").tag("multiple_correct")
                    Text("Inaktuell fråga").tag("outdated")
                    Text("Otydlig fråga").tag("unclear")
                    Text("Skrivfel").tag("typo")
                }.pickerStyle(.inline)
                Section("Kommentar • \(note.utf16.count)/280") {
                    TextField("Valfritt", text: $note, axis: .vertical).font(.gameBody)
                }
                if let status { Text(status) }
                Button(reported ? "Klar" : "Skicka") {
                    if reported { dismiss() } else { Task { await report() } }
                }.font(.primaryAction).disabled(note.utf16.count > 280 || sending)
            }
            .font(.gameBody)
            .scrollContentBackground(.hidden).background(Color.paper.ignoresSafeArea())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    Text("Rapportera frågan").font(.topBarTitle).lineLimit(1).minimumScaleFactor(0.8)
                        .accessibilityAddTraits(.isHeader)
                }
                ToolbarItem(placement: .topBarTrailing) { Button("Stäng") { dismiss() }.font(.gameLabel(17)) }
            }
        }
    }

    private func report() async {
        sending = true
        defer { sending = false }
        do {
            let response: ReportResult = try await game.api.post("reports", ["questionId": id, "reason": reason, "note": note])
            reported = true
            status = response.accepted ? "Tack för hjälpen!" : "Du har redan rapporterat den här frågan."
        } catch {
            status = "Kunde inte skicka. Försök igen."
        }
    }
}
