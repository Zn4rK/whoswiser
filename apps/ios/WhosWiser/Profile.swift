import SwiftUI

struct ProfileView: View {
    @Environment(Game.self) private var game
    @State private var profile: Profile?
    @State private var failed = false

    var body: some View {
        Page(title: "Din profil") {
            if let name = profile?.name ?? game.player?.name {
                HStack(spacing: Space.row) {
                    Avatar(name: name, color: .sun, size: 66)
                    VStack(alignment: .leading, spacing: Space.detail) {
                        Text(name).font(.rounded(27, .heavy)).lineLimit(2).minimumScaleFactor(0.75)
                        if let profile {
                            Text("\(profile.correct) rätt av \(profile.answered) svar").font(.rounded(17, .semibold))
                        } else {
                            Text(failed ? "Statistik saknas" : "Hämtar statistik …").font(.rounded(17, .semibold))
                        }
                    }.foregroundStyle(Color.ink)
                    Spacer()
                }.padding(Space.card).panel(.lavender)
            }
            AccountPanel().disabled(game.selection != nil)
            if let profile {
                if let strongest = profile.strongest {
                    HStack {
                        GameIcon.trophy.art(38)
                        Text("Starkast i \(strongest)").font(.rounded(19))
                    }
                }
                if let weakest = profile.weakest, weakest != profile.strongest {
                    Button { game.startSet(weakest) } label: {
                        ActionLabel(game.selection == .set(weakest) ? "Öppnar frågan …" : "Öva på \(weakest)", "arrow.right", .sun)
                    }.disabled(game.selection != nil)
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
                Text("Din nivå per ämne").font(.sectionHeading)
                ForEach(profile.categories, id: \.category) { item in
                    Button { game.startSet(item.category) } label: {
                        HStack(spacing: Space.row) {
                            CategoryIcon(category: item.category)
                            VStack(alignment: .leading, spacing: Space.compact) {
                                Text(item.category).font(.rounded(17))
                                Text(item.record).font(.gameCaption).foregroundStyle(Color.muted)
                                if item.answered > 0 {
                                    ProgressView(value: item.skill)
                                    Text("Nivå \(item.level) av 10 • \(seconds(item.avgMs)) i snitt").font(.rounded(14, .bold))
                                    if let p = item.percentile {
                                        Text("Bättre än \(Int(p.rounded())) %").font(.rounded(14, .medium))
                                    }
                                }
                            }.multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right").font(.system(size: 15, weight: .semibold))
                        }.padding(Space.row).panel(game.selection == .set(item.category) ? .sea : .white)
                    }.disabled(game.selection != nil)
                }
            } else if failed { RetryView { await load() } }
        }.task { await load() }
    }

    private func tally(_ label: String, _ item: Profile.Tally) -> some View {
        VStack(spacing: Space.detail) {
            Text(label).font(.gameCaption).lineLimit(1).minimumScaleFactor(0.82)
            Text("\(item.correct)/\(item.answered)").font(.rounded(23))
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
