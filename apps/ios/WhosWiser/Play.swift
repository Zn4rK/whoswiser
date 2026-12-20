import SwiftUI

struct PlayView: View {
    let path: String
    let opponent: String?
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
    @State private var deadline = ContinuousClock.now
    @State private var showExit = false
    @Environment(\.accessibilityReduceMotion) private var reduced

    private var pool: Bool { path.hasPrefix("pool/") }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button {
                    if result != nil || failed { dismiss() } else { showExit = true }
                } label: {
                    Image(systemName: "xmark").font(.rounded(18)).frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22)
                }.accessibilityLabel("Avsluta")
                if let question { progress(question) }
                else { Spacer() }
            }.padding(.horizontal, Space.page).padding(.vertical, Space.item)
            if let question {
                GeometryReader { geo in
                    let title = TopicHeading(question, viewport: geo.size)
                    let start = deadline.advanced(by: .milliseconds(-question.timeLimitMs))
                    TimelineView(.animation(minimumInterval: 1.0 / 60, paused: started || reduced)) { _ in
                        let remaining = started ? Duration.zero : ContinuousClock.now.duration(to: start)
                        let motion = TopicMotion(remaining: remaining, reduced: reduced)
                        ScrollView {
                            VStack(spacing: Space.row) {
                                title.view(motion)
                                prompt(question)
                                    .opacity(motion.question)
                                    .offset(y: reduced ? 0 : 14 * (1 - motion.question))
                                    .accessibilityHidden(!started)
                                VStack(spacing: Space.item) {
                                    ForEach(question.options.indices, id: \.self) { i in
                                        let reveal = motion.answer(i)
                                        option(question, i)
                                            .offset(y: reduced ? 0 : 14 * (1 - reveal))
                                            .opacity(reveal)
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
                            .frame(width: max(1, geo.size.width - Space.page * 2))
                            .padding(.horizontal, Space.page).padding(.top, Space.item).padding(.bottom, Space.bottom)
                        }
                        .scrollDisabled(!started)
                        .id(revealNumber)
                    }
                }
            } else if failed {
                RetryView { revealNumber += 1 }.panel().padding()
            } else {
                Spacer()
                ProgressView().tint(.violet)
                Spacer()
            }
        }
        .frame(maxWidth: Layout.pageLimit).frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            Sky(height: 460, veil: 0.62).ignoresSafeArea()
        }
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

    private func progress(_ q: Question) -> some View {
        HStack(spacing: Space.item) {
            Text("Fråga \(q.index + 1) av \(q.total)").font(.rounded(16)).foregroundStyle(Color.ink)
            HStack(spacing: Space.detail) {
                ForEach(0..<q.total, id: \.self) { index in
                    Capsule().fill(index < q.index ? Color.sea : index == q.index ? .violet : .ink.opacity(0.12))
                        .frame(height: 6)
                }
            }.accessibilityHidden(true)
        }.padding(.leading, Space.compact)
    }

    private func prompt(_ q: Question) -> some View {
        VStack(spacing: Space.item) {
            Text(q.question).font(.rounded(q.question.count > 85 ? 22 : 26, .heavy))
                .multilineTextAlignment(.center).foregroundStyle(Color.ink)
            // Reserve the same row for the timer, selection and verdict.
            Group {
                if let result {
                    HStack {
                        Text(result.correct ? "Rätt!" : result.timedOut ? "Tiden är ute" : "Fel svar")
                        if !result.timedOut { Text(seconds(result.elapsedMs)) }
                    }.font(.rounded(17, .heavy)).padding(.horizontal, Space.card).padding(.vertical, Space.compact)
                        .background(result.correct ? Color.sea : .sun, in: Capsule())
                        .accessibilityElement(children: .combine)
                        .accessibilityIdentifier("verdict")
                } else if locked {
                    HStack(spacing: Space.compact) {
                        if !failedAnswer { ProgressView().tint(.violet) }
                        Text(failedAnswer ? "Svaret kunde inte skickas" : choice == nil ? "Tiden är ute" : "Svar valt")
                    }.font(.rounded(16, .bold)).foregroundStyle(Color.ink)
                } else {
                    TimelineView(.periodic(from: .now, by: 0.1)) { _ in
                        let time = ContinuousClock.now.duration(to: deadline).components
                        let left = min(q.timeLimitMs / 1000, max(0, Double(time.seconds) + Double(time.attoseconds) / 1e18))
                        HStack {
                            ProgressView(value: min(1, left * 1000 / q.timeLimitMs))
                                .tint(left < 5 ? .red : .violet).scaleEffect(x: 1, y: 1.8)
                            Text("\(Int(ceil(left))) s").font(.rounded(18)).monospacedDigit().foregroundStyle(Color.ink)
                        }
                    }
                }
            }.frame(height: 38).pop(on: result?.correct == true)
        }
    }

    private func option(_ q: Question, _ i: Int) -> some View {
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
                AnswerKey(index: i, mark: right || picked ? mark : nil)
                Text(q.options[i]).font(.rounded(18, .semibold)).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if opponent != nil {
                    Avatar(name: opponent, size: 30).opacity(result?.opponent?.choice == i ? 1 : 0)
                }
            }.padding(.horizontal, Space.row).padding(.vertical, Space.item).frame(minHeight: 62)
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
            guard self.result?.questionId == result.questionId else { return }
            if !result.done {
                question = nil
                self.result = nil
                submission = nil
                revealNumber += 1
            } else if pool, let id = path.split(separator: "/").last {
                game.path = [.pool, .results(String(id))]
            } else { dismiss() }
        } label: {
            ActionLabel(result.done ? (pool ? "Se resultatet" : "Se ronden") : "Nästa fråga", "arrow.right", .sun)
        }.padding(.top, Space.compact).accessibilityIdentifier("continue")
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
                Text("\(difficulty) • \(share)").font(.rounded(14, .bold))
            }
            if let source = result.source, let url = URL(string: source.url), url.scheme == "https" {
                Link(destination: url) { Label(source.title, systemImage: "link").underline().frame(minHeight: Layout.target) }
            }
            Button { reportSheet = true } label: {
                Label(reported ? "Rapporterad" : "Rapportera frågan", systemImage: "flag")
                    .frame(minHeight: Layout.target).contentShape(Rectangle())
            }.disabled(reported)
        }.font(.rounded(15, .medium)).foregroundStyle(Color.ink).tint(.violet)
            .frame(maxWidth: .infinity, alignment: .leading).padding(Space.card).panel().arrive()
    }

    // Only the Worker decides when an answer is late. Compensate for device clock skew,
    // preserving elapsed time on resume, including when a previously seen slot is reopened.
    private func reveal() async {
        question = nil
        started = false
        result = nil
        choice = nil
        submission = nil
        failed = false
        failedAnswer = false
        reported = false
        do {
            let q: Question = try await game.api.post("\(path)/reveal")
            try Task.checkCancellation()
            let start = ContinuousClock.now.advanced(by: .milliseconds(q.startsAt - q.serverNow))
            deadline = start.advanced(by: .milliseconds(q.timeLimitMs))
            question = q
            impact.prepare()
            try await Task.sleep(until: start, clock: .continuous)
            try Task.checkCancellation()
            started = true
            try await Task.sleep(until: deadline, clock: .continuous)
            try Task.checkCancellation()
            if !locked { submission = UUID() }
        } catch {
            guard !Task.isCancelled else { return }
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

/// Measure once per viewport, outside the display-link timeline. The icon, label,
/// title words and underline remain mounted all the way through the verdict.
@MainActor
private struct TopicHeading {
    let question: Question
    let words: [String]
    let lines: TopicLines
    let gap: CGFloat
    let lineHeight: CGFloat

    init(_ question: Question, viewport: CGSize) {
        self.question = question
        let font = UIFont(name: "Nunito-ExtraBold", size: 22) ?? .systemFont(ofSize: 22, weight: .heavy)
        func width(_ word: String) -> CGFloat { ceil((word as NSString).size(withAttributes: [.font: font]).width) }
        words = question.topic.split(whereSeparator: { $0.isWhitespace }).map(String.init)
        lineHeight = ceil(font.lineHeight)
        gap = width(" ")
        lines = TopicLines(words: words.map(width), gap: gap,
                           width: viewport.width - 2 * Space.page, height: viewport.height)
    }

    func view(_ motion: TopicMotion) -> some View {
        let travel = motion.travel
        let scale = lines.restingScale + (lines.zoom - lines.restingScale) * travel
        let extra = max(0, scale - 1) * lineHeight * CGFloat(lines.rows.count) / 2
        return VStack(spacing: Space.compact) {
            HStack(spacing: Space.compact) {
                CategoryIcon(category: question.category, size: 26)
                    .scaleEffect(1 + 0.55 * travel, anchor: .trailing)
                Text(question.category).font(.gameCaption).foregroundStyle(Color.muted)
                    .lineLimit(1).minimumScaleFactor(0.75).accessibilityIdentifier("room-category")
            }
            .padding(.horizontal, Space.row)
            .offset(y: -extra - 10 * travel + 6 * (1 - motion.eyebrow))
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
            .font(.rounded(22, .heavy)).foregroundStyle(Color.ink)
            .fixedSize().scaleEffect(scale)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(question.topic).accessibilityIdentifier("play-topic")
            .accessibilityAddTraits(.isHeader)
            Capsule().fill(Color.sun).frame(width: 50, height: 4)
                .scaleEffect(x: motion.underline * (1 + travel * 0.65), y: 1 + travel * 0.5)
                .offset(y: extra + 8 * travel).accessibilityHidden(true)
        }
        .offset(y: (lines.distance + 8) * travel)
    }
}

private struct AnswerPress: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.overlay {
            if configuration.isPressed {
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
                    TextField("Valfritt", text: $note, axis: .vertical)
                }
                if let status { Text(status) }
                Button(reported ? "Klar" : "Skicka") {
                    if reported { dismiss() } else { Task { await report() } }
                }.disabled(note.utf16.count > 280 || sending)
            }
            .navigationTitle("Rapportera frågan").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Stäng") { dismiss() } }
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
