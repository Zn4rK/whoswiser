import SwiftUI

/// One anchor for the tap, the network handoff and the first question.
private struct PlayCard {
    let compact: Bool
    let inset, vertical, width: CGFloat
    let content: CGSize
    let inline: Bool

    init(_ size: CGSize) {
        compact = size.height < 630
        inset = compact ? Space.item : Space.card
        vertical = compact ? Space.row : Space.card
        width = max(1, size.width - Space.page * 2)
        content = CGSize(width: width - 2 * inset, height: size.height)
        inline = size.height < 400 && width > 460
    }
}

/// This represents the user's choice only. A mixed set cannot identify the
/// actual category, question number or clock until the Worker replies.
struct CategoryPreview: View {
    let press: TopicPress
    let cancel: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var slow = false

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button(action: cancel) {
                    Image(systemName: "xmark").font(.system(size: 18, weight: .medium))
                        .frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22)
                }
                .accessibilityLabel("Avbryt").accessibilityIdentifier("cancel-selection")
                Spacer()
            }
            .frame(height: 52)
            .padding(.horizontal, Space.page).padding(.vertical, Space.compact)
            GeometryReader { geo in
                let card = PlayCard(geo.size)
                let heading = TopicHeading(labels: TopicLabels(category: press.title, topic: ""),
                                           content: card.content, compact: card.inline)
                heading.view(TopicMotion(remaining: .milliseconds(420), reduced: reduced, previewed: true),
                             press: press, preview: true)
                    .padding(.horizontal, Space.page + card.inset)
                    .padding(.top, Space.item + card.vertical)
                if slow {
                    Text("Väntar på frågan …").font(.gameCaption).foregroundStyle(Color.muted)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                        .padding(.bottom, Space.bottom)
                }
            }
        }
        .frame(maxWidth: Layout.pageLimit).frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(LinearGradient.gameBackground.ignoresSafeArea())
        .buttonStyle(Press())
        .task {
            // This only reveals an explanation on slow connections. It never gates play.
            do { try await Task.sleep(for: .seconds(2)) } catch { return }
            slow = true
        }
    }
}

struct PlayView: View {
    let path: String
    let opponent: String?
    let opening: OpeningQuestion?
    let press: TopicPress?
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss
    @State private var question: Question?
    @State private var started = false
    @State private var result: Verdict?
    @State private var receipt: AnswerRuns.Receipt?
    @State private var choice: Int?
    @State private var submission: Task<Void, Never>?
    @State private var impact = UIImpactFeedbackGenerator(style: .light)
    @State private var speaker = TelevisionSpeaker(personal: true)
    @AppStorage("gameplaySound") private var gameSound = true
    @State private var feedback = UINotificationFeedbackGenerator()
    private var locked: Bool { submission != nil || result != nil }
    @State private var failed = false
    @State private var failedAnswer = false
    @State private var reportSheet = false
    @State private var reported = false
    @State private var revealNumber = 0
    @State private var openingNext = false
    private var previewed: Bool { revealNumber == 0 && (opening != nil || press != nil) }
    @State private var deadline = ContinuousClock.now
    @State private var showExit = false
    @Environment(\.accessibilityReduceMotion) private var reduced

    private var pool: Bool { path.hasPrefix("pool/") }

