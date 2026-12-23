import SwiftUI

struct ChatView: View {
    let social: Social
    let id: String
    let challenge: Bool
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Group {
            if let person = social.friend(id) {
                Conversation(social: social, person: person, challenge: challenge)
            } else {
                Page(title: String(localized: "Chatt")) {
                    Text("Den här chatten är inte längre tillgänglig.").font(.gameBody)
                    Button { dismiss() } label: { ActionLabel(String(localized: "Till vänner"), "arrow.left") }
                }
            }
        }
        .onChange(of: social.friend(id) == nil) { _, unavailable in
            if unavailable { dismiss() }
        }
    }
}

private struct Conversation: View {
    let social: Social
    let person: Friend
    @State private var challenge: Bool
    @State private var safety: SafetyPrompt?
    @State private var history = ChatHistory()
    @State private var before: Int64?
    @State private var loadError: String?
    @State private var earlierError = false
    @State private var loadedRevision: Int?
    @State private var readFailed = false
    @State private var draft = ""
    @State private var bottomVisible = false
    @State private var scrollToLatest = false
    @FocusState private var typing: Bool
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduced

    init(social: Social, person: Friend, challenge: Bool) {
        self.social = social
        self.person = person
        _challenge = State(initialValue: challenge)
    }

    private var outbox: ChatAttempt? { social.outbox[person.id] }
    private var text: String { draft.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var validation: String? { ChatMessage.validation(draft) }
    private var canSend: Bool { !text.isEmpty && validation == nil && outbox == nil && social.pending == nil }
    private var readThrough: Int64? {
        guard bottomVisible, phase == .active, person.unread > 0, loadedRevision == social.revision,
              !challenge, safety == nil, game.path.last.map({ screen in
                  if case .chat(let id, _) = screen { return id == person.id }
                  return false
              }) == true else { return nil }
        return history.messages.last?.id
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            Text("Bara ni två · Chatten sparas i högst 90 dagar")
                .font(.gameText(13)).foregroundStyle(Color.muted).multilineTextAlignment(.center)
                .padding(.horizontal, Space.page)
            thread
            if readFailed {
                Button("Kunde inte markera som läst. Försök igen") {
                    Task { await markRead() }
                }.font(.gameCaption).frame(minHeight: Layout.target)
            }
            if let outbox { pending(outbox) }
            composer
        }
        .frame(maxWidth: Layout.pageLimit).frame(maxWidth: .infinity)
        .foregroundStyle(Color.ink).buttonStyle(Press())
        .background(LinearGradient.gameBackground.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .safetyPrompts(social: social, prompt: $safety)
        .alert(String(localized: "Utmana \(person.name)?"), isPresented: $challenge) {
            Button("Avbryt", role: .cancel) {}
            Button("Skicka utmaning") {
                guard outbox == nil else { return }
                social.send(.challenge, to: person.id)
            }
        } message: {
            Text("Skapa en duell och skicka en inbjudan i chatten. Du hittar duellen under Dina dueller.")
        }
        .task(id: social.revision) { await reload() }
        .task(id: before) { if let before { await older(before) } }
        .task(id: readThrough) { await markRead() }
        .onChange(of: social.sent[person.id]) { _, sent in
            guard let sent else { return }
            scrollToLatest = true
            history.include(sent)
        }
    }

    private var header: some View {
        HStack(spacing: Space.compact) {
            Button { dismiss() } label: {
                Image(systemName: "chevron.left").font(.system(size: 18, weight: .medium))
                    .frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22)
            }.accessibilityLabel("Tillbaka")
            Avatar(name: person.name, color: .lavender, size: 38)
            VStack(alignment: .leading, spacing: 1) {
                Text(verbatim: person.name).font(.topBarTitle)
                    .lineLimit(1).minimumScaleFactor(0.74).accessibilityAddTraits(.isHeader)
                if social.offline {
                    Text("Återansluter …").font(.gameText(13)).foregroundStyle(Color.muted)
                }
            }.layoutPriority(1)
            Spacer(minLength: 0)
            Button { challenge = true } label: {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 6) {
                        GameIcon.duel.art(26)
                        Text("Utmana").font(.gameLabel(15))
                    }
                    .fixedSize().padding(.horizontal, Space.item)
                    GameIcon.duel.art(28)
                }
                .frame(minWidth: Layout.target, minHeight: Layout.target).panel(.sea, radius: 22)
            }.accessibilityLabel("Utmana").accessibilityIdentifier("chat-challenge")
                .disabled(outbox != nil || social.pending != nil)
            SafetyMenu(person: person, prompt: $safety)
        }.padding(.horizontal, Space.page).padding(.vertical, Space.compact)
    }

    private var thread: some View {
        GeometryReader { geo in
            ScrollViewReader { reader in
                ScrollView {
                    LazyVStack(spacing: Space.item) {
                        if history.more, let first = history.messages.first {
                            Button { before = first.id } label: {
                                Text(before != nil ? String(localized: "Hämtar …") : earlierError ? String(localized: "Försök igen") : String(localized: "Visa äldre meddelanden"))
                                    .font(.gameCaption).foregroundStyle(Color.accentPlum)
                                    .padding(.horizontal, Space.row).frame(minHeight: Layout.target).panel()
                            }.disabled(before != nil).accessibilityIdentifier("chat-older")
                        }
                        if let loadError {
                            VStack(spacing: Space.compact) {
                                Text(loadError).font(.gameCaption)
                                Button("Försök igen") { Task { await reload() } }
                                    .font(.gameLabel(16)).foregroundStyle(Color.accentPlum).frame(minHeight: Layout.target)
                            }.padding(Space.item).panel()
                        } else if history.messages.isEmpty {
                            if loadedRevision == nil {
                                Text("Öppnar chatten …").font(.gameBody).foregroundStyle(Color.muted)
                            } else {
                                FeatureHeading(title: String(localized: "Säg hej till \(person.name)!"), icon: .friends, color: .lavender,
                                               detail: String(localized: "Skriv ett meddelande eller utmana din vän på en duell."))
                            }
                        }
                        ForEach(history.messages) { message in
                            bubble(message).id(message.id)
                        }
                        Color.clear.frame(height: 2).id("tail").background {
                            GeometryReader { end in
                                let y = end.frame(in: .named("chat")).midY
                                Color.clear.preference(key: TailVisibility.self, value: y >= 0 && y <= geo.size.height)
                            }
                        }
                    }.padding(.horizontal, Space.page).padding(.top, Space.item)
                }
                .coordinateSpace(name: "chat")
                .scrollDismissesKeyboard(.interactively)
                .onPreferenceChange(TailVisibility.self) { bottomVisible = $0 }
                .onChange(of: history.messages.last?.id) { previous, _ in
                    if previous == nil || scrollToLatest || bottomVisible {
                        withAnimation(reduced || previous == nil ? nil : .easeOut(duration: 0.17)) {
                            reader.scrollTo("tail", anchor: .bottom)
                        }
                    }
                    scrollToLatest = false
                }
                .onChange(of: geo.size.height) {
                    if typing && bottomVisible { reader.scrollTo("tail", anchor: .bottom) }
                }
                .overlay(alignment: .bottom) {
                    if !bottomVisible && !history.messages.isEmpty {
                        Button {
                            withAnimation(reduced ? nil : .easeOut(duration: 0.18)) {
                                reader.scrollTo("tail", anchor: .bottom)
                            }
                        } label: {
                            Label(person.unread > 0 ? String(localized: "\(person.unread) nya") : String(localized: "Senaste"), systemImage: "arrow.down")
                                .font(.gameCaption).padding(.horizontal, Space.row)
                                .frame(minHeight: Layout.target).foregroundStyle(Color.white).panel(.ink)
                        }.padding(.bottom, Space.compact)
                    }
                }
            }
        }
    }

    private func bubble(_ message: ChatMessage) -> some View {
        let mine = message.sender == social.userID
        return HStack(alignment: .bottom, spacing: Space.compact) {
            if mine { Spacer(minLength: Layout.target) }
            VStack(alignment: mine ? .trailing : .leading, spacing: Space.detail) {
                if let code = message.duelCode, Invite.parse(code, origin: game.api.origin) == code {
                    invitation(code: code, mine: mine)
                } else {
                    Text(verbatim: message.text).font(.gameBody)
                        .fixedSize(horizontal: false, vertical: true)
                        .foregroundStyle(mine ? Color.white : .ink)
                        .padding(.horizontal, Space.row).padding(.vertical, Space.item)
                        .panel(mine ? .accentPlum : .white, radius: 20)
                }
                Text(socialTime(message.at, includeTime: true))
                    .font(.gameText(13)).foregroundStyle(Color.muted)
                    .padding(.horizontal, Space.compact)
            }
            if !mine {
                SafetyMenu(person: person, messageID: message.id, prompt: $safety)
                Spacer(minLength: 0)
            }
        }
    }

    private func invitation(code: String, mine: Bool) -> some View {
        VStack(alignment: .leading, spacing: Space.compact) {
            HStack(spacing: Space.item) {
                Text("Duellinbjudan").font(.heading(18)).fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                GameIcon.duel.art(44)
            }
            if mine {
                HStack(spacing: Space.compact) {
                    Text(String(localized: "Duellkod \(code)")).font(.gameLabel(16)).monospacedDigit()
                    Button { game.path.append(.join(code)) } label: {
                        RowIndicator().frame(width: Layout.target, height: Layout.target)
                    }
                    .accessibilityLabel("Öppna din duell")
                }
            } else {
                Button { game.path.append(.join(code)) } label: {
                    Label("Öppna duell", systemImage: "arrow.up.right").font(.gameLabel(16))
                        .padding(.horizontal, Space.row).frame(minHeight: Layout.target)
                        .foregroundStyle(Color.white).panel(.ink, radius: 22)
                }.accessibilityIdentifier("chat-join")
            }
        }
        .padding(Space.row)
        .feature(.sea, source: UnitPoint(x: 0.85, y: 0.30), radius: 20)
    }

    private var composer: some View {
        VStack(alignment: .leading, spacing: Space.compact) {
            if let validation {
                Text(validation).font(.gameCaption).foregroundStyle(Color(rgb: 0xA12243))
            } else if draft.utf16.count > 400 {
                Text(String(localized: "\(draft.utf16.count) av 500 tecken")).font(.gameCaption).foregroundStyle(Color.muted)
            }
            HStack(alignment: .bottom, spacing: Space.compact) {
                TextField("Meddelande", text: $draft, axis: .vertical)
                    .font(.gameBody).lineLimit(1...5).textInputAutocapitalization(.sentences).focused($typing)
                    .padding(.horizontal, Space.row).padding(.vertical, Space.item)
                    .frame(minHeight: 48).panel(.white, radius: 22)
                    .accessibilityIdentifier("chat-draft")
                Button {
                    guard canSend else { return }
                    social.send(.text(text), to: person.id)
                    draft = ""
                } label: {
                    Image(systemName: "paperplane.fill").font(.system(size: 19, weight: .semibold))
                        .foregroundStyle(canSend ? .white : Color.muted)
                        .frame(width: 48, height: 48).panel(canSend ? .ink : .mist)
                        .animation(reduced ? nil : .easeOut(duration: 0.12), value: canSend)
                }.accessibilityLabel("Skicka").accessibilityIdentifier("chat-send").disabled(!canSend)
            }
        }.padding(.horizontal, Space.page).padding(.vertical, Space.item).background(Color.paper)
    }

    @ViewBuilder private func pending(_ attempt: ChatAttempt) -> some View {
        VStack(alignment: .leading, spacing: Space.detail) {
            switch attempt.content {
            case .text(let value): Text(verbatim: value).lineLimit(2)
            case .challenge: Label("Duellinbjudan", systemImage: "bolt.fill")
            }
            if let error = attempt.error {
                Text(error).font(.gameCaption).foregroundStyle(Color.muted)
                HStack(spacing: Space.row) {
                    Button("Försök igen") { social.retry(person.id) }
                    if case .text(let original) = attempt.content, draft.isEmpty {
                        Button("Ändra") { draft = original; social.discard(person.id); typing = true }
                    }
                    Button("Ta bort") { social.discard(person.id) }
                }.frame(minHeight: Layout.target).foregroundStyle(Color.accentPlum)
            } else { Text("Skickar …").foregroundStyle(Color.muted) }
        }.font(.gameLabel(15)).frame(maxWidth: .infinity, alignment: .leading)
            .padding(Space.item).panel(.mist, radius: 18).padding(.horizontal, Space.row)
    }

    private func reload() async {
        let version = social.revision
        do {
            let page = try await social.history(person.id)
            guard !Task.isCancelled, social.revision == version else { return }
            scrollToLatest = bottomVisible
            history.update(page)
            loadedRevision = version
            loadError = nil
        } catch {
            guard !Task.isCancelled, !(error is CancellationError) else { return }
            loadError = social.explain(error)
        }
    }

    private func older(_ first: Int64) async {
        defer { before = nil }
        do {
            let page = try await social.history(person.id, before: first)
            guard history.messages.first?.id == first else { return }
            history.update(page, older: true)
            earlierError = false
        } catch {
            guard !Task.isCancelled else { return }
            earlierError = true
            _ = social.explain(error)
        }
    }

    private func markRead() async {
        guard let id = readThrough else { return }
        do {
            try await social.read(person.id, through: id)
            if !Task.isCancelled { readFailed = false }
        } catch {
            guard !Task.isCancelled else { return }
            readFailed = true
            _ = social.explain(error)
        }
    }
}

private struct TailVisibility: PreferenceKey {
    static var defaultValue: Bool { false }
    static func reduce(value: inout Bool, nextValue: () -> Bool) { value = value || nextValue() }
}
