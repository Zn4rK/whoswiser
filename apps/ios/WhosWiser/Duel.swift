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
        Page(title: "Duell", icon: .duel) {
            if let duel {
                scoreboard(duel)
                if duel.status == "open" { invitation(duel) }
                controls(duel)
                rounds(duel)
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
        VStack(spacing: Space.row) {
            Text(duel.statusLine).font(.rounded(23)).foregroundStyle(Color.violet)
            HStack {
                seat(game.player?.name, "Du", .sea)
                Text(duel.score).font(.rounded(43, .heavy)).monospacedDigit().pop(on: duel.score)
                seat(duel.opponent, duel.opponent ?? "Vän", .sun)
            }
            if duel.forfeited {
                Text("Tiden för turen gick ut.")
            } else if duel.action == .done && duel.scores[0] == duel.scores[1] && duel.winner != .draw {
                Text("Lika många rätt. Den snabbaste vann.")
            } else if let ms = duel.deadline {
                Text("Spela senast \(Date(timeIntervalSince1970: ms / 1000).formatted(.dateTime.locale(Locale(identifier: "sv_SE")).day().month().hour().minute()))")
                    .font(.rounded(14, .semibold))
            }
        }.multilineTextAlignment(.center).foregroundStyle(Color.ink).padding(Space.card).panel(.lavender, radius: 28)
    }

    private func seat(_ name: String?, _ caption: String, _ color: Color) -> some View {
        VStack {
            Avatar(name: name, color: color)
            Text(caption).font(.rounded(15, .bold)).lineLimit(1).minimumScaleFactor(0.7)
        }.frame(maxWidth: .infinity)
    }

    private func invitation(_ duel: Duel) -> some View {
        VStack(spacing: Space.item) {
            Text("Bjud in en vän").font(.sectionHeading)
            Button {
                UIPasteboard.general.string = duel.code
                copied = true
            } label: {
                HStack {
                    Text(duel.code).tracking(5).font(.rounded(31, .heavy)).foregroundStyle(Color.violet)
                    Image(systemName: copied ? "checkmark" : "doc.on.doc")
                }.frame(minHeight: Layout.target).contentShape(Rectangle())
            }.accessibilityLabel("Kopiera kod \(duel.code)")
            ShareLink(item: Settings.invite(duel.code), message: Text("Spela med mig i \(Settings.title) Använd duellkod \(duel.code).")) {
                ActionLabel("Dela inbjudan", "square.and.arrow.up", .sun)
            }
            if duel.mine {
                Text("Du kan börja spela direkt.").font(.gameCaption).foregroundStyle(Color.muted)
            }
        }.padding(Space.card).panel()
    }

    @ViewBuilder private func controls(_ duel: Duel) -> some View {
        switch duel.action {
        case .pick:
            Text("Välj kategori för rond \(duel.round + 1)").font(.sectionHeading)
            ForEach(duel.categoryChoices, id: \.self) { category in
                let selected = game.selection == .category(category)
                Button {
                    game.choose(.category(category)) {
                        let picked: Duel = try await game.api.post("duels/\(id)/category", ["category": category, "open": true])
                        try Task.checkCancellation()
                        self.duel = picked
                        // Only the active picker may open a timed question automatically.
                        if picked.action == .play, game.path.last == .duel(id), phase == .active {
                            play(picked, opening: picked.question)
                        }
                    }
                } label: {
                    HStack(spacing: Space.row) {
                        CategoryIcon(category: category)
                        VStack(alignment: .leading, spacing: Space.detail) {
                            Text(category).font(.rounded(18))
                            if selected {
                                Text("Öppnar frågan …").font(.gameCaption)
                            } else if let record = profile?.categories.first(where: { $0.category == category }) {
                                Text(record.record).font(.gameCaption).foregroundStyle(Color.muted)
                            }
                        }
                        Spacer(minLength: 0)
                        Image(systemName: "chevron.right").font(.system(size: 15, weight: .semibold))
                    }.multilineTextAlignment(.leading).padding(Space.row).panel(selected ? .sea : .white)
                }.accessibilityIdentifier("duel-category").disabled(game.selection != nil)
            }
        case .play:
            Button { play(duel) } label: { ActionLabel("Spela rond \(duel.round + 1)", "play.fill") }
        case .wait:
            if let name = duel.opponent {
                Label("\(name) spelar härnäst.", systemImage: "hourglass")
                    .font(.rounded(17, .bold)).frame(maxWidth: .infinity)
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
                } label: { ActionLabel(game.busy ? "Öppnar returmötet …" : duel.rematchId == nil ? "Spela igen" : "Öppna returmötet", "arrow.clockwise") }
            }
        }
    }

    private func play(_ duel: Duel, opening: OpeningQuestion? = nil) {
        game.play(path: "duels/\(id)", opponent: duel.opponent, opening: opening, from: game.path)
    }

    private func rounds(_ duel: Duel) -> some View {
        VStack(spacing: Space.row) {
            HStack {
                Text("Du")
                Spacer()
                Text("\(duel.totalRounds) ronder").foregroundStyle(Color.muted)
                Spacer()
                Text(duel.opponent ?? "Vän").lineLimit(1)
            }.font(.rounded(15))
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
                                Text(slot.topic ?? "Fråga \(j + 1)").font(.rounded(15, .medium))
                                Spacer()
                                MarkView(value: slot.them)
                            }
                        }
                    }
                } else {
                    HStack {
                        ForEach(0..<3) { _ in MarkView(value: nil) }
                        Spacer()
                        Text("Rond \(i+1)").font(.rounded(15, .bold)).foregroundStyle(Color.muted)
                        Spacer()
                        ForEach(0..<3) { _ in MarkView(value: nil) }
                    }
                }
                if i + 1 < duel.totalRounds { Divider() }
            }
        }.padding(Space.card).panel()
    }
}
