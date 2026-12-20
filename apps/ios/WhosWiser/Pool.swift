import SwiftUI

struct PoolView: View {
    @Environment(Game.self) private var game
    @State private var pool: Pool?
    @State private var ticket: PoolNext.Ticket?
    @State private var failed = false

    var body: some View {
        Page(title: "Mot alla", icon: .trophy) {
            VStack(alignment: .leading, spacing: Space.compact) {
                Text("Vad kan du bäst?").font(.pageHeading)
                Text("Svara på tio frågor och jämför dig med andra som fått samma frågor.")
                    .font(.gameBody).foregroundStyle(Color.muted)
            }
            if let pool {
                shelf(pool.mixed).accessibilityIdentifier("mixed")
                VStack(alignment: .leading, spacing: Space.row) {
                    Text("Välj ett ämne").font(.sectionHeading)
                    ForEach(pool.categories, id: \.category) { shelf($0) }
                }
            } else if failed {
                RetryView { await load() }
            } else { ProgressView() }
        }.task { await load() }
    }

    private func load() async {
        do {
            pool = try await game.api.get("pool")
            let next: PoolNext = try await game.api.post("pool/next")
            ticket = next.ticket
        } catch {
            failed = true
            if (error as? Failure)?.code == "unauthorized" { game.handle(error) }
        }
    }

    private func shelf(_ item: Pool.Shelf) -> some View {
        let mixed = item.category == nil
        let complete = item.setsPlayed >= item.setsTotal
        return Button { game.startSet(item.category) } label: {
            HStack(spacing: Space.row) {
                CategoryIcon(category: item.category, size: mixed ? 42 : 40)
                VStack(alignment: .leading, spacing: Space.detail) {
                    Text(item.category ?? "Blandat").font(mixed ? .sectionHeading : .rounded(18)).foregroundStyle(Color.ink)
                    if mixed, let ticket, ticket.answered > 0 {
                        Text("Fortsätt set \(ticket.number) • \(ticket.answered) av \(ticket.questionCount) svar")
                    } else {
                        Text("\(item.setsPlayed) av \(item.setsTotal) set klara")
                    }
                }.font(.gameCaption).foregroundStyle(mixed ? Color.ink : .muted)
                Spacer(minLength: 0)
                Image(systemName: complete ? "checkmark" : "chevron.right").font(.system(size: 15, weight: .semibold))
            }.multilineTextAlignment(.leading)
                .foregroundStyle(Color.ink)
                .padding(mixed ? Space.card : Space.row).panel(mixed ? .sun : .white)
        }.disabled(complete)
    }
}

struct ResultsView: View {
    let id: String
    @Environment(Game.self) private var game
    @State private var result: Standing?
    @State private var failed = false
    @State private var hasNext = false
    var body: some View {
        Page(title: "Resultat", icon: .trophy) {
            if let result {
                VStack(spacing: Space.row) {
                    QuestionCategory(category: result.category ?? "Blandat")
                    Text("Set \(result.number)").font(.rounded(16))
                    Text("\(result.score) av \(result.questions.count) rätt").font(.rounded(38, .heavy)).foregroundStyle(Color.violet)
                    Text("Plats \(result.rank) av \(result.players) • \(seconds(result.timeMs))").font(.rounded(19))
                    if let p = result.percentile {
                        Text("Du slog \(Int(p.rounded())) % av de andra spelarna.")
                    } else {
                        Text("Du är först med att klara det här setet!")
                    }
                }.frame(maxWidth: .infinity).foregroundStyle(Color.ink).multilineTextAlignment(.center).padding(Space.card).skyPanel()
                if hasNext {
                    Button { game.startSet(result.category) } label: { ActionLabel("Nästa set", "arrow.right", .sun) }
                }
                Button { game.path = [.pool] } label: { ActionLabel("Byt ämne", "square.grid.2x2", .white) }
                Text("Antal rätt i setet").font(.sectionHeading)
                HStack(alignment: .bottom, spacing: 5) {
                    ForEach(result.distribution.indices, id: \.self) { i in
                        VStack {
                            let n = result.distribution[i]
                            Capsule().fill(i == result.score ? Color.violet : .sea)
                                .frame(height: max(4, 90 * CGFloat(n) / CGFloat(max(result.distribution.max() ?? 1, 1))))
                            Text("\(i)").font(.rounded(12))
                        }.accessibilityElement(children: .ignore).accessibilityLabel("\(i) rätt, \(result.distribution[i]) spelare")
                    }
                }.padding(Space.card).panel()
                Text("Andel som svarade rätt").font(.sectionHeading)
                ForEach(result.questions.indices, id: \.self) { i in
                    let q = result.questions[i]
                    HStack(alignment: .top) {
                        MarkView(value: q.you)
                        VStack(alignment: .leading, spacing: 6) {
                            Text(q.question).font(.rounded(16, .bold))
                            Text(q.correctAnswer).font(.rounded(16)).foregroundStyle(Color.violet)
                        }
                        Spacer()
                        Text(percent(q.correctShare)).font(.rounded(15)).fixedSize()
                    }.padding(Space.row).panel()
                }
                Button { game.path = [] } label: { ActionLabel("Till startsidan", "house.fill") }
            } else if failed { RetryView { await load() } }
            else { ProgressView() }
        }.task { await load() }
    }

    private func load() async {
        do {
            let result: Standing = try await game.api.get("pool/sets/\(id)/result")
            self.result = result
            let plan: PoolNext = try await game.api.post("pool/next", result.category.map { ["category": $0] } ?? [:])
            hasNext = plan.ticket != nil
        } catch {
            failed = true
            if (error as? Failure)?.code == "unauthorized" { game.handle(error) }
        }
    }
}
