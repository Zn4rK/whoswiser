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
                CategorySection(items: categories, category: \.self) { category, side in
                    shelf(category, counts: pool?.categories.first { $0.category == category }, side: side)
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

    private func shelf(_ category: String?, counts: Pool.Shelf?, side: CGFloat = 40) -> some View {
        let unavailable = pool != nil && (counts?.setsTotal ?? 0) == 0
        let complete = counts.map { $0.setsTotal > 0 && $0.setsPlayed >= $0.setsTotal } ?? false
        return Button { game.startSet(category) } label: {
            if let category {
                CategoryRow(category: category, side: side) {
                    Text(category).font(.gameLabel(18))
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
            } else {
                HStack(spacing: Space.row) {
                    CategoryIcon(category: nil, size: 72)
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
    private var best: Bool { result != nil && game.progress?.best?.setId == id }

    var body: some View {
        ScrollViewReader { reader in
            page(reader)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if let result {
                actions(result)
            }
        }
        .task { await load() }
        .task { await game.refreshProgress() }
    }

    private func page(_ reader: ScrollViewProxy) -> some View {
        Page(title: daily ? "Dagens utmaning" : "Resultat", badge: best ? "Personbästa" : nil) {
            if let result {
                RoundHero(result: result, daily: daily)
                if daily {
                    Text("Nästa utmaning släpps vid midnatt svensk tid.")
                        .font(.gameBody).foregroundStyle(Color.muted)
                }
                RoundReview(result: result, reader: reader)
                if result.players > 1 {
                    RoundComparison(result: result)
                }
                Button { game.path = [] } label: { ActionLabel("Till startsidan", "house.fill", .white) }
            } else if failed { RetryView { await load() } }
            else { Label("Hämtar ditt resultat …", systemImage: "trophy").font(.gameBody) }
        }
    }

    private func actions(_ result: Standing) -> some View {
        HStack(spacing: Space.item) {
            Button { game.path = [.pool] } label: {
                Text("Byt ämne").font(.primaryAction)
                    .frame(maxWidth: .infinity, minHeight: 54)
                    .foregroundStyle(Color.ink).panel(.white, radius: 48)
            }.accessibilityIdentifier("review-subjects")
            if hasNext {
                Button { game.startSet(result.category) } label: {
                    HStack(spacing: Space.compact) {
                        Text(daily ? "Spela Mot alla" : "Spela igen").font(.primaryAction)
                        Image(systemName: daily ? "arrow.right" : "arrow.clockwise")
                            .font(.system(size: 16, weight: .semibold)).accessibilityHidden(true)
                    }
                    .lineLimit(1).minimumScaleFactor(0.8)
                    .padding(.horizontal, Space.compact)
                    .frame(maxWidth: .infinity, minHeight: 54)
                    .foregroundStyle(.white).panel(.ink, radius: 48)
                }.accessibilityIdentifier("review-replay")
            }
        }
        .buttonStyle(Press())
        .padding(.horizontal, Space.page).padding(.vertical, Space.compact)
        .frame(maxWidth: Layout.pageLimit).frame(maxWidth: .infinity)
        .background(Color.paper.ignoresSafeArea(edges: .bottom))
    }

    private func load() async {
        do {
            let result: Standing = try await game.api.get("pool/sets/\(id)/result")
            try Task.checkCancellation()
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

private struct RoundHero: View {
    let result: Standing
    let daily: Bool
    private var won: Bool {
        result.score == result.questions.count || (result.rank == 1 && result.players > 1)
    }

    var body: some View {
        HStack(spacing: Space.detail) {
            VStack(alignment: .leading, spacing: Space.detail) {
                let subject = result.category ?? "Blandat"
                Text(daily ? subject : "\(subject) · Omgång \(result.number)")
                    .font(.gameLabel(16)).fixedSize(horizontal: false, vertical: true)
                HStack(alignment: .firstTextBaseline, spacing: Space.compact) {
                    CountedScore(value: result.score).font(.scoreNumber(48))
                    Text("av \(result.questions.count) rätt").font(.heading(23))
                }
                .lineLimit(1).minimumScaleFactor(0.72)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(result.score) av \(result.questions.count) rätt")
                .accessibilityIdentifier("review-score")
                HStack(spacing: 5) {
                    Image(systemName: "timer").font(.system(size: 15, weight: .medium))
                        .accessibilityHidden(true)
                    Text(seconds(result.timeMs)).monospacedDigit()
                        .accessibilityLabel("Total tid \(seconds(result.timeMs))")
                    if result.players > 1 {
                        Text("·").accessibilityHidden(true)
                        Text("Plats \(result.rank) av \(result.players)")
                    }
                }
                .font(.gameLabel(15)).fixedSize(horizontal: false, vertical: true)
            }.frame(maxWidth: .infinity, alignment: .leading)
            if won {
                Owl(mood: "cheer").frame(width: 96, height: 96)
            } else {
                GameIcon.trophy.art(96)
            }
        }
        .padding(.leading, Space.card).padding(.trailing, Space.item).padding(.vertical, Space.row)
        .feature(source: UnitPoint(x: 0.82, y: 0.5))
    }
}

private struct RoundReview: View {
    let result: Standing
    let reader: ScrollViewProxy
    @State private var missedOnly = false
    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        let missed = result.missed
        VStack(spacing: Space.item) {
            HStack {
                Text("Facit").font(.sectionHeading).accessibilityAddTraits(.isHeader)
                Spacer()
                if !missed.isEmpty {
                    Button {
                        withAnimation(reduced ? nil : .easeInOut(duration: 0.2)) { missedOnly.toggle() }
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: missedOnly ? "checkmark" : "line.3.horizontal.decrease")
                                .font(.system(size: 14, weight: .semibold)).frame(width: 16)
                            Text("Missade \(missed.count)").font(.gameLabel(16))
                        }
                        .foregroundStyle(missedOnly ? Color.white : .accentPlum)
                        .padding(.horizontal, Space.item).padding(.vertical, Space.compact)
                        .background(missedOnly ? Color.accentPlum : .selectedTab, in: Capsule())
                        .frame(minHeight: Layout.target).contentShape(Rectangle())
                    }
                    .accessibilityLabel("\(missed.count) missade")
                    .accessibilityHint(missedOnly ? "Visa hela facit" : "Visa bara missade frågor")
                    .accessibilityAddTraits(missedOnly ? .isSelected : [])
                    .accessibilityIdentifier("review-filter")
                }
            }
            ForEach(missedOnly ? missed : Array(result.questions.indices), id: \.self) { i in
                let entry = result.questions[i]
                ReviewCard(number: i + 1, entry: entry,
                           subject: entry.category ?? result.category ?? entry.topic ?? "Blandat",
                           compare: result.players > 1, reader: reader)
                    .transition(.opacity)
            }
        }
    }
}

/// A result always shows the original choice beside the correction. More
/// context opens in place, keeping the source link outside the disclosure button.
private struct ReviewCard: View {
    let number: Int
    let entry: Standing.Entry
    let subject: String
    let compare: Bool
    let reader: ScrollViewProxy

    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var expanded = false
    @State private var press: TopicPress?

    private var hasDetails: Bool { compare || entry.note != nil || entry.sourceURL != nil }
    private var detailsID: String { "review-details-\(number)" }
    private var motion: Animation? { reduced ? nil : .smooth(duration: 0.24) }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if hasDetails {
                Button {
                    if !reduced { press = TopicPress(subject) }
                    withAnimation(motion) { expanded.toggle() }
                } label: { summary }
                .buttonStyle(.plain)
                .accessibilityValue(expanded ? "Detaljer visas" : "Detaljer dolda")
                .accessibilityHint(expanded ? "Dölj detaljer" : "Visa detaljer")
                .accessibilityIdentifier("review-question-\(number)")
                if expanded {
                    details.id(detailsID).transition(.opacity)
                }
            } else {
                summary.accessibilityIdentifier("review-question-\(number)")
            }
        }
        .multilineTextAlignment(.leading)
        .panel(radius: 22)
        .onChange(of: expanded) {
            // With no fixed anchor, only the space needed for the newly
            // opened details scrolls into view above the pinned buttons.
            guard expanded else { return }
            withAnimation(motion) { reader.scrollTo(detailsID) }
        }
    }

    private var summary: some View {
        VStack(alignment: .leading, spacing: Space.compact) {
            HStack(spacing: Space.compact) {
                CategoryIcon(category: subject, size: 28, press: press)
                Text("\(number) · \(subject)").font(.gameLabel(15))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityLabel("Fråga \(number), \(subject)")
                if let time = entry.answerTime {
                    HStack(spacing: Space.detail) {
                        Image(systemName: "timer").font(.system(size: 14, weight: .medium))
                            .accessibilityHidden(true)
                        Text(time).font(.gameLabel(15)).monospacedDigit()
                            .accessibilityLabel("Din svarstid \(time)")
                    }.fixedSize()
                }
                if hasDetails {
                    Image(systemName: "chevron.down")
                        .font(.system(size: 14, weight: .semibold)).foregroundStyle(Color.accentPlum)
                        .rotationEffect(.degrees(expanded ? 180 : 0)).accessibilityHidden(true)
                }
            }
            .foregroundStyle(Color.muted)
            Text(entry.question).font(.questionText(19)).lineSpacing(1)
                .fixedSize(horizontal: false, vertical: true)
            if let mistake = entry.mistake {
                answer(mistake, mark: .wrong)
            }
            answer(entry.correctAnswer, mark: .right)
        }
        .padding(Space.row)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private func answer(_ text: String, mark: Mark) -> some View {
        HStack(alignment: .top, spacing: Space.compact) {
            AnswerKey(index: 0, mark: mark, size: 21)
            Text(text).font(.answerText(17)).foregroundStyle(mark.text)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(mark == .right ? "Rätt svar, \(text)" : entry.yourAnswer == nil ? text : "Du svarade \(text)")
    }

    private var details: some View {
        VStack(alignment: .leading, spacing: Space.compact) {
            Divider()
            if let note = entry.note {
                Text(note).font(.gameText(16)).lineSpacing(3)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityIdentifier("review-explanation-\(number)")
            }
            if compare {
                Label("\(percent(entry.correctShare)) svarade rätt", systemImage: "person.2.fill")
                    .font(.gameLabel(15)).foregroundStyle(Color.muted)
                    .accessibilityIdentifier("review-share-\(number)")
            }
            if let url = entry.sourceURL, let source = entry.source {
                Link(destination: url) {
                    Label(source.title, systemImage: "arrow.up.right.square")
                        .font(.gameLabel(15)).underline().foregroundStyle(Color.accentPlum)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(minHeight: Layout.target)
                }.accessibilityIdentifier("review-source-\(number)")
            }
        }
        .padding(.horizontal, Space.row)
        .padding(.bottom, entry.sourceURL == nil ? Space.row : Space.compact)
    }
}

private struct RoundComparison: View {
    let result: Standing

    var body: some View {
        VStack(alignment: .leading, spacing: Space.item) {
            Text("Så gick det för alla").font(.sectionHeading).accessibilityAddTraits(.isHeader)
            if let p = result.percentile {
                Text("Du slog \(Int(p.rounded())) % av de andra spelarna.").font(.gameBody)
            }
            HStack(alignment: .bottom, spacing: 5) {
                let maximum = max(result.distribution.max() ?? 1, 1)
                ForEach(result.distribution.indices, id: \.self) { i in
                    let count = result.distribution[i]
                    let mine = i == result.score
                    VStack(spacing: Space.compact) {
                        if count > 0 {
                            Text("\(count)").font(.gameLabel(13))
                                .lineLimit(1).minimumScaleFactor(0.65)
                        }
                        Capsule().fill(mine ? Color.accentPlum : .sea)
                            .frame(height: max(4, 76 * CGFloat(count) / CGFloat(maximum)))
                        Text("\(i)").font(.gameLabel(14))
                    }
                    .foregroundStyle(mine ? Color.accentPlum : .muted)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(i) rätt, \(count) spelare\(mine ? ", ditt resultat" : "")")
                }
            }.padding(.top, Space.compact)
            Text("Antal rätt").font(.gameCaption).foregroundStyle(Color.muted)
                .frame(maxWidth: .infinity)
        }.padding(Space.card).panel()
    }
}
