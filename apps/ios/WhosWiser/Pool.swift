import SwiftUI

struct PoolView: View {
    @Environment(Game.self) private var game
    @State private var pool: Pool?
    @State private var failed = false
    @State private var revision = 0

    var body: some View {
        Page(title: "Mot alla", icon: .trophy) {
            shelf(nil, counts: pool?.mixed).accessibilityIdentifier("mixed")
            if failed {
                Button { revision += 1 } label: {
                    Label("Hämta din spelhistorik igen", systemImage: "arrow.clockwise")
                        .font(.gameCaption).foregroundStyle(Color.violet)
                        .frame(maxWidth: .infinity, minHeight: Layout.target)
                }
            }
            VStack(alignment: .leading, spacing: Space.item) {
                Text("Eller välj ett ämne").font(.sectionHeading).padding(.vertical, Space.detail)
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
                    .font(.gameLabel(14)).foregroundStyle(Color.muted)
                }
                .padding(.horizontal, Space.row).padding(.vertical, Space.item)
                .panel(radius: Layout.buttonRadius)
            } else {
                HStack(spacing: Space.row) {
                    CategoryIcon(category: nil, size: 48)
                    VStack(alignment: .leading, spacing: Space.detail) {
                        Text("Blandat").font(.heading(22))
                        Text("10 frågor från olika kategorier").font(.gameText(16))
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
                }.padding(Space.card).panel(.butter)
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
    var body: some View {
        Page(title: "Resultat", icon: .trophy) {
            if let result {
                VStack(spacing: Space.row) {
                    QuestionCategory(category: result.category ?? "Blandat")
                    Text("Omgång \(result.number)").font(.gameLabel(16))
                    Text("\(result.score) av \(result.questions.count) rätt").font(.scoreNumber(36)).foregroundStyle(Color.violet)
                    Text("Plats \(result.rank) av \(result.players) • \(seconds(result.timeMs))").font(.gameBody)
                    if let p = result.percentile {
                        Text("Du slog \(Int(p.rounded())) % av de andra spelarna.")
                    } else {
                        Text("Du är först med att klara den här omgången!")
                    }
                }.frame(maxWidth: .infinity).foregroundStyle(Color.ink).multilineTextAlignment(.center).padding(Space.card).panel(.lavender)
                if hasNext {
                    Button { game.startSet(result.category) } label: {
                        ActionLabel("Spela igen", "arrow.right", .sun)
                    }
                }
                Button { game.path = [.pool] } label: { ActionLabel("Byt ämne", "square.grid.2x2", .white) }
                Text("Antal rätt i omgången").font(.sectionHeading)
                HStack(alignment: .bottom, spacing: 5) {
                    ForEach(result.distribution.indices, id: \.self) { i in
                        VStack {
                            let n = result.distribution[i]
                            Capsule().fill(i == result.score ? Color.violet : .sea)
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
                            Text(q.correctAnswer).font(.gameLabel(16)).foregroundStyle(Color.violet)
                        }
                        Spacer()
                        Text(percent(q.correctShare)).font(.gameLabel(15)).fixedSize()
                    }.padding(Space.row).panel()
                }
                Button { game.path = [] } label: { ActionLabel("Till startsidan", "house.fill") }
            } else if failed { RetryView { await load() } }
            else { Label("Hämtar ditt resultat …", systemImage: "trophy").font(.gameBody) }
        }.task { await load() }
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