    init(path: String, opponent: String?, opening: OpeningQuestion?, press: TopicPress?) {
        self.press = press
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
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let question {
                    QuestionCounter(index: question.index, total: question.total).fixedSize()
                    status(question).frame(maxWidth: .infinity, alignment: .trailing)
                }
            }
            .frame(height: 52)
            .padding(.horizontal, Space.page).padding(.vertical, Space.compact)
            if let question {
                GeometryReader { geo in
                    let card = PlayCard(geo.size)
                    let compact = card.compact
                    let width = card.width
                    let title = TopicHeading(question, content: card.content, compact: card.inline)
                    let start = deadline.advanced(by: .milliseconds(-question.timeLimitMs))
                    TopicTimeline(start: start, started: started, previewed: previewed) { motion in
                        ScrollView {
                            VStack(spacing: compact ? Space.item : Space.section) {
                                VStack(alignment: .leading, spacing: compact ? Space.compact : Space.item) {
                                    title.view(motion, press: previewed ? press : nil)
                                    Text(question.question)
                                        .accessibilityIdentifier("question-text")
                                        .font(.questionText(compact || question.question.count > 78 ? 22 : 24))
                                        .lineSpacing(compact ? 1 : 2)
                                        .multilineTextAlignment(.leading).foregroundStyle(Color.ink)
                                        .lineLimit(compact ? 6 : 8).minimumScaleFactor(0.78)
                                        .frame(maxWidth: .infinity, maxHeight: compact ? 130 : 224, alignment: .leading)
                                        .topicEntrance(motion.question).accessibilityHidden(!started)
                                    if let result {
                                        AnswerDetails(elapsed: result.timedOut ? nil : result.elapsedMs,
                                                      explanation: result.explanation, prefix: "play")
                                    }
                                }
                                .padding(.horizontal, card.inset).padding(.vertical, card.vertical).frame(width: width)
                                .questionPanel(motion)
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
                                        submit(question)
                                    } label: {
                                        ActionLabel(String(localized: "Skicka svaret igen"), "arrow.clockwise")
                                    }
                                }
                                if let result { details(result) }
                            }
                            .animation(reduced || result == nil ? nil : .easeOut(duration: 0.17), value: result != nil)
                            .frame(width: width)
                            .padding(.horizontal, Space.page).padding(.top, Space.item).padding(.bottom, Space.bottom)
                        }
                        .scrollDisabled(!started)
                        .safeAreaInset(edge: .bottom, spacing: 0) {
                            if let result {
                                AnswerActions {
                                    nextButton(result)
                                    reportButton
                                }
                                .padding(.horizontal, Space.page)
                            }
                        }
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
        .background(LinearGradient.gameBackground.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .buttonStyle(Press())
        .pointFlight(receipt)
        .task(id: revealNumber) { await reveal() }
        .onDisappear {
            submission?.cancel()
            submission = nil
        }
        .confirmationDialog("Tiden fortsätter om du lämnar frågan.", isPresented: $showExit, titleVisibility: .visible) {
            Button("Lämna frågan", role: .destructive) { dismiss() }
            Button("Fortsätt spela", role: .cancel) {}
        }
        .sheet(isPresented: $reportSheet) {
            if let result, let question {
                ReportView(id: result.questionId, question: question.question, reported: $reported)
            }
        }
    }

    @ViewBuilder private func status(_ q: Question) -> some View {
        if let result {
            let verdict: Mark? = result.timedOut ? nil : result.correct ? .right : .wrong
            Text(result.correct ? String(localized: "Rätt!") : result.timedOut ? String(localized: "Tiden är ute") : String(localized: "Fel svar"))
                .font(.heading(16)).lineLimit(result.timedOut ? 2 : 1)
                .multilineTextAlignment(.center).minimumScaleFactor(0.78)
                .frame(maxWidth: 56, minHeight: 46)
                .verdictBadge(verdict, streak: receipt?.count ?? 0)
                .accessibilityElement(children: .combine).accessibilityIdentifier("verdict")
        } else if locked {
            Text(failedAnswer ? String(localized: "Avbrott") : choice == nil ? String(localized: "Tiden är ute") : String(localized: "Svar valt"))
                .font(.gameLabel(15)).lineLimit(2).minimumScaleFactor(0.78)
                .multilineTextAlignment(.center).foregroundStyle(Color.muted)
                .frame(width: 72, height: 50).panel(.mist, radius: Layout.buttonRadius)
        } else {
            CountdownRing(deadline: deadline, limitMs: q.timeLimitMs)
        }
    }

    private func option(_ q: Question, _ i: Int, compact: Bool) -> some View {
        let right = result?.correctChoice == i
        let picked = choice == i
        let opponentPicked = result?.opponent?.choice == i
        let verdict = right ? String(localized: "Rätt svar") : picked ? (result == nil ? String(localized: "Valt") : String(localized: "Fel svar")) : ""
        let other = opponentPicked ? String(localized: "\(opponent ?? String(localized: "Motståndaren")) valde detta svar") : ""
        let mark: Mark? = right ? .right : picked && result != nil ? .wrong : nil
        let pending = picked && result == nil
        return Button {
            guard started, !locked, question?.index == q.index, question?.round == q.round else { return }
            choice = ContinuousClock.now < deadline ? i : nil
            submit(q)
            impact.impactOccurred()
            feedback.prepare()
        } label: {
            HStack(spacing: Space.item) {
                AnswerKey(index: i, mark: mark, size: compact ? 32 : 36,
                          celebrate: picked && right)
                    .pointSource(picked && right)
                Text(q.options[i]).font(.answerText(compact ? 17 : 18)).lineSpacing(1).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if opponent != nil {
                    Avatar(name: opponent, size: 30).opacity(opponentPicked ? 1 : 0)
                }
            }.padding(.horizontal, Space.row).padding(.vertical, compact ? Space.compact : Space.item)
                .frame(minHeight: compact ? 52 : 64)
                .answerPanel(mark)
        }
        .buttonStyle(AnswerPress(pending: pending))
        .disabled(!started || locked).accessibilityIdentifier("option-\(i)")
        .accessibilityLabel(q.options[i])
        .accessibilityValue([verdict, other].filter { !$0.isEmpty }.joined(separator: ". "))
        .opacity(result == nil || picked || right || opponentPicked ? 1 : 0.7)
    }

    private func nextButton(_ result: Verdict) -> some View {
        Button {
            guard !openingNext, self.result?.questionId == result.questionId else { return }
            impact.impactOccurred()
            if !result.done {
                openingNext = true
                revealNumber += 1
            } else if pool, let id = path.split(separator: "/").last {
                game.path = Array(game.path.dropLast()) + [.results(String(id))]
            } else { dismiss() }
        } label: {
            ActionLabel(openingNext ? String(localized: "Hämtar frågan …") : result.done ? (pool ? String(localized: "Visa resultat") : String(localized: "Till duellen")) : String(localized: "Nästa fråga"), "arrow.right")
        }.disabled(openingNext).accessibilityIdentifier("continue")
    }

    private var reportButton: some View {
        Button { reportSheet = true } label: {
            Image(systemName: reported ? "checkmark" : "flag")
                .font(.system(size: 19, weight: .medium)).foregroundStyle(reported ? Mark.right.text : Color.accentPlum)
                .frame(width: 56, height: 56).background(reported ? Mark.right.badge : Color.mist, in: Circle()).contentShape(Circle())
        }
        .disabled(reported || openingNext)
        .accessibilityLabel(reported ? String(localized: "Frågan är rapporterad") : String(localized: "Rapportera frågan"))
        .accessibilityIdentifier("report-open")
    }

    @ViewBuilder private func details(_ result: Verdict) -> some View {
        let level = result.stats.flatMap { ["easy": String(localized: "Lätt"), "medium": String(localized: "Medel"), "hard": String(localized: "Svår")][$0.difficulty] }
        let summary = result.stats.map { stats in
            stats.correctShare.map { String(localized: "\(percent($0)) svarade rätt") } ?? String(localized: "För få svar för statistik")
        }
        FactPanel(level: level, summary: summary, explanation: nil, source: result.source, prefix: "play")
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
            game.finishSelection(path: path)
            // Keep the previous verdict in place until the next real question arrives.
            openingNext = false
            started = start <= .now
            result = nil
            receipt = nil
            choice = nil
            submission?.cancel()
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
            if !locked { submit(opened.value) }
        } catch {
            guard !Task.isCancelled else { return }
            openingNext = false
            question = nil
            failed = true
            game.finishSelection(path: path)
            game.handle(error)
        }
    }

