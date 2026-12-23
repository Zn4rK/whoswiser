import SwiftUI

struct DuelView: View {
    let id: String
    @Environment(Game.self) private var game
    @Environment(\.scenePhase) private var phase
    @State private var duel: Duel?
    @State private var profile: Profile?
    @State private var failed = false
    @State private var copied = false

    init(id: String, preview: Duel?) {
        self.id = id
        _duel = State(initialValue: preview?.id == id ? preview : nil)
    }

    var body: some View {
        Page(title: String(localized: "Duell"), badge: duel.flatMap { $0.awaitingOpponent ? nil : String(localized: "Rond \($0.round + 1) / \($0.totalRounds)") }) {
            if let duel {
                if duel.awaitingOpponent {
                    FeatureHeading(title: duel.statusLine, icon: .duel, color: .sea,
                                   detail: String(localized: "Första ronden öppnas när din vän har loggat in och tackat ja."))
                    invitation(duel)
                } else {
                    scoreboard(duel)
                    controls(duel)
                    rounds(duel)
                }
            } else if !failed { Label("Hämtar duellen …", systemImage: "person.2").font(.gameBody) }
            if failed { RetryView { await load() } }
        }
        .task(id: phase) {
            guard phase == .active else { return }
            while !Task.isCancelled {
                await load()
                guard duel?.action != .done || duel?.rematchId == nil else { return }
                try? await Task.sleep(for: .seconds(duel?.action == .wait ? 3 : 8))
            }
        }
    }

    private func load() async {
        do {
            let current: Duel = try await game.api.get("duels/\(id)")
            guard !Task.isCancelled else { return }
            duel = current
            failed = false
            if current.action == .pick, profile == nil { profile = try? await game.api.get("profile") }
        } catch {
            guard !Task.isCancelled else { return }
            failed = true
            if (error as? Failure)?.code == "unauthorized" { game.handle(error) }
        }
    }

