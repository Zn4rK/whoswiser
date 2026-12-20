import SwiftUI

struct ProfileView: View {
    @Environment(Game.self) private var game
    @State private var profile: Profile?
    @State private var failed = false

    var body: some View {
        Page(title: "Din profil") {
            if let name = profile?.name ?? game.player?.name {
                ticket(name)
            }
            if let strongest = profile?.strongest {
                HStack(spacing: Space.item) {
                    CategoryIcon(category: strongest, size: 32)
                    Text("Starkast i \(strongest)").font(.gameLabel(18))
                }
            }
            AccountPanel()
            if let profile {
                Text("Din nivå per ämne").font(.sectionHeading).accessibilityAddTraits(.isHeader)
                if let weakest = profile.weakest, weakest != profile.strongest {
                    Button { game.startSet(weakest) } label: {
                        ActionLabel("Öva på \(weakest)", "arrow.right")
                    }
                }
                ForEach(profile.categories, id: \.category) { item in
                    Button { game.startSet(item.category) } label: {
                        HStack(spacing: Space.row) {
                            CategoryIcon(category: item.category)
                            VStack(alignment: .leading, spacing: Space.detail) {
                                Text(item.category).font(.heading(18))
                                if item.answered > 0 {
                                    Text("\(item.correct) av \(item.answered) rätt · \(seconds(item.avgMs)) i snitt")
                                        .font(.gameCaption).foregroundStyle(Color.muted)
                                    Text("Nivå \(item.level) av 10")
                                        .font(.gameLabel(15)).foregroundStyle(Color.accentPlum)
                                        .accessibilityValue("Färdighet \(percent(item.skill))")
                                    GeometryReader { geo in
                                        Capsule().fill(Color.mist)
                                        Capsule().fill(Color.accentPlum)
                                            .frame(width: geo.size.width * CGFloat(min(1, max(0, item.skill))))
                                    }.frame(height: 8)
                                    if let p = item.percentile {
                                        Text("Bättre än \(Int(p.rounded())) % av spelarna")
                                            .font(.gameText(14)).foregroundStyle(Color.muted)
                                    }
                                } else {
                                    Text(item.record).font(.gameCaption).foregroundStyle(Color.muted)
                                }
                            }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                            RowIndicator()
                        }.padding(Space.row).panel(radius: Layout.buttonRadius)
                    }.accessibilityHint("Spela en omgång i \(item.category)")
                }
            } else if failed { RetryView { await load() } }
        }.task { await load() }
    }

    private func ticket(_ name: String) -> some View {
        PlayerTicket(label: game.signedIn ? "Spelare" : "Gäst", art: .trophy) {
            Text(name).font(.heading(28)).tracking(-0.5).lineLimit(2).minimumScaleFactor(0.75)
                .accessibilityAddTraits(.isHeader)
            if let profile, profile.answered > 0 {
                Text("\(profile.correct) av \(profile.answered) rätt").font(.gameLabel(16))
            }
        } stub: {
            if let profile, profile.answered > 0 {
                HStack(spacing: Space.item) {
                    tally("Norden", profile.scopes.local)
                    Rectangle().fill(Color.ink.opacity(0.16)).frame(width: 1, height: 36)
                    tally("Övriga världen", profile.scopes.global)
                }
            } else {
                Text(profile == nil
                     ? (failed ? "Statistik saknas" : "Hämtar statistik …")
                     : "Spela din första omgång så ser du vilka ämnen du är bäst på.")
                    .font(.gameCaption).frame(maxWidth: .infinity, minHeight: 50, alignment: .leading)
            }
        }
    }

    private func tally(_ label: String, _ item: Profile.Tally) -> some View {
        VStack(spacing: Space.detail) {
            Text(label).font(.gameLabel(15)).lineLimit(1).minimumScaleFactor(0.8)
            Text(item.answered == 0 ? "–" : "\(item.correct) / \(item.answered)").font(.scoreNumber(23)).lineLimit(1).minimumScaleFactor(0.65)
        }.frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(item.answered == 0 ? "\(label), inga svar än" : "\(label), \(item.correct) av \(item.answered) rätt")
    }

    private func load() async {
        failed = false
        do { profile = try await game.api.get("profile") }
        catch {
            guard !Task.isCancelled else { return }
            failed = true
            if (error as? Failure)?.code == "unauthorized" { game.handle(error) }
        }
    }
}