    // Lock the slot and start the request on the tap, before the next view update.
    // Keep the handle after completion so neither a second tap nor the timer can resubmit.
    private func submit(_ q: Question) {
        guard result == nil, !locked || failedAnswer else { return }
        failedAnswer = false
        submission?.cancel()
        submission = Task(priority: .userInitiated) { [choice] in
            await send(q, choice: choice)
        }
    }

    private func send(_ q: Question, choice: Int?) async {
        do {
            try Task.checkCancellation()
            try await game.api.answer(path, round: q.round, index: q.index, choice: choice) { verdict in
                guard !Task.isCancelled else { return }
                let first = result == nil
                result = verdict
                guard first else { return } // A later stats update must not replay effects.
                receipt = game.answerRuns.record(path, round: q.round, index: q.index, correct: verdict.correct)
                feedback.notificationOccurred(verdict.correct ? .success : verdict.timedOut ? .warning : .error)
                if gameSound && !verdict.timedOut {
                    let notes: [Double] = !verdict.correct ? [64, 59]
                        : (receipt?.count ?? 0) >= 3 ? [74, 78, 81, 86] : [74, 81]
                    Task { await speaker.play(notes, duration: 0.25, step: 0.07, volume: 0.095) }
                }
            }
        } catch {
            guard !Task.isCancelled, result == nil else { return }
            failedAnswer = true
            game.handle(error)
        }
    }
}

