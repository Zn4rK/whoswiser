import SwiftUI

struct FriendsEntry: View {
    @Environment(Game.self) private var game

    var body: some View {
        let count = game.social?.snapshot?.badge ?? 0
        Button { game.openFeature(.friends) } label: {
            HStack(spacing: Space.item) {
                Image(systemName: "person.2.fill").font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(Color.violet).frame(width: 40, height: 40)
                    .background(Color.mist, in: Circle()).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 1) {
                    Text("Vänner").font(.rounded(19, .heavy))
                    Text(game.signedIn ? "Chatt och utmaningar" : "Kräver konto")
                        .font(.rounded(14, .semibold)).foregroundStyle(Color.muted)
                }
                Spacer(minLength: 0)
                UnreadBadge(count: count)
                Image(systemName: game.signedIn ? "arrow.right" : "lock")
                    .font(.system(size: 17, weight: .semibold)).foregroundStyle(Color.violet)
            }.padding(.horizontal, Space.card).padding(.vertical, Space.item).panel(.white, radius: Layout.buttonRadius)
        }.accessibilityIdentifier("friends")
            .accessibilityValue(count == 0 ? "" : "\(count) nya")
    }
}

private struct UnreadBadge: View {
    let count: Int

    var body: some View {
        if count > 0 {
            Text(count > 99 ? "99+" : String(count)).font(.rounded(14, .heavy)).foregroundStyle(.white)
                .padding(.horizontal, 7).frame(minWidth: 26, minHeight: 26)
                .background(Color.violet, in: Capsule())
                .accessibilityLabel("\(count) nya").pop(on: count)
        }
    }
}