    private func scoreboard(_ duel: Duel) -> some View {
        VStack(spacing: Space.item) {
            if duel.action == .done, duel.winner == .seat(duel.you) {
                Owl(mood: "cheer").frame(width: 100, height: 100)
            }
            Text(duel.statusLine).font(.sectionHeading).tracking(-0.3)
                .accessibilityAddTraits(.isHeader)
            HStack {
                VStack {
                    ProfileAvatar(category: game.avatar, size: 44)
                    Text("Du").font(.gameLabel(15))
                }.frame(maxWidth: .infinity)
                Group {
                    if duel.action == .done {
                        HStack(spacing: Space.detail) {
                            CountedScore(value: duel.scores[duel.you])
                            Text("–")
                            CountedScore(value: duel.scores[1 - duel.you])
                        }
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(duel.score)
                    } else { Text(duel.score).pop(on: duel.score) }
                }
                .font(.scoreNumber(42)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                seat(duel.opponent, duel.opponent ?? String(localized: "Vän"), .sun)
            }
            if duel.forfeited {
                Text("Tiden för turen gick ut.")
            } else if duel.action == .done && duel.scores[0] == duel.scores[1] && duel.winner != .draw {
                Text("Lika många rätt. Den snabbaste vann.")
            } else if let ms = duel.deadline {
                Text(String(localized: "Spela senast \(Date(timeIntervalSince1970: ms / 1000).formatted(.dateTime.locale(AppLanguage.current.locale).day().month().hour().minute()))"))
                    .font(.gameText(14))
            }
        }
        .multilineTextAlignment(.center).foregroundStyle(Color.ink)
        .padding(Space.row).feature(.sea, source: .center)
    }

    private func seat(_ name: String?, _ caption: String, _ color: Color) -> some View {
        VStack {
            Avatar(name: name, color: color, size: 44)
            Text(caption).font(.gameLabel(15)).lineLimit(1).minimumScaleFactor(0.7)
        }.frame(maxWidth: .infinity)
    }

    private func invitation(_ duel: Duel) -> some View {
        VStack(alignment: .leading, spacing: Space.item) {
            HStack(spacing: Space.item) {
                VStack(alignment: .leading, spacing: Space.detail) {
                    Text("Bjud in en vän").font(.sectionHeading)
                    Button {
                        UIPasteboard.general.string = duel.code
                        copied = true
                    } label: {
                        HStack(spacing: Space.compact) {
                            Text(duel.code).tracking(3).font(.heading(26)).lineLimit(1).minimumScaleFactor(0.75)
                            Image(systemName: copied ? "checkmark" : "doc.on.doc")
                        }
                        .foregroundStyle(Color.accentPlum)
                        .frame(minHeight: Layout.target).contentShape(Rectangle())
                    }.accessibilityLabel(String(localized: "Kopiera kod \(duel.code)"))
                        .accessibilityIdentifier("copy-duel-code")
                }
                Spacer(minLength: 0)
                GameIcon.code.art(76)
            }
            if game.api.isReview {
                Text("Koderna fungerar bara mellan demokonton.").font(.gameCaption).foregroundStyle(Color.muted)
            } else {
                ShareLink(item: game.api.duelInvitation(duel.code)) {
                    ActionLabel(String(localized: "Dela inbjudan"), "square.and.arrow.up")
                }
                .accessibilityIdentifier("share-duel")
            }
            Text("Duellen uppdateras automatiskt.").font(.gameCaption).foregroundStyle(Color.muted)
        }.padding(Space.card).panel()
    }

    @ViewBuilder private func controls(_ duel: Duel) -> some View {
        switch duel.action {
        case .pick:
            Text(String(localized: "Välj kategori för rond \(duel.round + 1)")).font(.sectionHeading)
            CategorySection(items: duel.categoryChoices, category: \.self) { category, side in
                Button {
                    game.choose(category) {
                        let picked: Duel = try await game.api.post("duels/\(id)/category", ["category": category, "open": true])
                        try Task.checkCancellation()
                        self.duel = picked
                        // Only the active picker may open a timed question automatically.
                        if picked.action == .play, game.path.last == .duel(id), phase == .active {
                            play(picked, opening: picked.question)
                        }
                    }
                } label: {
                    CategoryRow(category: category, side: side) {
                        VStack(alignment: .leading, spacing: Space.detail) {
                            Text(CategoryArtwork.label(for: category)).font(.gameLabel(18))
                            if let record = profile?.categories.first(where: { $0.category == category }) {
                                Text(record.record).font(.gameCaption).foregroundStyle(Color.muted)
                            }
                        }
                        Spacer(minLength: 0)
                        RowIndicator()
                    }
                }.accessibilityIdentifier("duel-category")
            }
        case .play:
            if duel.rounds.indices.contains(duel.round) {
                let current = duel.rounds[duel.round]
                let index = current.questions.filter { $0.you != nil }.count + 1
                QuestionCategory(category: current.category)
                Button { play(duel) } label: { ActionLabel(String(localized: "Spela fråga \(index) av \(current.questions.count)"), "play.fill") }
            } else {
                Button { play(duel) } label: { ActionLabel(String(localized: "Spela rond \(duel.round + 1)"), "play.fill") }
            }
        case .wait:
            if let name = duel.opponent {
                Label(String(localized: "\(name) spelar härnäst."), systemImage: "hourglass")
                    .font(.gameBody).frame(maxWidth: .infinity)
            }
        case .done:
            if duel.opponent != nil {
                Button {
                    game.perform {
                        if let next = duel.rematchId {
                            game.path = [.duel(next)]
                        } else {
                            let next: Duel = try await game.api.post("duels/\(id)/rematch")
                            game.showDuel(next)
                        }
                    }
                } label: { ActionLabel(game.busy ? String(localized: "Öppnar …") : duel.rematchId == nil ? String(localized: "Spela revansch") : String(localized: "Öppna revansch"), "arrow.clockwise") }
            }
        }
    }

    private func play(_ duel: Duel, opening: OpeningQuestion? = nil) {
        guard game.signedIn, duel.action == .play else { return }
        game.play(path: "duels/\(id)", opponent: duel.opponent, opening: opening, from: game.path)
    }

    private func rounds(_ duel: Duel) -> some View {
        VStack(spacing: Space.row) {
            HStack {
                Text("Du")
                Spacer()
                Text(String(localized: "\(duel.totalRounds) ronder")).foregroundStyle(Color.muted)
                Spacer()
                Text(duel.opponent ?? String(localized: "Vän")).lineLimit(1)
            }.font(.gameLabel(15))
            ForEach(0..<duel.totalRounds, id: \.self) { i in
                if i < duel.rounds.count {
                    let round = duel.rounds[i]
                    VStack(spacing: Space.compact) {
                        QuestionCategory(category: round.category, scale: 0.9)
                        ForEach(round.questions.indices, id: \.self) { j in
                            let slot = round.questions[j]
                            HStack {
                                MarkView(value: slot.you)
                                Spacer()
                                Text(slot.topic ?? String(localized: "Fråga \(j + 1)")).font(.gameCaption)
                                Spacer()
                                MarkView(value: slot.them)
                            }
                        }
                    }
                } else {
                    HStack {
                        ForEach(0..<3) { _ in MarkView(value: nil) }
                        Spacer()
                        Text(String(localized: "Rond \(i+1)")).font(.gameLabel(15)).foregroundStyle(Color.muted)
                        Spacer()
                        ForEach(0..<3) { _ in MarkView(value: nil) }
                    }
                }
                if i + 1 < duel.totalRounds { Divider() }
            }
        }.padding(Space.card).panel()
    }
}