private enum PointEnd { case answer, verdict }

private struct PointAnchorKey: PreferenceKey {
    static var defaultValue: [PointEnd: Anchor<CGPoint>] { [:] }
    static func reduce(value: inout [PointEnd: Anchor<CGPoint>], nextValue: () -> [PointEnd: Anchor<CGPoint>]) {
        value.merge(nextValue()) { _, new in new }
    }
}

extension View {
    func pointSource(_ active: Bool) -> some View {
        anchorPreference(key: PointAnchorKey.self, value: .center) { active ? [.answer: $0] : [:] }
    }

    /// Draw on top of the scroll view without changing tap targets, layout or VoiceOver focus.
    func pointFlight(_ receipt: AnswerRuns.Receipt?) -> some View {
        overlayPreferenceValue(PointAnchorKey.self) { points in
            if let receipt, let at = receipt.awardedAt, let start = points[.answer], let end = points[.verdict] {
                GeometryReader { geo in
                    FlyingPoint(from: geo[start], to: geo[end], bounds: geo.size, at: at, streak: receipt.count >= 3)
                        .id(at)
                }
                .allowsHitTesting(false)
                .accessibilityHidden(true)
            }
        }
    }
}

private struct FlyingPoint: View {
    let from, to: CGPoint
    let bounds: CGSize
    let at: ContinuousClock.Instant
    let streak: Bool
    @State private var finished = false
    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        if !reduced && !finished {
            TimelineView(.animation(minimumInterval: 1 / 60)) { _ in
                let time = at.duration(to: .now).components
                let seconds = CGFloat(time.seconds) + CGFloat(time.attoseconds) / 1e18
                chip(seconds)
            }
            .task {
                try? await Task.sleep(until: at.advanced(by: .milliseconds(streak ? 800 : 620)), clock: .continuous)
                if !Task.isCancelled { finished = true }
            }
        }
    }

    private func chip(_ seconds: CGFloat) -> some View {
        let t = min(1, max(0, seconds / 0.59))
        let u = t * t * (3 - 2 * t)
        let scale = sin(.pi * t)
        let inset: CGFloat = streak ? 42 : 24
        let x = from.x + (to.x - from.x) * u + 36 * scale
        let y = from.y + (to.y - from.y) * u
        return ZStack {
            Text("+1").font(.scoreNumber(19)).foregroundStyle(Color.ink)
                .minimumScaleFactor(0.7).lineLimit(1)
                .frame(width: 36, height: 36).background(Color.sun, in: Circle())
                .scaleEffect(0.6 + scale * 0.5).rotationEffect(.degrees(-12 * Double(1 - t)))
                .opacity(min(1, max(0, Double(scale * 3))))
            if streak {
                let v = min(1, max(0, (seconds - 0.48) / 0.32))
                let radius = 35 * (1 - (1 - v) * (1 - v))
                ForEach(0..<7, id: \.self) { i in
                    let angle = 2 * CGFloat.pi * CGFloat(i) / 7
                    Image(systemName: "sparkle")
                        .font(.system(size: i.isMultiple(of: 2) ? 12 : 9))
                        .foregroundStyle(i.isMultiple(of: 2) ? Color.sun : Color.accentPlum)
                        .scaleEffect(sin(.pi * v))
                        .rotationEffect(.degrees(Double(v) * 48))
                        .offset(x: cos(angle) * radius, y: sin(angle) * radius)
                }
            }
        }
        .position(x: max(inset, min(bounds.width - inset, x)), y: max(inset, min(bounds.height - inset, y)))
    }
}

