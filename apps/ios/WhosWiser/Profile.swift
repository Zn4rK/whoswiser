import SwiftUI

struct ProfileView: View {
    @Environment(Game.self) private var game
    @State private var profile: Profile?
    @State private var failed = false

    var body: some View {
        Page(title: "Din profil") {
            if let name = profile?.name ?? game.player?.name {
                HStack(spacing: Space.row) {
                    VStack(alignment: .leading, spacing: Space.detail) {
                        Text(game.signedIn ? "Spelare" : "Gäst").font(.gameLabel(15))
                            .foregroundStyle(Color.muted)
                        Text(name).font(.heading(28)).tracking(-0.5).lineLimit(2).minimumScaleFactor(0.75)
                            .accessibilityAddTraits(.isHeader)
                        if let profile {
                            Text("\(profile.correct) rätt av \(profile.answered) svar").font(.gameLabel(16))
                        } else {
                            Text(failed ? "Statistik saknas" : "Hämtar statistik …").font(.gameLabel(16))
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    Avatar(name: name, color: .white, size: 68)
                }
                .padding(Space.card).feature(.lavender, source: UnitPoint(x: 0.84, y: 0.5))
            }
            AccountPanel()
            if let profile {
                if let strongest = profile.strongest {
                    HStack {
                        GameIcon.trophy.art(38)
                        Text("Starkast i \(strongest)").font(.gameLabel(18))
                    }
                }
                if let weakest = profile.weakest, weakest != profile.strongest {
                    Button { game.startSet(weakest) } label: {
                        ActionLabel("Öva på \(weakest)", "arrow.right")
                    }
                }
                if profile.answered == 0 {
                    Text("Spela din första omgång så ser du vilka ämnen du är bäst på.")
                        .font(.gameBody).foregroundStyle(Color.muted)
                } else {
                    HStack(spacing: Space.row) {
                        tally("Norden", profile.scopes.local)
                        tally("Övriga världen", profile.scopes.global)
                    }
                }
                Text("Din nivå per ämne").font(.sectionHeading).accessibilityAddTraits(.isHeader)
                ForEach(profile.categories, id: \.category) { item in
                    Button { game.startSet(item.category) } label: {
                        HStack(spacing: Space.row) {
                            CategoryIcon(category: item.category)
                            VStack(alignment: .leading, spacing: Space.compact) {
                                Text(item.category).font(.heading(18))
                                Text(item.record).font(.gameText(15)).foregroundStyle(Color.muted)
                                if item.answered > 0 {
                                    Text("Nivå \(item.level) av 10 • \(seconds(item.avgMs)) i snitt")
                                        .font(.gameLabel(15)).foregroundStyle(Color.accentPlum)
                                        .accessibilityValue("Färdighet \(percent(item.skill))")
                                    if let p = item.percentile {
                                        Text("Bättre än \(Int(p.rounded())) %").font(.gameText(14))
                                    }
                                }
                            }.multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(.system(size: 15, weight: .semibold))
                        }.padding(Space.row).panel(radius: Layout.buttonRadius)
                    }
                }
            } else if failed { RetryView { await load() } }
        }.task { await load() }
    }

    private func tally(_ label: String, _ item: Profile.Tally) -> some View {
        VStack(spacing: Space.detail) {
            Text(label).font(.gameCaption).foregroundStyle(Color.muted).lineLimit(1).minimumScaleFactor(0.82)
            Text("\(item.correct)/\(item.answered)").font(.scoreNumber(23)).lineLimit(1).minimumScaleFactor(0.65)
        }.frame(maxWidth: .infinity).padding(Space.row).panel()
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
