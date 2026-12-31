import SwiftUI
import WebKit

private let markerInk = Color(rgb: 0x301B45)
private let markerMine = Color(rgb: 0x6932B5)

/// Match the numbers on the map with the reveal list even when the TV turns a page.
struct MapGuessRow: View {
    let index: Int
    let guess: RoomMap.Guess
    var mine = false
    var tv = false
    var language: AppLanguage = .current

    var body: some View {
        HStack(spacing: tv ? 16 : 9) {
            Text(verbatim: String(index + 1)).font(.scoreNumber(tv ? 21 : 15))
                .foregroundStyle(.white).frame(width: tv ? 36 : 28, height: tv ? 36 : 28)
                .background(mine ? markerMine : markerInk, in: Circle())
            Text(verbatim: guess.name).font(.heading(tv ? 26 : 17)).lineLimit(1).minimumScaleFactor(0.65)
            if mine { Text("Du").font(.gameLabel(14)).foregroundStyle(markerMine) }
            Spacer(minLength: 0)
            Text(verbatim: guess.distance(in: language)).font(.scoreNumber(tv ? 26 : 17))
                .fixedSize().foregroundStyle(guess.correct ? Mark.right.text : Color.ink)
            if guess.correct {
                Text(verbatim: "+1").font(.gameLabel(tv ? 22 : 14)).fixedSize()
                    .foregroundStyle(Mark.right.text).padding(.horizontal, 8).padding(.vertical, 4)
                    .background(Mark.right.badge, in: Capsule())
            }
        }
        .padding(.horizontal, tv ? 16 : 12).frame(height: tv ? 55 : 48)
        .panel(index == 0 ? .butter : .white, radius: tv ? 23 : 18, edge: mine ? markerMine : nil)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("map-guess-\(index)")
    }
}

/// The map has a separate, ephemeral cookie jar. A tap can update the draft
/// only. Only the native Lock button is allowed to send an answer.
private struct MapWebView: UIViewRepresentable {
    let url: URL
    let drawing: RoomMap.Drawing
    let select: (RoomMap.Pin) -> Void
    @Binding var failed: Bool

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(context.coordinator, name: "quizMap")
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.backgroundColor = .clear
        view.allowsLinkPreview = false
        view.scrollView.bounces = false
        view.scrollView.isScrollEnabled = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.load(URLRequest(url: url))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.parent = self
        context.coordinator.render(view)
    }

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        coordinator.active = false
        view.navigationDelegate = nil
        view.configuration.userContentController.removeScriptMessageHandler(forName: "quizMap")
        view.stopLoading()
    }

    @MainActor final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        var parent: MapWebView
        var active = true
        private var loaded = false
        private var sent: RoomMap.Drawing?
        private var retries = 0

        init(_ parent: MapWebView) { self.parent = parent }

        func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
            decisionHandler(action.request.url == parent.url && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
        }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard active, loaded, message.frameInfo.isMainFrame, message.webView?.url == parent.url,
                  let body = message.body as? String, let point = parent.drawing.readPin(body) else { return }
            parent.select(point)
        }

        func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
            loaded = true
            sent = nil
            render(view)
        }

        func render(_ view: WKWebView) {
            let drawing = parent.drawing
            guard active, loaded, view.url == parent.url, sent != drawing,
                  let data = try? JSONEncoder().encode(drawing) else { return }
            sent = drawing
            let json = String(decoding: data, as: UTF8.self)
            view.evaluateJavaScript("window.setQuizMap(\(json));true") { [weak self] _, error in
                guard let self, active, sent == drawing else { return }
                if error == nil { retries = 0 } else { recover(view) }
            }
        }

        /// Rotation can dismantle a loading WebKit view. A cancellation from
        /// that old view must never replace the new map with an error.
        private func recover(_ view: WKWebView) {
            guard active else { return }
            loaded = false
            sent = nil
            guard retries < 2 else { parent.failed = true; return }
            retries += 1
            let delay = Duration.milliseconds(250 * retries)
            Task { [weak self, weak view] in
                try? await Task.sleep(for: delay)
                guard let self, let view, active, !loaded, !view.isLoading else { return }
                view.load(URLRequest(url: parent.url, cachePolicy: .reloadIgnoringLocalCacheData))
            }
        }

        func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            recover(view)
        }

        func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            recover(view)
        }

        func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
            recover(view)
        }
    }
}

struct QuizMap: View {
    let drawing: RoomMap.Drawing
    var language: AppLanguage = .current
    var select: (RoomMap.Pin) -> Void = { _ in }
    @State private var failed = false

    var body: some View {
        let origin = Settings.testing ? Settings.origin : URL(string: "https://whoswiser.com")!
        let url = origin.appending(path: "map").appending(queryItems: [URLQueryItem(name: "lang", value: language.rawValue)])
        ZStack {
            Color.mist
            if failed {
                VStack(spacing: Space.row) {
                    Text("Kartan kunde inte laddas.").font(.heading(18))
                    Button { failed = false } label: { Label("Försök igen", systemImage: "arrow.clockwise") }
                }
            } else {
                MapWebView(url: url, drawing: drawing, select: select, failed: $failed).id(url)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Color.ink.opacity(0.13)).allowsHitTesting(false))
    }
}

struct RoomMapPlay: View {
    let room: Room
    let question: Question
    let map: RoomMap
    let clock: RoomQuestionClock
    let started, expired, shared: Bool
    var mirrored = false
    let pending, retrying: Bool
    @Binding var draft: RoomMap.Pin?
    let lock, retry: () -> Void