extension View {
    /// Only personal results get a one-shot reaction. Timeouts keep a neutral label.
    func verdictBadge(_ mark: Mark?, streak: Int = 0) -> some View {
        foregroundStyle(mark?.text ?? Color.muted)
            .padding(.leading, mark == nil ? Space.item : 30).padding(.trailing, Space.item)
            .frame(minHeight: 36)
            .background(mark?.badge ?? .mist, in: Capsule())
            .padding(.leading, mark == nil ? 0 : Space.row)
            .overlay(alignment: .leading) {
                if let mark {
                    Owl(reaction: mark, mood: mark == .right && streak >= 3 ? "cheer" : nil)
                        .frame(width: 42, height: 42)
                        .allowsHitTesting(false)
                }
            }
            .anchorPreference(key: PointAnchorKey.self, value: .center) { [.verdict: $0] }
    }

    func topicEntrance(_ progress: CGFloat) -> some View {
        // Reduced motion produces only the binary hidden and resting states.
        opacity(progress).offset(y: 14 * (1 - progress) - 7 * sin(.pi * progress))
    }
}

/// Draw only while the heading moves. The owning screen wakes at start even
/// with Reduce Motion, or if the device skipped the last animation frame.
struct TopicTimeline<Content: View>: View {
    let start: ContinuousClock.Instant
    let started: Bool
    var previewed = false
    @ViewBuilder let content: (TopicMotion) -> Content
    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 60, paused: started || reduced)) { _ in
            let remaining = started ? Duration.zero : ContinuousClock.now.duration(to: start)
            content(TopicMotion(remaining: remaining, reduced: reduced, previewed: previewed))
        }
    }
}

/// Measure once per viewport, outside the display-link timeline. The same words
/// travel into place and stay mounted through feedback.
@MainActor
struct TopicHeading {
    private let labels: TopicLabels
    private let categoryLabel: String
    private let words: [String]
    private let layout: TopicLayout
    private let gap, contentWidth: CGFloat
    private let titleFont, categoryFont: Font
    var restingHeight: CGFloat { layout.height }

    init(_ question: Question, content: CGSize, compact: Bool = false, size: CGFloat = 1, language: AppLanguage = .current) {
        self.init(labels: TopicLabels(category: question.category, topic: question.topic),
                  content: content, compact: compact, size: size, language: language)
    }

    init(labels: TopicLabels, content: CGSize, compact: Bool, size: CGFloat = 1, language: AppLanguage = .current) {
        contentWidth = max(1, content.width)
        self.labels = labels
        categoryLabel = CategoryArtwork.label(for: labels.category, language: language)
        let font = TopicType.title((compact ? 16 : 17) * max(1, size))
        let caption = TopicType.category((compact ? 15 : 16) * max(1, size))
        titleFont = Font(font)
        categoryFont = Font(caption)
        func width(_ word: String) -> CGFloat { ceil((word as NSString).size(withAttributes: [.font: font]).width) }
        words = categoryLabel.caseInsensitiveCompare(labels.topic) == .orderedSame ? [] : labels.topic.split(separator: " ").map(String.init)
        gap = width(" ")
        let label = (categoryLabel as NSString).size(withAttributes: [.font: caption]).width
        layout = TopicLayout(content: content, size: size, category: ceil(label) + 1,
                             words: words.map(width), gap: gap, lineHeight: ceil(font.lineHeight), compact: compact)
    }

