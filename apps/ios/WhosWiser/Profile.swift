import SwiftUI

struct ProfileView: View {
    @Environment(Game.self) private var game
    @State private var profile: Profile?
    @State private var failed = false
    @State private var customizing = false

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
            if let record = game.progress?.best {
                HStack(spacing: Space.item) {
                    GameIcon.trophy.art(36)
                    VStack(alignment: .leading, spacing: Space.detail) {
                        Text("Personbästa").font(.heading(18))
                        Text("\(record.score) av \(record.questionCount) rätt · \(seconds(record.timeMs))")
                            .font(.gameCaption).foregroundStyle(Color.muted)
                    }
                }
            }
            if let profile {
                Button { customizing = true } label: {
                    HStack(spacing: Space.item) {
                        ProfileAvatar(category: game.avatar, size: 48)
                        VStack(alignment: .leading, spacing: Space.detail) {
                            Text("Min samling").font(.heading(18))
                            Text("\(10 - profile.correct % 10) rätt till nivå \(Collectibles.level(profile.correct) + 1)")
                                .font(.gameText(14)).foregroundStyle(Color.muted)
                        }
                        Spacer(minLength: 0)
                        RowIndicator()
                    }
                    .multilineTextAlignment(.leading)
                    .padding(.horizontal, Space.row).padding(.vertical, Space.item)
                    .panel(radius: Layout.buttonRadius)
                }
                .accessibilityIdentifier("collection")
                .sheet(isPresented: $customizing) { CollectionView(correct: profile.correct) }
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
        .task { await game.refreshProgress() }
    }

    private func ticket(_ name: String) -> some View {
        let member = game.signedIn ? "Spelare" : "Gäst"
        let label = profile.map { "\(member) · Nivå \(Collectibles.level($0.correct))" } ?? member
        return PlayerTicket(label: label, art: .trophy) {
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

private struct CollectionView: View {
    let correct: Int
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: Space.item) {
            HStack {
                Text("Min samling").font(.pageHeading)
                Spacer()
                Button("Klar") { dismiss() }
                    .font(.heading(17)).foregroundStyle(Color.accentPlum).frame(minHeight: Layout.target)
                    .accessibilityIdentifier("collection-close")
            }
            ScrollView {
                VStack(alignment: .leading, spacing: Space.row) {
                    Text("Du har \(correct) rätt i Mot alla och dueller. Spela vidare för att låsa upp fler val.")
                        .font(.gameBody).foregroundStyle(Color.muted)
                    Text("Min avatar").font(.sectionHeading)
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 3), spacing: Space.item) {
                        ForEach(Collectibles.avatars.indices, id: \.self) { i in
                            let item = Collectibles.avatars[i]
                            collectible(item, label: item.0, hat: false) {
                                if game.avatar == item.0 {
                                    LiveCategoryIcon(category: item.0, size: 44)
                                } else {
                                    CategoryIcon(category: item.0, size: 44)
                                }
                            }
                        }
                    }
                    HStack {
                        Text("Min uggla").font(.sectionHeading)
                        Spacer()
                        Owl(accessory: game.accessory).frame(width: 96, height: 96)
                            .id(game.accessory)
                    }
                    HStack(spacing: Space.compact) {
                        ForEach(Collectibles.accessories.indices, id: \.self) { i in
                            let item = Collectibles.accessories[i]
                            let label = item.0 == "bloom" ? "Blomma" : item.0 == "crown" ? "Krona" : "Ingen"
                            collectible(item, label: label, hat: true) {
                                Text(label).font(.gameLabel(16)).lineLimit(1).minimumScaleFactor(0.8)
                            }
                        }
                    }
                    Text("Dina val syns på den här enheten.").font(.gameCaption).foregroundStyle(Color.muted)
                }
                .padding(.vertical, Space.compact)
            }
        }
        .padding(.horizontal, Space.page).padding(.top, Space.page)
        .background(LinearGradient.gameBackground.ignoresSafeArea())
        .foregroundStyle(Color.ink).buttonStyle(Press())
    }

    private func collectible<Artwork: View>(_ item: (String, Int), label: String, hat: Bool,
                                            @ViewBuilder artwork: () -> Artwork) -> some View {
        let unlocked = correct >= item.1
        let current = hat ? game.accessory ?? "none" : game.avatar
        let chosen = current == item.0
        let face = RoundedRectangle(cornerRadius: Layout.fieldRadius, style: .continuous)
        let icon = artwork()
        return Button { game.customize(item.0, hat: hat, correct: correct) } label: {
            VStack(spacing: Space.compact) {
                icon
                Group {
                    if !unlocked {
                        Label("\(item.1) rätt", systemImage: "lock.fill")
                            .lineLimit(1).minimumScaleFactor(0.75)
                    } else if chosen {
                        Image(systemName: "checkmark")
                    } else {
                        Color.clear
                    }
                }
                .font(.gameLabel(14)).frame(height: 17).foregroundStyle(Color.accentPlum)
            }
            .padding(.vertical, Space.item).frame(maxWidth: .infinity)
            .background(chosen ? Color.selectedTab : .white, in: face)
            .overlay(face.strokeBorder(chosen ? Color.accentPlum : .outline, lineWidth: chosen ? 2 : 1))
        }
        .disabled(!unlocked)
        .accessibilityLabel(label)
        .accessibilityValue(!unlocked ? "Låses upp vid \(item.1) rätt" : chosen ? "Vald" : "")
        .accessibilityIdentifier("collectible-" + item.0)
    }
}
