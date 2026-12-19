import SwiftUI

/// A second layout of the host's live room. No independent session or network requests.
struct SofaScreen: View {
    let room: Room
    let qr: UIImage?
    let deadline: ContinuousClock.Instant
    let reconnecting: Bool
    let canAdvance: Bool
    let sending, needsRetry: Bool
    let choose: (Int) -> Void
    let retry: () -> Void
    let close, advance, restart, cancel: () -> Void
    @State private var showAnswers = false
    @Environment(\.scenePhase) private var scenePhase
    @State private var previousIdleSetting: Bool?

    var body: some View {
        GeometryReader { geo in
            let scale = min(1.7, max(0.9, min(geo.size.width, geo.size.height) / 370))
            VStack(spacing: 10 * scale) {
                let compact = geo.size.width < 600 * scale
                header(scale, compact: compact)
                if compact, let question = room.question {
                    QuestionCategory(category: question.category, scale: scale)
                }
                GeometryReader { content in
                    switch room.phase {
                    case .lobby: welcome(content.size)
                    case .question, .reveal:
                        if room.phase == .reveal && showAnswers { review(scale) }
                        else if let q = room.question { board(q, size: content.size) }
                    case .finished: podium(scale)
                    }
                }
                footer(scale)
            }
            .padding(.horizontal, 15 * scale)
            .padding(.vertical, 8 * scale)
            .foregroundStyle(.white)
            .buttonStyle(Press())
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .background {
            LinearGradient(colors: [.violet, Color(rgb: 0x4125BC)], startPoint: .topLeading, endPoint: .bottomTrailing)
                .ignoresSafeArea()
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

    private func header(_ scale: CGFloat, compact: Bool) -> some View {
        HStack(spacing: 10) {
            Button(action: close) {
                Image(systemName: "arrow.down.right.and.arrow.up.left")
                    .font(.rounded(18 * scale)).frame(width: 44 * scale, height: 44 * scale)
                    .background(.white.opacity(0.16), in: Circle())
            }.accessibilityLabel("Stäng helskärm").accessibilityIdentifier("close-presentation")
            if room.phase == .question || room.phase == .reveal {
                Text("Fråga \(room.index + 1) av \(room.total)").font(.rounded(19 * scale))
                    .accessibilityIdentifier("room-progress")
            } else {
                Text("Soffquiz").font(.rounded(22 * scale, .black))
            }
            Spacer(minLength: 0)
            if !compact, let question = room.question {
                QuestionCategory(category: question.category, scale: scale)
                Spacer(minLength: 0)
            }
            if reconnecting {
                Label("Återansluter", systemImage: "wifi.exclamationmark")
            } else if room.phase == .question {
                Label("\(room.answered) av \(room.players.count) svar", systemImage: "person.2.fill")
            } else if room.phase == .reveal {
                Text("\(room.numberCorrect) av \(room.players.count) rätt").foregroundStyle(Color.sea)
            } else {
                Text("Rum \(room.code)").foregroundStyle(Color.sun)
            }
            if room.phase == .question || room.phase == .reveal {
                Button(action: cancel) {
                    ViewThatFits(in: .horizontal) {
                        Text("Avbryt quiz").font(.rounded(15 * scale)).fixedSize()
                        Image(systemName: "xmark.circle.fill").font(.rounded(21 * scale))
                    }
                    .padding(.horizontal, 10 * scale).frame(height: 42 * scale)
                    .background(.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 16))
                }
                .accessibilityLabel("Avbryt quiz").accessibilityIdentifier("room-cancel")
            }
        }.font(.rounded(17 * scale)).lineLimit(1).minimumScaleFactor(0.72)
    }

    private func welcome(_ size: CGSize) -> some View {
        let wide = size.width > size.height
        let span = min(size.width, size.height)
        let layout = wide ? AnyLayout(HStackLayout(spacing: 22)) : AnyLayout(VStackLayout(spacing: 16))
        return layout {
            VStack(spacing: max(4, span * 0.025)) {
                ZStack {
                    Circle().fill(Color.sun).padding(5)
                    Owl()
                }.frame(height: span * (wide ? 0.42 : 0.32))
                    .overlay(alignment: .topTrailing) {
                        Spark().fill(Color.sun).frame(width: span * 0.1, height: span * 0.14)
                            .offset(x: span * 0.04, y: -3)
                    }
                Text("Häng med!").font(.rounded(min(69, span * 0.155), .black)).foregroundStyle(Color.sun)
                Text("Skanna för att gå med och rösta.").font(.rounded(min(32, max(17, span * 0.074)), .bold))
                    .multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.78)
                if let voting = room.voting {
                    Text("\(room.questionCount) • \(voting.summary)").foregroundStyle(Color.sun)
                        .font(.rounded(min(25, span * 0.068), .bold)).multilineTextAlignment(.center)
                        .lineLimit(2).minimumScaleFactor(0.75)
                } else if !room.players.isEmpty {
                    Text(room.players.map(\.name).prefix(4).joined(separator: "  ·  "))
                        .lineLimit(1).font(.rounded(min(25, span * 0.068), .bold))
                }
            }.frame(maxWidth: .infinity)
            if let qr {
                let length = min(wide ? size.width * 0.42 : size.width * 0.84,
                                 size.height * (wide ? 0.95 : 0.49))
                Image(uiImage: qr).interpolation(.none).resizable()
                    .padding(length * 0.075).frame(width: length, height: length)
                    .background(.white, in: RoundedRectangle(cornerRadius: length * 0.09))
                    .accessibilityLabel("QR-kod för rum \(room.code)")
            }
        }.frame(width: size.width, height: size.height)
    }

    private func board(_ q: Question, size: CGSize) -> some View {
        let wide = size.width > size.height
        let heading = min(52, wide ? size.height * 0.12 : size.width * 0.088)
        let gap = max(8, min(18, size.height * 0.042))
        return VStack(spacing: gap) {
            Text(q.question)
                .font(.rounded(heading, .black)).multilineTextAlignment(.center)
                .lineLimit(wide ? 3 : 6).minimumScaleFactor(0.55)
                .frame(maxWidth: .infinity, minHeight: 0, maxHeight: .infinity)
            VStack(spacing: gap) {
                ForEach(0..<2, id: \.self) { row in
                    HStack(spacing: gap) {
                        ForEach(0..<2, id: \.self) { col in
                            let i = row * 2 + col
                            Button { choose(i) } label: {
                                option(q.options[i], index: i, wide: wide, size: size)
                            }
                            .accessibilityIdentifier("room-answer-\(i)")
                            .disabled(room.you == nil || room.phase != .question || room.choice != nil || sending)
                        }
                    }
                }
            }.frame(height: size.height * 0.58)
        }.frame(width: size.width, height: size.height)
    }

    private func option(_ title: String, index: Int, wide: Bool, size: CGSize) -> some View {
        let correct = room.correctChoice == index
        let names = room.names(for: index)
        let tone: Color = [.sun, .sea, .coral, .mist][index]
        let font = min(37, max(17, wide ? size.height * 0.093 : size.width * 0.057))
        let layout = wide ? AnyLayout(HStackLayout(spacing: 10)) : AnyLayout(VStackLayout(spacing: 8))
        return layout {
            ZStack {
                Circle().fill(correct ? Color.ink : tone)
                if correct {
                    Image(systemName: "checkmark").foregroundStyle(Color.sea)
                } else {
                    Text(["A","B","C","D"][index])
                }
            }.font(.rounded(font * 0.86, .black)).frame(width: font * 1.52, height: font * 1.52)
            VStack(alignment: wide ? .leading : .center, spacing: 3) {
                Text(title).font(.rounded(font)).multilineTextAlignment(wide ? .leading : .center)
                    .lineLimit(wide ? 2 : 5).minimumScaleFactor(0.52)
                if let first = names.first {
                    // Keep the answer readable. The host can show the full list via Alla svar.
                    ViewThatFits(in: .horizontal) {
                        Text(names.joined(separator: " · ")).fixedSize()
                        HStack(spacing: 5) {
                            Text(first).lineLimit(1).minimumScaleFactor(0.72)
                            if names.count > 1 { Text("+\(names.count - 1)").fixedSize() }
                        }
                    }
                    .font(.rounded(max(13, font * 0.68), .bold))
                    .fixedSize(horizontal: false, vertical: true)
                    .layoutPriority(1)
                }
            }.frame(maxWidth: .infinity, alignment: wide ? .leading : .center)
        }
        .foregroundStyle(Color.ink).padding(.horizontal, font * 0.54)
        .padding(.vertical, 4)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .panel(correct ? .sea : .white, radius: font * 0.78)
        .opacity(room.phase != .reveal || correct ? 1 : names.isEmpty ? 0.62 : 0.90)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private func footer(_ scale: CGFloat) -> some View {
        if room.phase == .question, let q = room.question {
            TimelineView(.periodic(from: .now, by: 0.1)) { _ in
                let time = ContinuousClock.now.duration(to: deadline).components
                let left = max(0, Double(time.seconds) + Double(time.attoseconds) / 1e18)
                HStack(spacing: 18) {
                    if needsRetry {
                        Button("Skicka igen", action: retry).font(.rounded(16 * scale)).fixedSize()
                    } else if room.you != nil {
                        // Shared screen. Never echo the host's private choice or result.
                        Text(room.choice != nil ? "Svar låst" : sending ? "Skickar …" : "Välj ett svar")
                            .font(.rounded(16 * scale)).fixedSize().accessibilityIdentifier("shared-answer-status")
                    }
                    ProgressView(value: min(1, left * 1000 / q.timeLimitMs))
                        .tint(left <= 5 ? .sun : .sea).scaleEffect(x: 1, y: 2)
                    Text("\(Int(ceil(left))) s").font(.rounded(23 * scale, .black)).monospacedDigit()
                }
            }.frame(height: 44 * scale)
        } else {
            HStack(spacing: 12) {
                if room.phase == .lobby {
                    Label("\(room.players.count) spelare", systemImage: "person.2.fill")
                } else if room.phase == .reveal {
                    Button { showAnswers.toggle() } label: {
                        Label(showAnswers ? "Visa frågan" : "Alla svar", systemImage: showAnswers ? "rectangle.grid.2x2" : "list.bullet")
                            .padding(.horizontal, 12).frame(height: 43 * scale)
                            .background(.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 16))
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
                let title = end ? "Spela igen" : room.phase == .lobby ? "Starta quizet" :
                    room.index + 1 == room.total ? "Visa resultat" : "Nästa fråga"
                Button(action: end ? restart : advance) {
                    HStack {
                        Text(title)
                        Image(systemName: end ? "arrow.clockwise" : "arrow.right")
                    }
                    .foregroundStyle(Color.ink).padding(.horizontal, 18)
                    .frame(height: 43 * scale).panel(.sun, radius: 16)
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
            Label("Slutresultat", systemImage: "trophy.fill").font(.rounded(31 * scale, .black))
                .foregroundStyle(Color.sun)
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