    func view(_ motion: TopicMotion, press: TopicPress? = nil, preview: Bool = false) -> some View {
        let frame = layout.frame(travel: motion.travel, previewed: motion.previewed)
        let size = layout.scale
        return ZStack(alignment: .topLeading) {
            HStack(spacing: Space.compact * size) {
                CategoryIcon(category: labels.category, size: layout.icon, press: press,
                             progress: preview ? nil : motion.iconProgress)
                Text(categoryLabel).font(categoryFont).foregroundStyle(Color.muted)
                    .lineLimit(1).minimumScaleFactor(0.65).accessibilityIdentifier("room-category")
            }
            .frame(width: layout.categoryWidth, height: layout.icon, alignment: .leading)
            .scaleEffect(frame.categoryScale, anchor: .topLeading)
            .offset(x: frame.category.minX, y: frame.category.minY + 6 * (1 - motion.eyebrow))
            .opacity(motion.eyebrow)
            if !words.isEmpty {
                Image(systemName: "chevron.right").font(.system(size: 10 * size, weight: .semibold))
                    .foregroundStyle(Color.muted.opacity(0.72)).accessibilityHidden(true)
                    .position(x: layout.stacked ? layout.icon / 2 : layout.indent - layout.separator / 2,
                              y: frame.topic.minY + frame.topic.height / CGFloat(layout.lines.rows.count) / 2)
                    .opacity(frame.chevron)
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(layout.lines.rows.indices, id: \.self) { row in
                        HStack(spacing: gap) {
                            ForEach(layout.lines.rows[row], id: \.self) { index in
                                let rise = motion.word(index)
                                Text(words[index]).fixedSize().opacity(rise).offset(y: 8 * (1 - rise))
                            }
                        }
                    }
                }
                .font(titleFont).foregroundStyle(Color.ink)
                .fixedSize().scaleEffect(frame.topicScale, anchor: .topLeading)
                .offset(x: frame.topic.minX, y: frame.topic.minY)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(labels.topic).accessibilityIdentifier("play-topic")
                .accessibilityAddTraits(.isHeader)
            }
        }
        .frame(width: contentWidth, height: restingHeight, alignment: .topLeading)
        .zIndex(1)
    }
}

/// Inserted only once the player is allowed to see the verdict.
struct AnswerDetails: View {
    let elapsed: Double?
    let explanation: String?
    let prefix: String

