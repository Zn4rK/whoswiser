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
    @State private var submission: UUID?
    @State private var impact = UIImpactFeedbackGenerator(style: .light)
    @State private var speaker = TelevisionSpeaker(personal: true)
    @AppStorage("gameplaySound") private var gameSound = true
    @State private var feedback = UINotificationFeedbackGenerator()
    private var locked: Bool { submission != nil }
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
                                        .font(.questionText(compact || question.question.count > 85 ? 22 : 24))
                                        .lineSpacing(compact ? 1 : 2)
                                        .multilineTextAlignment(.leading).foregroundStyle(Color.ink)
                                        .lineLimit(compact ? 6 : 8).minimumScaleFactor(0.78)
                                        .frame(maxWidth: .infinity, maxHeight: compact ? 130 : 224, alignment: .leading)
                                        .topicEntrance(motion.question).accessibilityHidden(!started)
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
                                        failedAnswer = false
                                        submission = UUID()
                                    } label: {
                                        ActionLabel("Skicka svaret igen", "arrow.clockwise")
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
        .background(LinearGradient.gameBackground.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .buttonStyle(Press())
        .pointFlight(receipt)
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
            let verdict: Mark? = result.timedOut ? nil : result.correct ? .right : .wrong
            VStack(spacing: 0) {
                Text(result.correct ? "Rätt!" : result.timedOut ? "Tiden är ute" : "Fel svar")
                    .font(.heading(16)).lineLimit(result.timedOut ? 2 : 1)
                if !result.timedOut { Text(seconds(result.elapsedMs)).font(.gameText(13)).monospacedDigit().lineLimit(1) }
            }.multilineTextAlignment(.center).minimumScaleFactor(0.78)
                .frame(maxWidth: 56, minHeight: 46)
                .verdictBadge(verdict, streak: receipt?.count ?? 0)
                .accessibilityElement(children: .combine).accessibilityIdentifier("verdict")
        } else if locked {
            Text(failedAnswer ? "Avbrott" : choice == nil ? "Tiden är ute" : "Svar valt")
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
        let mark: Mark? = right ? .right : picked && result != nil ? .wrong : nil
        let pending = picked && result == nil
        return Button {
            guard started, !locked, question?.index == q.index, question?.round == q.round else { return }
            choice = ContinuousClock.now < deadline ? i : nil
            submission = UUID()
            impact.impactOccurred()
            feedback.prepare()
        } label: {
            HStack(spacing: Space.item) {
                AnswerKey(index: i, mark: mark, pending: pending, size: compact ? 32 : 36,
                          celebrate: picked && right)
                    .pointSource(picked && right)
                Text(q.options[i]).font(.answerText(compact ? 17 : 18)).lineSpacing(1).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if opponent != nil {
                    Avatar(name: opponent, size: 30).opacity(result?.opponent?.choice == i ? 1 : 0)
                }
            }.padding(.horizontal, Space.row).padding(.vertical, compact ? Space.compact : Space.item)
                .frame(minHeight: compact ? 52 : 64)
                .answerPanel(mark, pending: pending)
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
                game.path = Array(game.path.dropLast()) + [.results(String(id))]
            } else { dismiss() }
        } label: {
            ActionLabel(openingNext ? "Hämtar frågan …" : result.done ? (pool ? "Se resultatet" : "Se ronden") : "Nästa fråga", "arrow.right")
        }.disabled(openingNext).accessibilityIdentifier("continue")
        let level = result.stats.flatMap { ["easy": "Lätt", "medium": "Medel", "hard": "Svår"][$0.difficulty] }
        let summary = result.stats.map { stats in
            stats.correctShare.map { "\(percent($0)) svarade rätt" } ?? "För få svar för statistik"
        }
        FactPanel(level: level, summary: summary, explanation: result.explanation, source: result.source, prefix: "play") {
            Button { reportSheet = true } label: {
                Label(reported ? "Rapporterad" : "Rapportera frågan", systemImage: "flag")
                    .frame(minHeight: Layout.target).contentShape(Rectangle())
            }.disabled(reported || openingNext).foregroundStyle(Color.muted)
        }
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
            game.finishSelection(path: path)
            game.handle(error)
        }
    }

    private func send(_ q: Question, attempt: UUID) async {
        do {
            try await game.api.answer(path, round: q.round, index: q.index, choice: choice) { verdict in
                guard !Task.isCancelled, submission == attempt else { return }
                if result == nil {
                    receipt = game.answerRuns.record(path, round: q.round, index: q.index, correct: verdict.correct)
                    feedback.notificationOccurred(verdict.correct ? .success : verdict.timedOut ? .warning : .error)
                    if gameSound && !verdict.timedOut {
                        let notes: [Double] = !verdict.correct ? [64, 59]
                            : (receipt?.count ?? 0) >= 3 ? [74, 78, 81, 86] : [74, 81]
                        Task { await speaker.play(notes, duration: 0.25, step: 0.07, volume: 0.095) }
                    }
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
    private let words: [String]
    private let layout: TopicLayout
    private let gap, contentWidth: CGFloat
    private let titleFont, categoryFont: Font
    var restingHeight: CGFloat { layout.height }

    init(_ question: Question, content: CGSize, compact: Bool = false, size: CGFloat = 1) {
        self.init(labels: TopicLabels(category: question.category, topic: question.topic),
                  content: content, compact: compact, size: size)
    }

    init(labels: TopicLabels, content: CGSize, compact: Bool, size: CGFloat = 1) {
        contentWidth = max(1, content.width)
        self.labels = labels
        let font = TopicType.title((compact ? 16 : 17) * max(1, size))
        let caption = TopicType.category((compact ? 15 : 16) * max(1, size))
        titleFont = Font(font)
        categoryFont = Font(caption)
        func width(_ word: String) -> CGFloat { ceil((word as NSString).size(withAttributes: [.font: font]).width) }
        words = labels.topic.split(separator: " ").map(String.init)
        gap = width(" ")
        let label = (labels.category as NSString).size(withAttributes: [.font: caption]).width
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
                Text(labels.category).font(categoryFont).foregroundStyle(Color.muted)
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

/// Both game modes expose the same reading order. The room caller controls when
/// private information is allowed to be shown on a shared display.
struct FactPanel<Footer: View>: View {
    let level: String?
    let summary: String?
    let explanation: String?
    let source: Verdict.Source?
    let prefix: String
    @ViewBuilder let footer: () -> Footer

    var body: some View {
        VStack(alignment: .leading, spacing: Space.item) {
            if level != nil || summary != nil || explanation?.isEmpty == false || source != nil {
                HStack(spacing: Space.compact) {
                    Image(systemName: "lightbulb.fill").font(.system(size: 18))
                        .foregroundStyle(Color(rgb: 0xBF7200)).accessibilityHidden(true)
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
                Divider()
                Link(destination: url) {
                    Label(source.title, systemImage: "arrow.up.right.square").underline()
                        .fixedSize(horizontal: false, vertical: true)
                        .foregroundStyle(Color.accentPlum).frame(minHeight: Layout.target)
                }.accessibilityIdentifier("\(prefix)-source")
            }
            footer()
        }
        .font(.gameLabel(15)).multilineTextAlignment(.leading).foregroundStyle(Color.ink)
        .frame(maxWidth: .infinity, alignment: .leading).padding(Space.card).panel().arrive()
    }
}

struct AnswerPress: ButtonStyle {
    var shared = false
    @Environment(\.accessibilityReduceMotion) private var reduced

    func makeBody(configuration: Configuration) -> some View {
        configuration.label.overlay {
            if configuration.isPressed && !shared {
                RoundedRectangle(cornerRadius: Layout.buttonRadius).strokeBorder(Color.sun, lineWidth: 2)
            }
        }
        .scaleEffect(configuration.isPressed && !shared && !reduced ? 0.988 : 1)
        .animation(reduced || configuration.isPressed || shared ? nil : .easeOut(duration: 0.12), value: configuration.isPressed)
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
            .scrollContentBackground(.hidden).background(LinearGradient.gameBackground.ignoresSafeArea())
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
