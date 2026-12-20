import SwiftUI

struct PoolView: View {
    @Environment(Game.self) private var game
    @State private var pool: Pool?
    @State private var failed = false
    @State private var revision = 0

    var body: some View {
        Page(title: "Mot alla") {
            shelf(nil, counts: pool?.mixed).accessibilityIdentifier("mixed")
            if failed {
                Button { revision += 1 } label: {
                    Label("Hämta din spelhistorik igen", systemImage: "arrow.clockwise")
                        .font(.gameCaption).foregroundStyle(Color.accentPlum)
                        .frame(maxWidth: .infinity, minHeight: Layout.target)
                }
            }
            VStack(alignment: .leading, spacing: Space.item) {
                HStack(alignment: .firstTextBaseline, spacing: Space.compact) {
                    Text("Välj ämne").font(.sectionHeading).accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    Text("Klara omgångar").font(.gameLabel(15)).foregroundStyle(Color.muted)
                        .padding(.trailing, Space.row)
                }.padding(.vertical, Space.detail)
                let categories = CategoryArtwork.orderedCategories(including: pool?.categories.compactMap(\.category) ?? [])
                ForEach(categories, id: \.self) { category in
                    shelf(category, counts: pool?.categories.first { $0.category == category })
                        .accessibilityIdentifier("pool-\(CategoryArtwork.name(for: category))")
                }
            }
        }.task(id: revision) { await load() }
    }

    private func load() async {
        failed = false
        do {
            let overview: Pool = try await game.api.get("pool")
            try Task.checkCancellation()
            pool = overview
        } catch {
            guard !Task.isCancelled else { return }
            failed = true
            if (error as? Failure)?.code == "unauthorized" { game.handle(error) }
        }
    }

    private func shelf(_ category: String?, counts: Pool.Shelf?) -> some View {
        let unavailable = pool != nil && (counts?.setsTotal ?? 0) == 0
        let complete = counts.map { $0.setsTotal > 0 && $0.setsPlayed >= $0.setsTotal } ?? false
        return Button { game.startSet(category) } label: {
            if let category {
                HStack(spacing: Space.item) {
                    CategoryIcon(category: category)
                    Text(category).font(.gameLabel(18)).multilineTextAlignment(.leading)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    // Reserve the same trailing space before and after the network response.
                    Group {
                        if unavailable {
                            Text("–").accessibilityLabel("Inte tillgängligt just nu")
                        } else if let counts {
                            Text("\(counts.setsPlayed) / \(counts.setsTotal)").monospacedDigit()
                                .accessibilityLabel("\(counts.setsPlayed) av \(counts.setsTotal) omgångar klara")
                        } else { RowIndicator() }
                    }
                    .frame(width: 60, alignment: .trailing).lineLimit(1).minimumScaleFactor(0.8)
                    .font(.gameLabel(15)).foregroundStyle(Color.muted)
                }
                .padding(.horizontal, Space.row).padding(.vertical, Space.item)
                .panel(radius: Layout.buttonRadius)
            } else {
                HStack(spacing: Space.row) {
                    GameIcon.trophy.art(72)
                    VStack(alignment: .leading, spacing: Space.detail) {
                        Text("Blandat").font(.heading(25)).tracking(-0.4)
                        Text("10 frågor från olika ämnen").font(.gameText(16))
                        Group {
                            if unavailable {
                                Text("Inte tillgängligt just nu")
                            } else if let ticket = pool?.resumeMixed, ticket.answered > 0 {
                                Text("Fortsätt omgång \(ticket.number) • \(ticket.answered) av \(ticket.questionCount) svar")
                            } else if let counts {
                                Text("\(counts.setsPlayed) av \(counts.setsTotal) omgångar klara")
                            } else {
                                Color.clear.frame(height: 18).accessibilityHidden(true)
                            }
                        }
                        .font(.gameText(14)).lineLimit(1).minimumScaleFactor(0.75)
                        .frame(minHeight: 18)
                    }
                    .multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                }.padding(Space.card).feature(source: UnitPoint(x: 0.16, y: 0.5))
            }
        }.disabled(unavailable || complete).opacity(unavailable ? 0.65 : 1)
    }
}

