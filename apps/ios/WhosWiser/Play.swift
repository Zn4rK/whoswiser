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
                    Image(systemName: "xmark").font(.rounded(18)).frame(width: 44, height: 44).panel(.white, radius: 16)
                }.accessibilityLabel("Avsluta")
                Spacer()
                if let question {
                    QuestionCategory(category: question.category, scale: 0.9)
                    Spacer()
                    Color.clear.frame(width: 44, height: 44)
                }
            }.padding(.horizontal, 22).padding(.vertical, 9)
            if let question {
                progress(question)
                if started {
                    ScrollView {
                        VStack(spacing: 15) {
                            prompt(question)
                            ForEach(question.options.indices, id: \.self) { i in option(question, i) }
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
                        }.padding(.horizontal, 22).padding(.top, 12).padding(.bottom, 30)
                    }.id(revealNumber)
                } else {
                    Spacer()
                    VStack(spacing: 12) {
                        CategoryBadge(category: question.category, size: 78)
                            .overlay { Glint(color: .sun, width: 20).offset(x: -64, y: -15) }
                            .overlay { Glint(color: .white, width: 14).offset(x: 62, y: 18) }
                        Text(question.topic).font(.rounded(43, .black)).foregroundStyle(.white)
                            .lineLimit(3).minimumScaleFactor(0.65)
                    }.multilineTextAlignment(.center).padding(.horizontal).transition(.opacity)
                    Spacer()
                }
            } else if failed {
                RetryView { revealNumber += 1 }.panel().padding()
            } else {
                Spacer()
                ProgressView().tint(.white)
                Spacer()
            }
        }
        .frame(maxWidth: 620).frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            LinearGradient(colors: [.violet, Color(rgb: 0x4423BA)],
                           startPoint: .top, endPoint: .bottom).ignoresSafeArea()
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
        HStack(spacing: 12) {
            Text("Fråga \(q.index + 1) av \(q.total)").font(.rounded(16)).foregroundStyle(.white)
            HStack(spacing: 4) {
                ForEach(0..<q.total, id: \.self) { index in
                    Capsule().fill(index < q.index ? Color.sea : index == q.index ? .sun : .white.opacity(0.23))
                        .frame(height: 7)
                }
            }.accessibilityHidden(true)
        }.padding(.horizontal, 22)
    }

    private func prompt(_ q: Question) -> some View {
        VStack(spacing: 12) {
            Text(q.topic).font(.rounded(18)).foregroundStyle(Color.sun)
            Text(q.question).font(.rounded(q.question.count > 85 ? 23 : 27)).multilineTextAlignment(.center).foregroundStyle(.white)
            // Reserve the same row for the timer, selection and verdict.
            Group {
                if let result {
                    HStack {
                        Text(result.correct ? "Rätt!" : result.timedOut ? "Tiden är ute" : "Fel svar")
                        if !result.timedOut { Text(seconds(result.elapsedMs)) }
                    }.font(.rounded(18)).padding(.horizontal, 20).padding(.vertical, 7)
                        .background(result.correct ? Color.sea : .sun, in: Capsule())
                        .accessibilityElement(children: .combine)
                        .accessibilityIdentifier("verdict")
                } else if locked {
                    HStack(spacing: 9) {
                        if !failedAnswer { ProgressView().tint(.white) }
                        Text(failedAnswer ? "Svaret kunde inte skickas" : choice == nil ? "Tiden är ute" : "Svar valt")
                    }.font(.rounded(16, .bold)).foregroundStyle(.white)
                } else {
                    TimelineView(.periodic(from: .now, by: 0.1)) { _ in
                        let time = ContinuousClock.now.duration(to: deadline).components
                        let left = max(0, Double(time.seconds) + Double(time.attoseconds) / 1e18)
                        HStack {
                            ProgressView(value: min(1, left * 1000 / q.timeLimitMs))
                                .tint(left < 5 ? .sun : .white).scaleEffect(x: 1, y: 1.8)
                            Text("\(Int(ceil(left))) s").font(.rounded(18)).monospacedDigit().foregroundStyle(.white)
                        }
                    }
                }
            }.frame(height: 38).pop(on: result?.correct == true)
        }.padding(.vertical, 8)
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
            HStack(spacing: 11) {
                ZStack {
                    if right || picked {
                        Image(systemName: mark).font(.rounded(19, .black))
                    } else {
                        Text(["A","B","C","D"][i]).font(.rounded(16))
                    }
                }.frame(width: 34, height: 34).background(right || picked ? Color.ink.opacity(0.08) : Color.option(i), in: Circle())
                    .pop(on: right || picked)
                Text(q.options[i]).font(.rounded(18, .bold)).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if opponent != nil {
                    Avatar(name: opponent, size: 30).opacity(result?.opponent?.choice == i ? 1 : 0)
                }
            }.padding(14).panel(color, radius: 20)
        }
        .buttonStyle(AnswerPress())
        .disabled(locked).accessibilityIdentifier("option-\(i)")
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
        }.padding(.top, 7).accessibilityIdentifier("continue")
        VStack(alignment: .leading, spacing: 10) {
            if let explanation = result.explanation {
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: "lightbulb.fill").foregroundStyle(Color.sun).accessibilityHidden(true)
                    Text(explanation).font(.rounded(16, .medium))
                }
            }
            if let stats = result.stats {
                let difficulty = ["easy": "Lätt", "medium": "Medel", "hard": "Svår"][stats.difficulty] ?? ""
                let share = stats.correctShare.map { "\(percent($0)) svarade rätt" } ?? "För få svar för statistik"
                Text("\(difficulty) • \(share)").font(.rounded(14, .bold))
            }
            if let source = result.source, let url = URL(string: source.url), url.scheme == "https" {
                Link(destination: url) { Label(source.title, systemImage: "link").underline() }
            }
            Button { reportSheet = true } label: { Label(reported ? "Rapporterad" : "Rapportera frågan", systemImage: "flag") }
                .disabled(reported).padding(.vertical, 6)
        }.font(.rounded(15, .medium)).foregroundStyle(.white).tint(.white)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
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
            withAnimation(reduced ? nil : .easeOut(duration: 0.10)) { started = true }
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

private struct AnswerPress: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.overlay {
            if configuration.isPressed {
                RoundedRectangle(cornerRadius: 20).strokeBorder(Color.sun, lineWidth: 4)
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