struct CommunityRules: View {
    let social: Social
    let needsConsent: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Space.item) {
            if needsConsent {
                Image(systemName: "bubble.left.and.bubble.right.fill").font(.system(size: 29, weight: .semibold))
                    .foregroundStyle(Color.violet).frame(width: 64, height: 64)
                    .background(Color.mist, in: Circle()).accessibilityHidden(true)
                Text("Hitta dina vänner").font(.pageHeading)
                Text("Godkänn reglerna för att få din vänkod. Då kan du och dina vänner hitta varandra, chatta och spela dueller.")
                    .font(.gameBody)
            }
            Label("Spela schysst", systemImage: "checkmark.shield.fill")
                .font(.rounded(19, .heavy)).foregroundStyle(Color.violet)
            Text("Trakasserier, hot, sexuellt innehåll och spam är förbjudna. Dela inga privata uppgifter.")
                .font(.rounded(16, .semibold))
            Text("De senaste 200 meddelandena sparas i högst 90 dagar. Om någon tar bort vänskapen eller blockerar den andra raderas chatten. Anmält innehåll kan sparas för granskning.")
                .font(.gameCaption).foregroundStyle(Color.muted)
            Link(destination: URL(string: "https://whoswiser.com/regler")!) {
                Label("Läs alla regler", systemImage: "arrow.up.right.square")
                    .font(.rounded(16)).foregroundStyle(Color.violet).frame(minHeight: Layout.target)
            }.accessibilityIdentifier("friends-rules")
            if needsConsent {
                Button { social.submit(.agree) } label: {
                    ActionLabel(social.pending == .agree ? "Sparar …" : "Jag godkänner reglerna", "checkmark", .sun)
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
        Page(title: "Vänner") {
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
                                .font(.rounded(17)).frame(minHeight: Layout.target)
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
        return VStack(alignment: .leading, spacing: Space.item) {
            HStack(spacing: Space.compact) {
                VStack(alignment: .leading, spacing: Space.detail) {
                    Text("Din vänkod").font(.gameCaption).foregroundStyle(Color.muted)
                    Text(display).font(.rounded(27, .heavy)).tracking(1).lineLimit(1).minimumScaleFactor(0.7)
                        .accessibilityLabel(state.code).accessibilityIdentifier("friend-code")
                }
                Spacer(minLength: 0)
                Button {
                    UIPasteboard.general.setItems([["public.utf8-plain-text": state.code]],
                                                  options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(300)])
                    copied = true
                } label: {
                    Image(systemName: copied ? "checkmark" : "doc.on.doc")
                        .font(.system(size: 19, weight: .semibold)).frame(width: Layout.target, height: Layout.target)
                        .panel(copied ? .sea : .white, radius: 16)
                }.accessibilityLabel(copied ? "Kopierad" : "Kopiera vänkod")
                    .task(id: copied) {
                        guard copied else { return }
                        try? await Task.sleep(for: .seconds(2))
                        if !Task.isCancelled { copied = false }
                    }
                ShareLink(item: "Lägg till mig i Who’s Wiser! Min vänkod är \(state.code).") {
                    Image(systemName: "square.and.arrow.up").font(.system(size: 19, weight: .semibold))
                        .frame(width: Layout.target, height: Layout.target).panel(.white, radius: 16)
                }.accessibilityLabel("Dela vänkod")
            }
            if adding {
                HStack {
                    TextField("Vännens kod", text: $entered)
                        .textInputAutocapitalization(.characters).autocorrectionDisabled().focused($focused)
                        .submitLabel(.send).onSubmit(request)
                        .field().accessibilityIdentifier("friend-code-field")
                    Button { adding = false; focused = false } label: {
                        Image(systemName: "xmark").font(.rounded(17))
                            .frame(width: Layout.target, height: Layout.target)
                    }.accessibilityLabel("Stäng")
                }
                Text("Koden har åtta bokstäver eller siffror. Din vän behöver också godkänna reglerna.")
                    .font(.gameCaption).foregroundStyle(Color.muted)
                Button(action: request) {
                    ActionLabel(social.pending != nil ? "Skickar …" : "Skicka förfrågan", "paperplane.fill", .sun)
                }.disabled(FriendsSnapshot.normalize(entered) == nil || social.pending != nil)
                    .accessibilityIdentifier("friend-request")
            } else {
                Button { adding = true; focused = true } label: {
                    ActionLabel("Lägg till vän", "person.badge.plus", .sun)
                }.accessibilityIdentifier("add-friend")
            }
        }.padding(Space.card).panel(.lavender)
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

        if !incoming.isEmpty { section("Vänförfrågningar", people: incoming, agreed: state.agreed) }
        if !friends.isEmpty { section("Mina vänner", people: friends, agreed: state.agreed) }
        if !outgoing.isEmpty { section("Skickade förfrågningar", people: outgoing, agreed: state.agreed) }
        if state.agreed && friends.isEmpty && incoming.isEmpty && outgoing.isEmpty {
            VStack(spacing: Space.item) {
                Owl().frame(width: 108, height: 108)
                Text("Vem vill du utmana?").font(.sectionHeading)
                Text("Dela din kod med en vän eller lägg till någon med deras kod.")
                    .font(.gameBody).foregroundStyle(Color.muted)
            }.multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(Space.card)
        }
        if !blocked.isEmpty {
            DisclosureGroup(isExpanded: $showBlocked) {
                ForEach(blocked) { person in
                    HStack {
                        Text(verbatim: person.name).font(.rounded(17))
                        Spacer()
                        Button { social.submit(.action(person.id, .unblock)) } label: {
                            Text("Avblockera").font(.rounded(16)).frame(minHeight: Layout.target)
                        }.accessibilityIdentifier("friend-unblock").disabled(social.pending != nil)
                        SafetyMenu(person: person, prompt: $safety)
                    }
                }
            } label: {
                Label("Blockerade (\(blocked.count))", systemImage: "hand.raised")
                    .font(.rounded(17)).frame(minHeight: Layout.target)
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
                    actions(person, agreed: agreed)
                }.padding(Space.row).panel()
            }
        }
    }

    private func identity(_ person: Friend, showMessage: Bool) -> some View {
        HStack(spacing: Space.item) {
            Avatar(name: person.name, color: showMessage ? .sea : .sun)
            VStack(alignment: .leading, spacing: Space.detail) {
                HStack {
                    Text(verbatim: person.name).font(.rounded(18, .heavy)).lineLimit(1).minimumScaleFactor(0.75)
                    Spacer(minLength: 0)
                    if showMessage, person.latest != nil {
                        Text(socialTime(person.at)).font(.rounded(13, .semibold)).foregroundStyle(Color.muted)
                    }
                }
                if showMessage {
                    HStack {
                        Text(verbatim: person.latest ?? "Skriv ett meddelande")
                            .font(.rounded(15, person.unread > 0 ? .bold : .medium))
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
                action("Avböj", .decline, person)
                if agreed { action("Acceptera", .accept, person) }
            case .outgoing:
                action("Dra tillbaka", .cancel, person)
            case .friend where agreed:
                Button { game.path.append(.chat(person.id, challenge: false)) } label: {
                    Label("Chatta", systemImage: "bubble.left")
                        .frame(maxWidth: .infinity, minHeight: Layout.target).panel(.mist, radius: 15)
                }.accessibilityIdentifier("friend-chat-button")
                Button { game.path.append(.chat(person.id, challenge: true)) } label: {
                    Label("Utmana", systemImage: "bolt.fill")
                        .frame(maxWidth: .infinity, minHeight: Layout.target).panel(.sun, radius: 15)
                }.accessibilityIdentifier("friend-challenge")
            default: EmptyView()
            }
        }.font(.rounded(16)).lineLimit(1).minimumScaleFactor(0.8).disabled(social.pending != nil)
    }

    private func action(_ title: String, _ action: FriendAction, _ person: Friend) -> some View {
        let command = FriendCommand.action(person.id, action)
        return Button { social.submit(command) } label: {
            Text(social.pending == command ? "Sparar …" : title)
                .frame(maxWidth: .infinity, minHeight: Layout.target)
                .panel(action == .accept ? .sea : .mist, radius: 15)
        }.accessibilityIdentifier("friend-\(action.rawValue)")
    }
}

enum SafetyPrompt {
    case block(Friend), remove(Friend), report(Friend, Int64?)

    var title: String {
        switch self {
        case .block(let person): "Blockera \(person.name)?"
        case .remove(let person): "Ta bort \(person.name) som vän?"
        case .report(_, let id): id == nil ? "Anmäl spelare" : "Anmäl meddelande"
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
            Image(systemName: "ellipsis").font(.system(size: 19, weight: .bold))
                .foregroundStyle(Color.violet).frame(width: Layout.target, height: Layout.target)
                .contentShape(Rectangle())
        }
        .accessibilityLabel(messageID == nil ? "Alternativ för \(person.name)" : "Anmäl eller blockera")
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