struct ResultsView: View {
    let id: String
    @Environment(Game.self) private var game
    @State private var result: Standing?
    @State private var hasNext = false
    @State private var failed = false
    private var daily: Bool { id.hasPrefix("daily-") }

    var body: some View {
        Page(title: daily ? "Dagens utmaning" : "Resultat", icon: .trophy) {
            if let result {
                VStack(spacing: Space.row) {
                    QuestionCategory(category: result.category ?? "Blandat")
                    if result.rank == 1 && result.players > 1 || result.score == result.questions.count {
                        Owl(mood: "cheer").frame(width: 104, height: 104)
                    }
                    if game.progress?.best?.setId == id {
                        Text("Personbästa").font(.heading(18))
                    } else if !daily {
                        Text("Omgång \(result.number)").font(.gameLabel(16))
                    }
                    HStack(spacing: Space.compact) {
                        CountedScore(value: result.score)
                        Text("av \(result.questions.count) rätt")
                    }
                    .font(.heading(34)).lineLimit(1).minimumScaleFactor(0.7)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(result.score) av \(result.questions.count) rätt")
                    Text("Plats \(result.rank) av \(result.players) • \(seconds(result.timeMs))").font(.gameBody)
                    if let p = result.percentile {
                        Text("Du slog \(Int(p.rounded())) % av de andra spelarna.")
                    } else {
                        Text("Du är först med att klara den här omgången!")
                    }
                }.frame(maxWidth: .infinity).foregroundStyle(Color.ink).multilineTextAlignment(.center).padding(Space.card).feature()
                if daily {
                    Text("Du har klarat dagens quiz. Nästa utmaning släpps vid midnatt svensk tid.")
                        .font(.gameBody).foregroundStyle(Color.muted)
                }
                if hasNext {
                    Button { game.startSet(result.category) } label: {
                        ActionLabel(daily ? "Spela Mot alla" : "Spela igen", "arrow.right")
                    }
                }
                Button { game.path = [.pool] } label: { ActionLabel("Byt ämne", "square.grid.2x2", .white) }
                Text("Antal rätt i omgången").font(.sectionHeading)
                HStack(alignment: .bottom, spacing: 5) {
                    ForEach(result.distribution.indices, id: \.self) { i in
                        VStack {
                            let n = result.distribution[i]
                            Capsule().fill(i == result.score ? Color.accentPlum : .sea)
                                .frame(height: max(4, 90 * CGFloat(n) / CGFloat(max(result.distribution.max() ?? 1, 1))))
                            Text("\(i)").font(.gameText(12))
                        }.accessibilityElement(children: .ignore).accessibilityLabel("\(i) rätt, \(result.distribution[i]) spelare")
                    }
                }.padding(Space.card).panel()
                Text("Andel som svarade rätt").font(.sectionHeading)
                ForEach(result.questions.indices, id: \.self) { i in
                    let q = result.questions[i]
                    HStack(alignment: .top) {
                        MarkView(value: q.you)
                        VStack(alignment: .leading, spacing: 6) {
                            Text(q.question).font(.gameLabel(16))
                            Text(q.correctAnswer).font(.gameLabel(16)).foregroundStyle(Color.accentPlum)
                        }
                        Spacer()
                        Text(percent(q.correctShare)).font(.gameLabel(15)).fixedSize()
                    }.padding(Space.row).panel()
                }
                Button { game.path = [] } label: { ActionLabel("Till startsidan", "house.fill") }
            } else if failed { RetryView { await load() } }
            else { Label("Hämtar ditt resultat …", systemImage: "trophy").font(.gameBody) }
        }.task { await load() }
        .task { await game.refreshProgress() }
    }

    private func load() async {
        do {
            let result: Standing = try await game.api.get("pool/sets/\(id)/result")
            self.result = result
            // A completed or quarantined category might have no further playable rounds.
            let plan: PoolNext = try await game.api.post("pool/next", result.category.map { ["category": $0] } ?? [:])
            hasNext = plan.ticket != nil
        } catch {
            guard !Task.isCancelled else { return }
            failed = true
            if (error as? Failure)?.code == "unauthorized" { game.handle(error) }
        }
    }
}