    private var revealed: Bool { room.phase == .reveal }
    private var interactive: Bool {
        started && !expired && room.phase == .question && room.choice == nil && room.you != nil && !pending && !shared
    }

    var body: some View {
        GeometryReader { geo in
            let wide = geo.size.width > 460 && geo.size.height < 450
            let width = wide ? geo.size.width * 0.42 : geo.size.width
            let title = TopicHeading(question, content: CGSize(width: width - 28, height: geo.size.height), compact: true)
            // Preserve the live web view and the draft through rotation.
            let layout = wide ? AnyLayout(HStackLayout(spacing: Space.item)) : AnyLayout(VStackLayout(spacing: Space.compact))
            TopicTimeline(start: clock.start, started: started) { motion in
                layout {
                    VStack(spacing: Space.compact) {
                        prompt(title, motion)
                        if wide { actions.opacity(motion.question) }
                    }.frame(width: width)
                    board.opacity(motion.question)
                    if !wide { actions.opacity(motion.question) }
                }
            }
        }
    }

    private func prompt(_ title: TopicHeading, _ motion: TopicMotion) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            if !mirrored {
                HStack {
                    QuestionCounter(index: room.index, total: room.total, room: true)
                    Spacer()
                    Label("\(room.answered)/\(room.players.count)", systemImage: "person.2.fill")
                        .font(.gameLabel(16)).foregroundStyle(Color.accentPlum)
                    RoomTime(room: room, clock: clock, size: 40)
                }
            }
            VStack(alignment: .leading, spacing: 4) {
                title.view(motion)
                Text(question.question).font(.questionText(22)).lineLimit(3).minimumScaleFactor(0.68)
                    .topicEntrance(motion.question).accessibilityHidden(!started).accessibilityIdentifier("question-text")
                Text("1 poäng inom \(map.radiusKm) km").font(.gameLabel(15)).foregroundStyle(Color.muted)
                    .opacity(motion.question)
            }
            .padding(.horizontal, 14).padding(.vertical, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .questionPanel(motion)
        }
    }

    private var board: some View {
        QuizMap(drawing: RoomMap.Drawing(map: map, revealed: revealed, shared: shared,
                                         interactive: interactive, draft: draft)) { point in
            guard interactive else { return }
            draft = point
            UISelectionFeedbackGenerator().selectionChanged()
        }
        .frame(minHeight: mirrored ? 0 : 250).accessibilityHidden(!started)
    }

    @ViewBuilder private var actions: some View {
        if revealed {
            VStack(alignment: .leading, spacing: 5) {
                if let target = map.target {
                    Label("Rätt plats · \(target.name)", systemImage: "mappin.circle.fill").font(.heading(20))
                        .accessibilityIdentifier("map-target")
                }
                if let nearest = room.revealedGuesses.first {
                    let tied = room.revealedGuesses.prefix { $0.km == nearest.km }.map(\.name).joined(separator: ", ")
                    Text("Närmast · \(tied) · \(nearest.distance(in: .current))").font(.gameLabel(16))
                }
                if !shared, let myGuess = room.revealedGuesses.first(where: { $0.name == room.you }) {
                    HStack {
                        Text("Du · \(myGuess.distance(in: .current))").font(.gameLabel(16))
                        Spacer(minLength: 4)
                        Text(myGuess.correct ? String(localized: "Rätt! +1 poäng") : String(localized: "Fel svar"))
                            .font(.heading(15)).accessibilityIdentifier("room-verdict")
                            .verdictBadge(myGuess.correct ? .right : .wrong, streak: 0)
                    }
                }
            }.lineLimit(1).minimumScaleFactor(0.65).frame(maxWidth: .infinity, alignment: .leading)
                .padding(12).panel(.butter)
        } else if room.you == nil {
            Label("\(room.answered) av \(room.players.count) har svarat", systemImage: "person.2.fill")
                .font(.gameLabel(17)).foregroundStyle(Color.accentPlum)
        } else if mirrored {
            Button(action: lock) { ActionLabel(String(localized: "Svara på mobilen"), "iphone") }
        } else if shared {
            Text("Sluta spegla skärmen för att svara.").font(.gameLabel(17))
        } else if retrying && !expired {
            Button(action: retry) { ActionLabel(String(localized: "Försök igen"), "arrow.clockwise") }
                .accessibilityIdentifier("room-retry")
        } else if room.choice != nil || pending || expired {
            Label(room.choice != nil ? String(localized: "Svar låst") :
                    (expired ? String(localized: "Tiden är ute") : String(localized: "Skickar svar …")),
                  systemImage: room.choice != nil ? "lock.fill" : "clock")
                .font(.heading(18)).frame(maxWidth: .infinity, minHeight: 52).panel(.mist)
        } else {
            VStack(spacing: Space.compact) {
                Text(draft == nil ? String(localized: "Tryck på kartan för att sätta en nål.") :
                        String(localized: "Flytta nålen genom att trycka igen."))
                    .font(.gameLabel(15)).foregroundStyle(Color.muted).lineLimit(1).minimumScaleFactor(0.7)
                Button(action: lock) { ActionLabel(String(localized: "Lås svar"), "lock.fill") }
                    .disabled(draft == nil || !interactive).accessibilityIdentifier("map-lock")
            }
        }
    }
}
