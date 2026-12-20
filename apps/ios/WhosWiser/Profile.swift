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
                        Text(name).font(.pageHeading).lineLimit(2).minimumScaleFactor(0.75)
                        if let profile {
                            Text("\(profile.correct) rätt av \(profile.answered) svar").font(.gameBody)
                        } else {
                            Text(failed ? "Statistik saknas" : "Hämtar statistik …").font(.gameBody)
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
                        Text("Starkast i \(strongest)").font(.gameLabel(18))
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
                                Text(item.category).font(.gameLabel(17))
                                Text(item.record).font(.gameCaption).foregroundStyle(Color.muted)
                                if item.answered > 0 {
                                    ProgressView(value: item.skill)
                                    Text("Nivå \(item.level) av 10 • \(seconds(item.avgMs)) i snitt").font(.gameLabel(14))
                                    if let p = item.percentile {
                                        Text("Bättre än \(Int(p.rounded())) %").font(.gameText(14))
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
            Text("\(item.correct)/\(item.answered)").font(.scoreNumber(23)).monospacedDigit()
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
