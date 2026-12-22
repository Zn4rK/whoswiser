import SwiftUI

struct UnreadBadge: View {
    let count: Int

    var body: some View {
        if count > 0 {
            Text(count > 99 ? "99+" : String(count)).font(.gameLabel(14)).foregroundStyle(.white)
                .padding(.horizontal, 7).frame(minWidth: 26, minHeight: 26)
                .background(Color.accentPlum, in: Capsule())
                .accessibilityLabel(String(localized: "\(count) nya")).pop(on: count)
        }
    }
}

struct CommunityRules: View {
    let social: Social
    let needsConsent: Bool

    var body: some View {
        if needsConsent {
            FeatureHeading(title: String(localized: "Hitta dina vänner"), icon: .friends, color: .lavender,
                           detail: String(localized: "Godkänn reglerna för att få din vänkod."))
        }
        VStack(alignment: .leading, spacing: Space.item) {
            Label("Spela schysst", systemImage: "checkmark.shield.fill")
                .font(.heading(18)).foregroundStyle(Color.accentPlum)
            Text("Trakasserier, hot, sexuellt innehåll och spam är förbjudna. Dela inga privata uppgifter.")
                .font(.gameText(16))
            Text("De senaste 200 meddelandena sparas i högst 90 dagar. Om någon tar bort vänskapen eller blockerar den andra raderas chatten. Anmält innehåll kan sparas för granskning.")
                .font(.gameCaption).lineSpacing(2).foregroundStyle(Color.muted)
            Link(destination: AppLanguage.webPage("regler")) {
                Label("Läs alla regler", systemImage: "arrow.up.right.square")
                    .font(.gameLabel(16)).foregroundStyle(Color.accentPlum).frame(minHeight: Layout.target)
            }.accessibilityIdentifier("friends-rules")
            if needsConsent {
                Button { social.submit(.agree) } label: {
                    ActionLabel(social.pending == .agree ? String(localized: "Sparar …") : String(localized: "Jag godkänner reglerna"), "checkmark")
                }.disabled(social.pending != nil).accessibilityIdentifier("friends-agree")
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .padding(Space.card).panel()
    }
}

struct FriendsView: View {
    let social: Social
    @Environment(Game.self) private var game
    @State private var entered = ""
    @State private var copied = false
    @State private var adding = false
    @State private var showBlocked = false
    @State private var showRules = false
    @State private var safety: SafetyPrompt?
    @FocusState private var focused: Bool

    var body: some View {
        Page(title: String(localized: "Vänner"), root: true) {
            if let state = social.snapshot {
                if state.suspended {
                    Label("Ditt konto har inte tillgång till Vänner och chatt.", systemImage: "lock")
                        .font(.gameBody).padding(Space.card).panel()
                    CommunityRules(social: social, needsConsent: false)
                } else {
                    if !state.agreed { CommunityRules(social: social, needsConsent: true) }
                    if state.agreed { codeCard(state) }
                    people(state)
                    if state.agreed {
                        DisclosureGroup(isExpanded: $showRules) {
                            CommunityRules(social: social, needsConsent: false)
                        } label: {
                            Label("Regler och sparande", systemImage: "checkmark.shield")
                                .font(.gameLabel(17)).frame(minHeight: Layout.target)
                        }.accessibilityIdentifier("friends-rules-section")
                    }
                }
            } else if social.loadError == nil {
                Label("Hämtar dina vänner …", systemImage: "person.2").font(.gameBody)
            }
            if social.loadError != nil {
                RetryView { await social.refresh() }
            } else if social.offline {
                Label("Återansluter …", systemImage: "wifi.exclamationmark").font(.gameCaption)
            }
        }
        .task { await game.refreshProgress() }
        .safetyPrompts(social: social, prompt: $safety)
        .onChange(of: social.pending) { previous, current in
            if case .request = previous, current == nil, social.notice == nil {
                entered = ""
                adding = false
            }
        }
    }

    private func codeCard(_ state: FriendsSnapshot) -> some View {
        let display = String(state.code.prefix(4)) + " " + String(state.code.suffix(4))
        return VStack(alignment: .leading, spacing: Space.row) {
            if adding {
                Text("Lägg till vän").font(.sectionHeading).accessibilityAddTraits(.isHeader)
                HStack {
                    TextField("En väns kod", text: $entered)
                        .textInputAutocapitalization(.characters).autocorrectionDisabled().focused($focused)
                        .submitLabel(.send).onSubmit(request)
                        .field().accessibilityIdentifier("friend-code-field")
                    Button { adding = false; focused = false } label: {
                        Image(systemName: "xmark").font(.system(size: 17, weight: .medium))
                            .frame(width: Layout.target, height: Layout.target)
                    }.accessibilityLabel("Stäng")
                }
                Text("Koden har åtta bokstäver eller siffror. Din vän behöver också godkänna reglerna.")
                    .font(.gameCaption).foregroundStyle(Color.ink)
                Button(action: request) {
                    ActionLabel(social.pending != nil ? String(localized: "Skickar …") : String(localized: "Skicka förfrågan"), "paperplane.fill")
                }.disabled(FriendsSnapshot.normalize(entered) == nil || social.pending != nil)
                    .accessibilityIdentifier("friend-request")
            } else {
                PlayerTicket(label: String(localized: "Din vänkod"), art: .friends) {
                    Text(display).font(.heading(30)).tracking(1).monospacedDigit()
                        .lineLimit(1).minimumScaleFactor(0.55)
                        .accessibilityLabel(state.code).accessibilityIdentifier("friend-code")
                } stub: {
                    sharing(state.code)
                }
                Button { adding = true; focused = true } label: {
                    ActionLabel(String(localized: "Lägg till vän"), "person.badge.plus")
                }.accessibilityIdentifier("add-friend")
            }
        }
    }

    private func sharing(_ code: String) -> some View {
        HStack(spacing: Space.item) {
            Button {
                UIPasteboard.general.setItems([["public.utf8-plain-text": code]],
                                              options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(300)])
                copied = true
            } label: {
                Label(copied ? String(localized: "Kopierad") : String(localized: "Kopiera"), systemImage: copied ? "checkmark" : "doc.on.doc")
                    .frame(maxWidth: .infinity, minHeight: Layout.target)
                    .background(copied ? Color.sea : .white, in: Capsule())
                    .pop(on: copied)
            }
            .accessibilityLabel(copied ? String(localized: "Kopierad") : String(localized: "Kopiera vänkod"))
            .sensoryFeedback(.success, trigger: copied) { _, isCopied in isCopied }
            .task(id: copied) {
                guard copied else { return }
                try? await Task.sleep(for: .seconds(2))
                if !Task.isCancelled { copied = false }
            }
            ShareLink(item: String(localized: "Lägg till mig i Who’s Wiser! Min vänkod är \(code)")) {
                Label("Dela", systemImage: "square.and.arrow.up")
                    .frame(maxWidth: .infinity, minHeight: Layout.target)
                    .background(Color.white, in: Capsule())
            }.accessibilityLabel("Dela vänkod")
        }
        .font(.gameLabel(16)).lineLimit(1).minimumScaleFactor(0.78)
    }

    private func request() {
        guard let code = FriendsSnapshot.normalize(entered), social.pending == nil else { return }
        focused = false
        social.submit(.request(code))
    }

    @ViewBuilder private func people(_ state: FriendsSnapshot) -> some View {
        let incoming = state.people.filter { $0.relation == .incoming }
        let friends = state.people.filter { $0.relation == .friend }
        let outgoing = state.people.filter { $0.relation == .outgoing }
        let blocked = state.people.filter { $0.relation == .blocked }

        if !incoming.isEmpty { section(String(localized: "Vänförfrågningar"), people: incoming, agreed: state.agreed) }
        if !friends.isEmpty { section(String(localized: "Mina vänner"), people: friends, agreed: state.agreed) }
        if !outgoing.isEmpty { section(String(localized: "Skickade förfrågningar"), people: outgoing, agreed: state.agreed) }
        if !adding && state.agreed && friends.isEmpty && incoming.isEmpty && outgoing.isEmpty {
            VStack(spacing: Space.item) {
                Owl(accessory: game.accessory).frame(width: 108, height: 108)
                Text("Vem vill du utmana?").font(.sectionHeading)
                Text("Dela din kod med en vän eller lägg till någon med deras kod.")
                    .font(.gameBody).foregroundStyle(Color.muted)
            }.multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(Space.card)
        }
        if !blocked.isEmpty {
            DisclosureGroup(isExpanded: $showBlocked) {
                ForEach(blocked) { person in
                    HStack {
                        Text(verbatim: person.name).font(.gameLabel(17))
                        Spacer()
                        Button { social.submit(.action(person.id, .unblock)) } label: {
                            Text("Avblockera").font(.gameLabel(16)).frame(minHeight: Layout.target)
                        }.accessibilityIdentifier("friend-unblock").disabled(social.pending != nil)
                        SafetyMenu(person: person, prompt: $safety)
                    }
                }
            } label: {
                Label(String(localized: "Blockerade (\(blocked.count))"), systemImage: "hand.raised")
                    .font(.gameLabel(17)).frame(minHeight: Layout.target)
            }.accessibilityIdentifier("blocked-list")
        }
    }

    private func section(_ title: String, people: [Friend], agreed: Bool) -> some View {
        VStack(alignment: .leading, spacing: Space.item) {
            Text(title).font(.sectionHeading)
            ForEach(people) { person in
                VStack(spacing: Space.compact) {
                    HStack(spacing: Space.compact) {
                        if person.relation == .friend && agreed {
                            Button { game.path.append(.chat(person.id, challenge: false)) } label: {
                                identity(person, showMessage: true)
                            }.accessibilityIdentifier("friend-chat")
                        } else { identity(person, showMessage: false) }
                        SafetyMenu(person: person, prompt: $safety)
                    }
                    if person.relation == .friend, agreed, let rival = game.progress?.rivals.first(where: { $0.id == person.id }) {
                        Text(rival.detail).font(.gameText(14)).foregroundStyle(Color.muted)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    actions(person, agreed: agreed)
                }.padding(Space.row).panel()
            }
        }
    }

    private func identity(_ person: Friend, showMessage: Bool) -> some View {
        HStack(spacing: Space.item) {
            Avatar(name: person.name, color: showMessage ? .lavender : .mist)
            VStack(alignment: .leading, spacing: Space.detail) {
                let name = Text(verbatim: person.name).font(.heading(19))
                if showMessage, person.preview != nil {
                    let time = Text(socialTime(person.at)).font(.gameText(13)).foregroundStyle(Color.muted)
                    ViewThatFits(in: .horizontal) {
                        HStack {
                            name.fixedSize()
                            Spacer(minLength: 0)
                            time.fixedSize()
                        }
                        VStack(alignment: .leading, spacing: Space.detail) {
                            name.lineLimit(2).minimumScaleFactor(0.8)
                            time
                        }
                    }
                } else {
                    name.lineLimit(2).minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                if showMessage {
                    HStack {
                        Text(verbatim: person.preview ?? String(localized: "Skriv ett meddelande"))
                            .font(person.unread > 0 ? .gameLabel(15) : .gameCaption)
                            .lineLimit(1).foregroundStyle(person.unread > 0 ? Color.ink : Color.muted)
                        Spacer(minLength: 0)
                        UnreadBadge(count: person.unread)
                    }
                }
            }
        }.frame(minHeight: Layout.target).contentShape(Rectangle())
    }

    @ViewBuilder private func actions(_ person: Friend, agreed: Bool) -> some View {
        HStack(spacing: Space.compact) {
            switch person.relation {
            case .incoming:
                action(String(localized: "Avböj"), .decline, person)
                if agreed { action(String(localized: "Acceptera"), .accept, person) }
            case .outgoing:
                action(String(localized: "Återkalla"), .cancel, person)
            case .friend where agreed:
                Button { game.path.append(.chat(person.id, challenge: false)) } label: {
                    Label("Chatta", systemImage: "bubble.left")
                        .frame(maxWidth: .infinity, minHeight: Layout.target).panel(.mist, radius: 22)
                }.accessibilityIdentifier("friend-chat-button")
                Button { game.path.append(.chat(person.id, challenge: true)) } label: {
                    HStack(spacing: Space.compact) {
                        GameIcon.duel.art(28)
                        Text("Utmana")
                    }
                    .frame(maxWidth: .infinity, minHeight: Layout.target).panel(.sea, radius: 22)
                }.accessibilityIdentifier("friend-challenge")
            default: EmptyView()
            }
        }.font(.gameLabel(16)).lineLimit(1).minimumScaleFactor(0.8).disabled(social.pending != nil)
    }

    private func action(_ title: String, _ action: FriendAction, _ person: Friend) -> some View {
        let command = FriendCommand.action(person.id, action)
        return Button { social.submit(command) } label: {
            Text(social.pending == command ? String(localized: "Sparar …") : title)
                .frame(maxWidth: .infinity, minHeight: Layout.target)
                .foregroundStyle(action == .accept ? Color.white : .ink)
                .panel(action == .accept ? .ink : .mist, radius: 22)
        }.accessibilityIdentifier("friend-\(action.rawValue)")
    }
}

enum SafetyPrompt {
    case block(Friend), remove(Friend), report(Friend, Int64?)

    var title: String {
        switch self {
        case .block(let person): String(localized: "Blockera \(person.name)?")
        case .remove(let person): String(localized: "Ta bort \(person.name) som vän?")
        case .report(_, let id): id == nil ? String(localized: "Anmäl spelare") : String(localized: "Anmäl meddelande")
        }
    }
}

struct SafetyMenu: View {
    let person: Friend
    var messageID: Int64? = nil
    @Binding var prompt: SafetyPrompt?

    var body: some View {
        Menu {
            Button { prompt = .report(person, messageID) } label: { Label("Anmäl", systemImage: "flag") }
            if person.relation != .blocked {
                Button(role: .destructive) { prompt = .block(person) } label: {
                    Label("Blockera", systemImage: "hand.raised")
                }
            }
            if messageID == nil && person.relation == .friend {
                Button(role: .destructive) { prompt = .remove(person) } label: {
                    Label("Ta bort vän", systemImage: "person.badge.minus")
                }
            }
        } label: {
            Image(systemName: "ellipsis").font(.system(size: 19, weight: .semibold))
                .foregroundStyle(Color.accentPlum).frame(width: Layout.target, height: Layout.target)
                .contentShape(Rectangle())
        }
        .accessibilityLabel(messageID == nil ? String(localized: "Alternativ för \(person.name)") : String(localized: "Anmäl eller blockera"))
        .accessibilityIdentifier(messageID == nil ? "friend-options" : "message-options")
    }
}

extension View {
    func safetyPrompts(social: Social, prompt: Binding<SafetyPrompt?>) -> some View {
        confirmationDialog(prompt.wrappedValue?.title ?? "", isPresented: Binding(
            get: { prompt.wrappedValue != nil }, set: { if !$0 { prompt.wrappedValue = nil } }
        ), titleVisibility: .visible, presenting: prompt.wrappedValue) { action in
            switch action {
            case .block(let person):
                Button("Blockera", role: .destructive) { social.submit(.action(person.id, .block)) }
            case .remove(let person):
                Button("Ta bort vän", role: .destructive) { social.submit(.action(person.id, .remove)) }
            case .report(let person, let messageID):
                ForEach(ReportReason.allCases, id: \.self) { reason in
                    Button(reason.title) { social.submit(.report(person.id, messageID, reason)) }
                }
            }
            Button("Avbryt", role: .cancel) {}
        } message: { action in
            switch action {
            case .report: Text("Välj en anledning för att skicka anmälan.")
            case .block: Text("Ni kan inte längre kontakta varandra. Vänskapen och chatten raderas för er båda.")
            case .remove: Text("Chatten raderas för er båda. Ni kan lägga till varandra igen med en vänkod.")
            }
        }
        .alert(item: Binding(get: { social.notice }, set: { social.notice = $0 })) { notice in
            if let retry = notice.retry {
                Alert(title: Text(notice.title), message: Text(notice.message),
                      primaryButton: .default(Text("Försök igen")) { social.submit(retry) },
                      secondaryButton: .cancel(Text("Stäng")))
            } else {
                Alert(title: Text(notice.title), message: Text(notice.message), dismissButton: .default(Text("Okej")))
            }
        }
    }
}
