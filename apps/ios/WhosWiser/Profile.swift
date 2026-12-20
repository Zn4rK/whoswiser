import SwiftUI

struct ProfileView: View {
    @Environment(Game.self) private var game
    @State private var profile: Profile?
    @State private var failed = false

    var body: some View {
        Page(title: "Din profil") {
            if let profile {
                HStack(spacing: Space.row) {
                    Avatar(name: profile.name, color: .sun, size: 66)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(profile.name).font(.rounded(27, .black))
                        Text("\(profile.correct) rätt av \(profile.answered) svar").font(.rounded(17, .semibold))
                    }.foregroundStyle(Color.ink)
                    Spacer()
                }.padding(Space.card).skyPanel()
                AccountPanel()
                if let strongest = profile.strongest {
                    HStack {
                        GameIcon.trophy.art(38)
                        Text("Starkast i \(strongest)").font(.rounded(19))
                    }
                }
                if let weakest = profile.weakest, weakest != profile.strongest {
                    Button { game.startSet(weakest) } label: { ActionLabel("Öva på \(weakest)", "arrow.right", .sun) }
                }
                if profile.answered == 0 {
                    Text("Spela din första omgång så ser du vilka ämnen du är bäst på.").foregroundStyle(Color.muted)
                } else {
                    HStack {
                        tally("Norden", profile.scopes.local)
                        tally("Övriga världen", profile.scopes.global)
                    }
                }
                Text("Din nivå per ämne").font(.rounded(22))
                ForEach(profile.categories, id: \.category) { item in
                    Button { game.startSet(item.category) } label: {
                        HStack(spacing: Space.item) {
                            CategoryBadge(category: item.category)
                            VStack(alignment: .leading, spacing: 6) {
                                Text(item.category).font(.rounded(17))
                                Text(item.record).font(.rounded(14, .medium))
                                if item.answered > 0 {
                                    ProgressView(value: item.skill)
                                    Text("Nivå \(item.level) av 10 • \(seconds(item.avgMs)) i snitt").font(.rounded(14, .bold))
                                    if let p = item.percentile {
                                        Text("Bättre än \(Int(p.rounded())) %").font(.rounded(14, .medium))
                                    }
                                }
                            }.multilineTextAlignment(.leading)
                            Spacer()
                            Image(systemName: "chevron.right").font(.rounded(14))
                        }.padding(Space.row).panel()
                    }
                }
            } else if failed { RetryView { await load() } }
            else { ProgressView() }
        }.task { await load() }
    }

    private func tally(_ label: String, _ item: Profile.Tally) -> some View {
        VStack(spacing: 6) {
            Text(label).font(.rounded(15))
            Text("\(item.correct)/\(item.answered)").font(.rounded(23))
        }.frame(maxWidth: .infinity).padding(12).panel()
    }

    private func load() async {
        do { profile = try await game.api.get("profile") }
        catch {
            failed = true
            if (error as? Failure)?.code == "unauthorized" { game.handle(error) }
        }
    }
}
