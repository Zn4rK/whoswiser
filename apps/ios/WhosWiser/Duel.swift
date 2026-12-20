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
        Page(title: "Duell", icon: duel?.status == "open" ? nil : .duel) {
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
            if duel.action == .done, duel.winner == .seat(duel.you) {
                Owl(mood: "cheer").frame(width: 100, height: 100)
            }
            Text(duel.statusLine).font(.heading(23)).tracking(-0.3)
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
                .font(.scoreNumber(43)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                seat(duel.opponent, duel.opponent ?? "Vän", .lavender)
            }
            if duel.forfeited {
                Text("Tiden för turen gick ut.")
            } else if duel.action == .done && duel.scores[0] == duel.scores[1] && duel.winner != .draw {
                Text("Lika många rätt. Den snabbaste vann.")
            } else if let ms = duel.deadline {
                Text("Spela senast \(Date(timeIntervalSince1970: ms / 1000).formatted(.dateTime.locale(Locale(identifier: "sv_SE")).day().month().hour().minute()))")
                    .font(.gameText(14))
            }
        }
        .multilineTextAlignment(.center).foregroundStyle(Color.ink)
        .padding(Space.card).feature(.sea, source: UnitPoint(x: 0.8, y: 0.48))
    }

    private func seat(_ name: String?, _ caption: String, _ color: Color) -> some View {
        VStack {
            Avatar(name: name, color: color)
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
                    }.accessibilityLabel("Kopiera kod \(duel.code)")
                }
                Spacer(minLength: 0)
                GameIcon.duel.art(76)
            }
            ShareLink(item: Settings.invite(duel.code), message: Text("Spela med mig i \(Settings.title) Använd duellkod \(duel.code).")) {
                ActionLabel("Dela inbjudan", "square.and.arrow.up")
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
                    HStack(spacing: Space.item) {
                        CategoryIcon(category: category)
                        VStack(alignment: .leading, spacing: Space.detail) {
                            Text(category).font(.gameLabel(18))
                            if let record = profile?.categories.first(where: { $0.category == category }) {
                                Text(record.record).font(.gameCaption).foregroundStyle(Color.muted)
                            }
                        }
                        Spacer(minLength: 0)
                        RowIndicator()
                    }.multilineTextAlignment(.leading)
                        .padding(.horizontal, Space.row).padding(.vertical, Space.item)
                        .panel(radius: Layout.buttonRadius)
                }.accessibilityIdentifier("duel-category")
            }
        case .play:
            Button { play(duel) } label: { ActionLabel("Spela rond \(duel.round + 1)", "play.fill") }
        case .wait:
            if let name = duel.opponent {
                Label("\(name) spelar härnäst.", systemImage: "hourglass")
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
                } label: { ActionLabel(game.busy ? "Öppnar …" : duel.rematchId == nil ? "Spela revansch" : "Öppna revansch", "arrow.clockwise") }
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
                                Text(slot.topic ?? "Fråga \(j + 1)").font(.gameCaption)
                                Spacer()
                                MarkView(value: slot.them)
                            }
                        }
                    }
                } else {
                    HStack {
                        ForEach(0..<3) { _ in MarkView(value: nil) }
                        Spacer()
                        Text("Rond \(i+1)").font(.gameLabel(15)).foregroundStyle(Color.muted)
                        Spacer()
                        ForEach(0..<3) { _ in MarkView(value: nil) }
                    }
                }
                if i + 1 < duel.totalRounds { Divider() }
            }
        }.padding(Space.card).panel()
    }
}