    var body: some View {
        let fact = explanation?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        if elapsed != nil || !fact.isEmpty {
            VStack(alignment: .leading, spacing: Space.compact) {
                Divider()
                if let elapsed {
                    HStack(spacing: 6) {
                        Image(systemName: "timer").font(.system(size: 15, weight: .medium))
                            .accessibilityHidden(true)
                        Text(String(localized: "Din svarstid · \(seconds(elapsed))")).font(.gameLabel(15)).monospacedDigit()
                            .accessibilityIdentifier("\(prefix)-answer-time")
                    }.foregroundStyle(Color.accentPlum)
                }
                if !fact.isEmpty {
                    Text(fact).font(.gameText(16)).lineSpacing(3)
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("\(prefix)-explanation")
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// A long explanation scrolls with the question while the next button stays in reach.
struct AnswerActions<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        HStack(spacing: Space.item, content: content)
            .padding(.vertical, Space.compact)
            .background(Color.paper.ignoresSafeArea(edges: .bottom))
    }
}

/// Stats and sources follow the options. Shared screens show the explanation here
/// at reveal, without exposing a player's time or an early answer.
struct FactPanel: View {
    let level: String?
    let summary: String?
    let explanation: String?
    let source: Verdict.Source?
    let prefix: String

    var body: some View {
        if level != nil || summary != nil || explanation?.isEmpty == false || source != nil {
            VStack(alignment: .leading, spacing: Space.item) {
                if level != nil || summary != nil {
                    HStack(spacing: Space.compact) {
                        CategoryIcon(category: "teknik-och-uppfinningar", size: 24)
                        if let level {
                            Text(level).font(.gameLabel(14)).foregroundStyle(Color.accentPlum)
                                .padding(.horizontal, 10).padding(.vertical, 4)
                                .background(Color.mist, in: Capsule()).fixedSize()
                        }
                        if let summary {
                            Text(summary).font(.gameLabel(15)).foregroundStyle(Color.muted)
                                .fixedSize(horizontal: false, vertical: true)
                                .accessibilityIdentifier("\(prefix)-correct-count")
                        }
                    }
                }
                if let explanation, !explanation.isEmpty {
                    Text(explanation).font(.gameBody).lineSpacing(4)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("\(prefix)-explanation")
                }
                if let source, let url = URL(string: source.url), url.scheme == "https" {
                    if summary != nil || level != nil || explanation?.isEmpty == false { Divider() }
                    Link(destination: url) {
                        Text(source.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                             ? String(localized: "Öppna källa") : String(localized: "Källa · \(source.title)")).underline()
                            .fixedSize(horizontal: false, vertical: true)
                            .foregroundStyle(Color.accentPlum).frame(minHeight: Layout.target)
                    }.accessibilityIdentifier("\(prefix)-source")
                }
            }
            .font(.gameLabel(15)).multilineTextAlignment(.leading).foregroundStyle(Color.ink)
            .frame(maxWidth: .infinity, alignment: .leading).padding(Space.card).panel().arrive()
        }
    }
}

struct AnswerPress: ButtonStyle {
    var shared = false
    var pending = false
    @Environment(\.accessibilityReduceMotion) private var reduced

    func makeBody(configuration: Configuration) -> some View {
        let down = !shared && (configuration.isPressed || pending)
        return configuration.label
            .environment(\.answerPressed, down)
            .animation(reduced || down || shared ? nil : .snappy(duration: 0.18)) { view in
                view.scaleEffect(down && !reduced ? 0.974 : 1)
            }
    }
}

private struct ReportView: View {
    let id: String
    let question: String
    @Binding var reported: Bool
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss
    @Environment(\.verticalSizeClass) private var vertical
    @FocusState private var editing: Bool
    @State private var reason: String?
    @State private var note = ""
    @State private var sending = false
    @State private var accepted = false
    @State private var failed = false

    private static let choices = [
        ("wrong_answer", String(localized: "Fel svar i facit")), ("multiple_correct", String(localized: "Flera rätta svar")),
        ("outdated", String(localized: "Inaktuell fråga")), ("unclear", String(localized: "Otydlig fråga")), ("typo", String(localized: "Skrivfel"))
    ]
    private var valid: Bool { reason != nil && note.utf16.count <= 280 }
    private var inlineSubmit: Bool { vertical == .compact && editing }
    private var heading: String {
        guard reported else { return String(localized: "Rapportera frågan") }
        return accepted ? String(localized: "Tack för hjälpen!") : String(localized: "Redan rapporterad")
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.section) {
                HStack(spacing: Space.item) {
                    Image(systemName: reported ? "checkmark" : "flag.fill").font(.system(size: 19))
                        .frame(width: 44, height: 44).foregroundStyle(reported ? Mark.right.text : Color.accentPlum)
                        .background(reported ? Mark.right.badge : Color.mist, in: Circle()).accessibilityHidden(true)
                    Text(heading).font(.heading(23)).tracking(-0.4)
                        .lineLimit(2).minimumScaleFactor(0.82).accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    Button { dismiss() } label: {
                        Image(systemName: "xmark").font(.system(size: 17, weight: .medium))
                            .frame(width: 44, height: 44).background(.white, in: Circle())
                    }
                    .disabled(sending)
                    .accessibilityLabel("Stäng").accessibilityIdentifier("report-close")
                }
                if reported {
                    Text(accepted ? String(localized: "Vi har tagit emot din rapport.") : String(localized: "Du har redan rapporterat den här frågan. Din första rapport finns kvar."))
                        .font(.gameText(16)).fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("report-success")
                } else {
                    Text(question).font(.gameText(16)).foregroundStyle(Color.muted)
                        .lineSpacing(2).lineLimit(3).fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("report-question")
                    reasons.disabled(sending)
                    comment.disabled(sending)
                }
                if inlineSubmit { submit }
            }
            .padding(.horizontal, Space.page).padding(.top, 24).padding(.bottom, Space.item)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !inlineSubmit { submit.padding(.horizontal, Space.page).background(Color.paper) }
        }
        .presentationBackground(Color.paper)
        .presentationCornerRadius(32)
        .presentationDetents([.height(640), .large])
        .presentationDragIndicator(.visible)
        .interactiveDismissDisabled(sending)
        .foregroundStyle(Color.ink).buttonStyle(Press())
        .sensoryFeedback(.selection, trigger: reason)
    }

    private var reasons: some View {
        VStack(spacing: 0) {
            ForEach(Self.choices, id: \.0) { item in
                let selected = reason == item.0
                Button {
                    editing = false
                    reason = item.0
                } label: {
                    HStack(spacing: Space.item) {
                        Text(item.1).font(.gameLabel(17)).foregroundStyle(selected ? Color.accentPlum : Color.ink)
                        Spacer()
                        Image(systemName: selected ? "largecircle.fill.circle" : "circle")
                            .font(.system(size: 21)).foregroundStyle(selected ? Color.accentPlum : .muted)
                            .accessibilityHidden(true)
                    }
                    .padding(.horizontal, Space.row).frame(minHeight: 48)
                    .background(selected ? Color.mist : .white).contentShape(Rectangle())
                }
                .accessibilityAddTraits(selected ? .isSelected : [])
                .accessibilityIdentifier("report-reason-" + item.0)
                if item.0 != Self.choices.last?.0 { Divider() }
            }
        }.clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private var comment: some View {
        VStack(alignment: .leading, spacing: Space.compact) {
            HStack {
                Text("Kommentar").font(.gameLabel(17))
                Text("(valfritt)").font(.gameText(15)).foregroundStyle(Color.muted)
                Spacer()
                Text("\(note.utf16.count)/280").font(.gameLabel(14)).monospacedDigit()
                    .foregroundStyle(note.utf16.count > 280 ? Mark.wrong.text : Color.muted)
                    .accessibilityIdentifier("report-count")
            }
            TextField("Kommentar", text: $note, prompt: Text("Vad tycker du behöver ändras?").foregroundColor(.muted), axis: .vertical)
                .font(.gameText(16)).lineLimit(2...5).focused($editing)
                .padding(Space.row).background(.white, in: RoundedRectangle(cornerRadius: 18))
                .accessibilityLabel("Kommentar").accessibilityIdentifier("report-comment")
            if note.utf16.count > 280 {
                Text("Korta kommentaren till högst 280 tecken.").font(.gameText(14)).foregroundStyle(Mark.wrong.text)
            }
        }
    }

    private var submit: some View {
        VStack(spacing: Space.compact) {
            if failed {
                Text("Kunde inte skicka rapporten. Försök igen.").font(.gameLabel(15)).foregroundStyle(Mark.wrong.text)
                    .accessibilityIdentifier("report-error")
            }
            Button {
                if reported { dismiss() } else { send() }
            } label: {
                ActionLabel(reported ? String(localized: "Klar") : sending ? String(localized: "Skickar …") : failed ? String(localized: "Försök igen") : String(localized: "Skicka rapport"),
                            reported ? "checkmark" : "paperplane.fill", .accentPlum)
            }
            .disabled(sending || (!reported && !valid))
            .accessibilityIdentifier("report-submit")
        }.padding(.vertical, Space.compact)
    }

    private func send() {
        guard !sending, !reported, valid, let reason else { return }
        editing = false
        sending = true
        failed = false
        let payload = ["questionId": id, "reason": reason, "note": note]
        Task {
            defer { sending = false }
            do {
                let response: ReportResult = try await game.api.post("reports", payload)
                accepted = response.accepted
                reported = true
            } catch {
                failed = true
            }
        }
    }
}
