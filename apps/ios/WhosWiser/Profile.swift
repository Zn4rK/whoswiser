import SwiftUI

struct ProfileView: View {
    @Environment(Game.self) private var game
    @State private var profile: Profile?
    @State private var failed = false
    @State private var customizing = false
    @State private var editingName = false

    var body: some View {
        Page(title: String(localized: "Din profil"), root: true) {
            if let player = game.player {
                ticket(player)
                    .sheet(isPresented: $editingName) {
                        PlayerNameForm(name: player.name, scope: .profile)
                    }
            }
            if let strongest = profile?.strongest {
                HStack(spacing: Space.item) {
                    CategoryIcon(category: strongest, size: 32)
                    Text(String(localized: "Starkast i \(CategoryArtwork.label(for: strongest))")).font(.gameLabel(18))
                }
            }
            if let record = game.progress?.best {
                HStack(spacing: Space.item) {
                    GameIcon.trophy.art(36)
                    VStack(alignment: .leading, spacing: Space.detail) {
                        Text("Personbästa").font(.heading(18))
                        Text(String(localized: "\(record.score) av \(record.questionCount) rätt · \(seconds(record.timeMs))"))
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
                            Text(String(localized: "\(10 - profile.correct % 10) rätt till nivå \(Collectibles.level(profile.correct) + 1)"))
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
            QuestionLanguagePicker()
            AccountPanel()
            HelpLinks()
            if let profile {
                Text("Din nivå per ämne").font(.sectionHeading).accessibilityAddTraits(.isHeader)
                if let weakest = profile.weakest, weakest != profile.strongest {
                    Button { game.startSet(weakest) } label: {
                        ActionLabel(String(localized: "Öva på \(CategoryArtwork.label(for: weakest))"), "arrow.right")
                    }
                }
                CategorySection(items: profile.categories, category: \.category) { item, side in
                    Button { game.startSet(item.category) } label: {
                        CategoryRow(category: item.category, side: side) {
                            VStack(alignment: .leading, spacing: Space.detail) {
                                Text(CategoryArtwork.label(for: item.category)).font(.gameLabel(18))
                                if item.answered > 0 {
                                    Text(String(localized: "\(item.correct) av \(item.answered) rätt · \(seconds(item.avgMs)) i snitt"))
                                        .font(.gameCaption).foregroundStyle(Color.muted)
                                    Text(String(localized: "Nivå \(item.level) av 10"))
                                        .font(.gameLabel(15)).foregroundStyle(Color.accentPlum)
                                        .accessibilityValue(String(localized: "Färdighet \(percent(item.skill))"))
                                    GeometryReader { geo in
                                        Capsule().fill(Color.mist)
                                        Capsule().fill(Color.accentPlum)
                                            .frame(width: geo.size.width * CGFloat(min(1, max(0, item.skill))))
                                    }.frame(height: 8)
                                    if let p = item.percentile {
                                        Text(String(localized: "Bättre än \(Int(p.rounded())) % av spelarna"))
                                            .font(.gameText(14)).foregroundStyle(Color.muted)
                                    }
                                } else {
                                    Text(item.record).font(.gameCaption).foregroundStyle(Color.muted)
                                }
                            }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                            RowIndicator()
                        }
                    }.accessibilityHint(String(localized: "Spela en omgång i \(CategoryArtwork.label(for: item.category))"))
                }
            } else if failed { RetryView { await load() } }
        }.task { await load() }
        .task { await game.refreshProgress() }
    }

    private func ticket(_ player: Player) -> some View {
        let member = game.signedIn ? String(localized: "Spelare") : String(localized: "Gäst")
        let label = profile.map { String(localized: "\(member) · Nivå \(Collectibles.level($0.correct))") } ?? member
        return PlayerTicket(label: label, art: .trophy) {
            Text(player.name).font(.heading(28)).tracking(-0.5).lineLimit(2).minimumScaleFactor(0.75)
                .accessibilityAddTraits(.isHeader)
            if let profile, profile.answered > 0 {
                Text(String(localized: "\(profile.correct) av \(profile.answered) rätt")).font(.gameLabel(16))
            }
            if player.provider != .review {
                Button { editingName = true } label: {
                    Label("Byt namn", systemImage: "pencil").font(.gameLabel(15))
                        .foregroundStyle(Color.accentPlum)
                        .padding(.horizontal, Space.item).frame(minHeight: Layout.target)
                        .panel(.white, radius: Layout.target / 2)
                }
                .padding(.top, Space.detail)
                .accessibilityIdentifier("profile-edit-name")
            }
        } stub: {
            if let profile, profile.answered > 0 {
                HStack(spacing: Space.item) {
                    tally(String(localized: "Norden"), profile.scopes.local)
                    Rectangle().fill(Color.ink.opacity(0.16)).frame(width: 1, height: 36)
                    tally(String(localized: "Övriga världen"), profile.scopes.global)
                }
            } else {
                Text(profile == nil
                     ? (failed ? String(localized: "Statistik saknas") : String(localized: "Hämtar statistik …"))
                     : String(localized: "Spela din första omgång så ser du vilka ämnen du är bäst på."))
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
        .accessibilityLabel(item.answered == 0 ? String(localized: "\(label), inga svar än") : String(localized: "\(label), \(item.correct) av \(item.answered) rätt"))
    }

    private func load() async {
        guard let player = game.player else { return }
        let client = game.api
        failed = false
        do {
            let latest: Profile = try await client.get("profile")
            guard !Task.isCancelled, game.api.token == client.token, game.player?.id == player.id else { return }
            profile = latest
            // Pick up changes from another device, unless we just saved a newer name.
            if game.player?.name == player.name, latest.name != player.name {
                game.player = Player(id: player.id, name: latest.name, provider: player.provider)
            }
        } catch {
            guard !Task.isCancelled, game.api.token == client.token, game.player?.id == player.id else { return }
            failed = true
            if (error as? Failure)?.code == "unauthorized" { game.handle(error) }
        }
    }
}

/// A room nickname is local to that room. Only the profile action changes the player.
struct PlayerNameForm: View {
    enum Scope {
        case profile
        case room(Room, (Room) -> Void)
    }

    let scope: Scope
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss
    @State private var name: String
    @FocusState private var typing: Bool
    @State private var saving = false
    @State private var issue: String?

    init(name: String, scope: Scope) {
        self.scope = scope
        _name = State(initialValue: name)
    }

    private var isProfile: Bool {
        if case .profile = scope { return true }
        return false
    }
    private var prefix: String { isProfile ? "profile-name-" : "room-name-" }
    private var trimmed: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var validation: String? {
        guard (1...16).contains(trimmed.utf16.count) else { return String(localized: "Skriv ett namn med 1–16 tecken.") }
        switch scope {
        case .profile:
            if trimmed.range(of: #"[\p{Cc}\u2028-\u202E\u2066-\u2069]"#, options: .regularExpression) != nil {
                return String(localized: "Ta bort radbrytningar och kontrolltecken.")
            }
        case .room(let room, _):
            if room.players.contains(where: { $0.name != room.you && $0.name.lowercased() == trimmed.lowercased() }) {
                return String(localized: "Namnet är upptaget. Välj ett annat.")
            }
        }
        return nil
    }
    private var ready: Bool {
        !saving && validation == nil && (!isProfile || (game.player?.name != trimmed && !game.api.isReview))
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.row) {
                HStack {
                    Text(isProfile ? String(localized: "Byt namn") : String(localized: "Ditt namn i rummet"))
                        .font(.sectionHeading).accessibilityAddTraits(.isHeader)
                    Spacer()
                    Button { dismiss() } label: { Text("Avbryt").frame(minHeight: Layout.target) }
                        .font(.gameLabel(16)).foregroundStyle(Color.accentPlum)
                        .accessibilityIdentifier(prefix + "cancel")
                }
                VStack(spacing: Space.compact) {
                    HStack(spacing: Space.detail) {
                        TextField("Ditt namn", text: $name)
                            .textContentType(.nickname).autocorrectionDisabled().focused($typing)
                            .submitLabel(.done).onSubmit(save).accessibilityIdentifier(prefix + "field")
                        if !name.isEmpty {
                            Button { name = ""; typing = true } label: {
                                Image(systemName: "xmark.circle.fill").foregroundStyle(Color.muted)
                                    .frame(width: Layout.target, height: Layout.target).contentShape(Rectangle())
                            }.accessibilityLabel("Rensa namn").accessibilityIdentifier(prefix + "clear")
                        }
                    }
                    .font(.gameText(18)).padding(.leading, Space.row).padding(.trailing, Space.compact)
                    .frame(minHeight: 56).panel(.white, radius: Layout.fieldRadius, edge: typing ? .accentPlum : .outline)
                    HStack(alignment: .top) {
                        Text(validation ?? issue ?? (isProfile ? String(localized: "Det är namnet som visas för andra spelare.")
                                                              : String(localized: "Ditt profilnamn ändras inte.")))
                            .font(.gameCaption).foregroundStyle(validation == nil && issue == nil ? Color.muted : Color(rgb: 0xA12243))
                            .fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: Space.compact)
                        Text("\(trimmed.utf16.count)/16").font(.gameLabel(14)).fixedSize()
                            .foregroundStyle(trimmed.utf16.count > 16 ? Color(rgb: 0xA12243) : Color.muted)
                    }
                }
                Button(action: save) {
                    ActionLabel(saving ? String(localized: "Sparar …") : String(localized: "Spara namn"), "checkmark")
                }.disabled(!ready).accessibilityIdentifier(prefix + "save")
            }
            .padding(Space.page).foregroundStyle(Color.ink).buttonStyle(Press())
        }
        .scrollDismissesKeyboard(.interactively)
        .presentationBackground(Color.paper).presentationDetents([.height(310), .large])
        .presentationDragIndicator(.visible)
        .disabled(saving).interactiveDismissDisabled(saving)
        .onChange(of: name) { issue = nil }
        .onAppear { typing = true }
    }

    private func save() {
        guard ready, let player = game.player else { return }
        let client = game.api
        let submitted = trimmed
        saving = true
        issue = nil
        Task {
            defer { saving = false }
            do {
                switch scope {
                case .profile:
                    let updated: Player = try await client.post("profile", ["name": submitted])
                    guard game.api.token == client.token, game.player?.id == player.id else { return }
                    guard updated.id == player.id, updated.provider == player.provider else { throw Failure("network") }
                    game.player = updated
                case .room(let room, let didSave):
                    let update: Room = try await client.post("rooms/\(room.code)/participation",
                                                             ["game": room.gameNumber, "play": true, "name": submitted])
                    guard game.api.token == client.token, game.player?.id == player.id else { return }
                    didSave(update)
                }
                dismiss()
            } catch {
                guard game.api.token == client.token, game.player?.id == player.id else { return }
                switch (error as? Failure)?.code {
                case "unauthorized":
                    dismiss()
                    game.handle(error)
                case "bad_request":
                    issue = isProfile ? String(localized: "Skriv ett namn med 1–16 tecken.")
                                      : String(localized: "Namnet är upptaget. Välj ett annat.")
                case "social_content":
                    issue = String(localized: "Välj ett annat namn. Undvik länkar, kontaktuppgifter och olämpligt innehåll.")
                case "social_limit":
                    issue = String(localized: "Du har nått gränsen just nu. Försök igen senare.")
                default:
                    issue = String(localized: "Namnet kunde inte sparas. Försök igen.")
                }
            }
        }
    }
}

private struct CollectionView: View {
    let correct: Int
    @State private var press: TopicPress?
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
                    Text(String(localized: "Du har \(correct) rätt i Mot alla och dueller. Spela vidare för att låsa upp fler val."))
                        .font(.gameBody).foregroundStyle(Color.muted)
                    Text("Min avatar").font(.sectionHeading)
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 3), spacing: Space.item) {
                        ForEach(Collectibles.avatars.indices, id: \.self) { i in
                            let item = Collectibles.avatars[i]
                            collectible(item, label: CategoryArtwork.label(for: item.0), hat: false) {
                                CategoryIcon(category: item.0, size: 44, press: press)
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
                            let label = item.0 == "bloom" ? String(localized: "Blomma") : item.0 == "crown" ? String(localized: "Krona") : String(localized: "Ingen")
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
        return Button {
            press = hat ? nil : TopicPress(item.0)
            game.customize(item.0, hat: hat, correct: correct)
        } label: {
            VStack(spacing: Space.compact) {
                icon
                Group {
                    if !unlocked {
                        Label(String(localized: "\(item.1) rätt"), systemImage: "lock.fill")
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
        .accessibilityValue(!unlocked ? String(localized: "Låses upp vid \(item.1) rätt") : chosen ? String(localized: "Vald") : "")
        .accessibilityIdentifier("collectible-" + item.0)
    }
}
