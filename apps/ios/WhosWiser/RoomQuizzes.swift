import SwiftUI

struct QuizSymbol: View {
    let kind: String?

    var body: some View {
        Group {
            switch kind {
            case YearQuiz.id: CategoryIcon(category: "Vardag och traditioner", size: 42)
            case "custom":
                Image(systemName: "square.and.pencil").font(.system(size: 23, weight: .medium))
                    .frame(width: 44, height: 44).foregroundStyle(Color.accentPlum).background(Color.mist, in: Circle())
            default: CategoryIcon(category: "Blandat", size: 42)
            }
        }.accessibilityHidden(true)
    }
}

/// One private library, accessible from the Couch Quiz menu without opening a
/// room. A host can also choose a copy to play in the current lobby.
struct RoomQuizzes: View {
    var room: Room?
    var changed: ((Room) -> Void)?
    var signIn: (() -> Void)?
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss
    @State private var quizzes: [SofaQuiz]?
    @State private var draft: SofaQuiz?
    @State private var savedID: String?
    @State private var deleting: SofaQuiz?
    @State private var failed = false
    @State private var busy = false
    @State private var issue: String?

    var body: some View {
        Page(title: room == nil ? String(localized: "Mina quiz") : String(localized: "Välj quiz")) {
            if let room {
                Button { choose(nil) } label: {
                    quizHeader(title: String(localized: "Röstning"), subtitle: String(localized: "Alla röstar om ämnen och antal frågor."),
                               kind: nil, active: room.quiz == nil)
                        .padding(Space.row).panel(edge: room.quiz == nil ? .accentPlum : nil)
                }.accessibilityIdentifier("quiz-voting")
                VStack(spacing: Space.row) {
                    quizHeader(title: String(localized: "Året 2026"),
                               subtitle: String(localized: "Vi lottar bland 50 frågor om Sverige, musik och mer. Inga upprepningar."),
                               kind: YearQuiz.id, active: room.selectedYearCount != nil)
                    YearQuizPicker(selected: room.selectedYearCount) { choose(YearQuiz.id, count: $0) }
                        .id(room.selectedYearCount)
                }
                .padding(Space.row).panel(.butter, edge: room.selectedYearCount == nil ? nil : .accentPlum)
                Text("Mina quiz").font(.sectionHeading).accessibilityAddTraits(.isHeader)
            }
            if game.signedIn {
                library
            } else if let signIn {
                Button(action: signIn) {
                    HStack(spacing: Space.item) {
                        QuizSymbol(kind: "custom")
                        Text("Logga in och skriv egna frågor.").font(.gameLabel(17)).multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                        RowIndicator(locked: true)
                    }.padding(Space.row).panel()
                }.accessibilityIdentifier("quiz-sign-in")
            }
        }
        .task(id: game.player?.id) { await load() }
        .disabled(busy)
        .interactiveDismissDisabled(busy)
        .sheet(item: $draft, onDismiss: {
            // Saving a draft and applying it to the room are separate requests.
            // If selection fails the saved quiz stays in the library for retry.
            guard let savedID, room != nil else { return }
            self.savedID = nil
            choose(savedID, justSaved: true)
        }) { value in
            QuizEditor(original: value, inLobby: room != nil) { saved in
                quizzes?.removeAll { $0.id == saved.id }
                quizzes?.insert(saved, at: 0)
                savedID = saved.id
            }
        }
        .alert("Radera quizet?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }),
               presenting: deleting) { quiz in
            Button("Avbryt", role: .cancel) {}
            Button("Radera", role: .destructive) { delete(quiz) }
        } message: { quiz in
            Text(quiz.title)
            if let room, room.quiz?.id == quiz.id { Text("Rummet återgår till röstning.") }
        }
        .alert("Soffquiz", isPresented: Binding(get: { issue != nil }, set: { if !$0 { issue = nil } })) {
            Button("Okej") {}
        } message: { Text(issue ?? "") }
    }

    private func quizHeader(title: String, subtitle: String, kind: String?, active: Bool) -> some View {
        HStack(spacing: Space.item) {
            QuizSymbol(kind: kind)
            VStack(alignment: .leading, spacing: Space.detail) {
                Text(title).font(.heading(20))
                Text(subtitle).font(.gameCaption)
            }.multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            if active {
                Image(systemName: "checkmark.circle.fill").font(.title2).foregroundStyle(Color.accentPlum).accessibilityLabel("Valt")
            } else if kind == nil { RowIndicator() }
        }
    }

    @ViewBuilder private var library: some View {
        if let quizzes {
            if room == nil {
                FeatureHeading(title: String(localized: "Egna frågor i Soffquiz"), icon: .sofa, color: .rose,
                               detail: String(localized: "Förbered ditt quiz här. Välj det sedan i rummet när du är värd."))
            }
            if quizzes.count < SofaQuiz.maxQuizzes {
                Button { draft = SofaQuiz() } label: { ActionLabel(String(localized: "Skapa quiz"), "plus") }
                    .accessibilityIdentifier("quiz-new")
            } else {
                Text("Du har 12 sparade quiz. Radera ett för att skapa ett nytt.").font(.gameCaption).foregroundStyle(Color.muted)
            }
            ForEach(quizzes) { quiz in
                HStack(spacing: Space.compact) {
                    Button {
                        if room != nil, let id = quiz.id { choose(id) }
                        else { draft = quiz }
                    } label: {
                        HStack(spacing: Space.item) {
                            if let room, quiz.id == room.quiz?.id {
                                Image(systemName: "checkmark.circle.fill").foregroundStyle(Color.accentPlum)
                                    .accessibilityLabel("Valt")
                            }
                            VStack(alignment: .leading, spacing: Space.detail) {
                                Text(quiz.title).font(.heading(19))
                                Text(quiz.questions.count == 1 ? String(localized: "1 fråga")
                                     : String(localized: "\(quiz.questions.count) frågor"))
                                    .font(.gameCaption).foregroundStyle(Color.muted)
                            }.multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                        }.frame(minHeight: Layout.target).contentShape(Rectangle())
                    }.accessibilityIdentifier("quiz-item-\(quiz.id ?? "")")
                    Menu {
                        Button { draft = quiz } label: { Label("Redigera", systemImage: "pencil") }
                        Button(role: .destructive) { deleting = quiz } label: { Label("Radera", systemImage: "trash") }
                    } label: {
                        Image(systemName: "ellipsis").font(.system(size: 17, weight: .bold))
                            .frame(width: Layout.target, height: Layout.target).background(Color.mist, in: Circle())
                    }.accessibilityLabel(Text("Alternativ för \(quiz.title)"))
                }.padding(Space.row).panel()
            }
        } else if failed {
            Button { Task { await load() } } label: { ActionLabel(String(localized: "Hämta mina quiz igen"), "arrow.clockwise") }
        } else {
            Text("Hämtar …").font(.gameBody).foregroundStyle(Color.muted)
        }
    }

    private func load() async {
        guard game.signedIn else { return }
        let api = game.api
        failed = false
        do {
            let mine: [SofaQuiz] = try await api.get("rooms/quizzes")
            guard !Task.isCancelled, game.api.token == api.token else { return }
            quizzes = mine
        } catch { failed = !Task.isCancelled }
    }

    private func choose(_ id: String?, count: Int? = nil, justSaved: Bool = false) {
        guard let room, !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do {
                let updated = try await game.api.selectQuiz(id, in: room, count: count)
                changed?(updated)
                dismiss()
            } catch {
                issue = justSaved ? String(localized: "Quizet är sparat. Välj det igen för att använda det i rummet.")
                    : String(localized: "Kunde inte välja quiz. Försök igen.")
            }
        }
    }

    private func delete(_ quiz: SofaQuiz) {
        guard let id = quiz.id, game.signedIn, !busy else { return }
        busy = true
        let api = game.api
        Task {
            defer { busy = false }
            do {
                if let room, room.quiz?.id == id {
                    changed?(try await api.selectQuiz(nil, in: room))
                }
                struct Deleted: Decodable { let ok: Bool }
                let _: Deleted = try await api.post("rooms/quizzes/\(id)/delete")
                quizzes?.removeAll { $0.id == id }
            } catch { issue = String(localized: "Kunde inte radera quizet. Försök igen.") }
        }
    }
}

/// Live player and vote updates must not reset the host's pending selection.
/// Only the confirmation button makes a request and changes the shared lobby.
private struct YearQuizPicker: View {
    let choose: (Int) -> Void
    @State private var input: String
    @FocusState private var typing: Bool

    init(selected: Int?, choose: @escaping (Int) -> Void) {
        self.choose = choose
        _input = State(initialValue: String(selected ?? YearQuiz.standard))
    }

    private var count: Int? {
        guard let value = Int(input), YearQuiz.available.contains(value) else { return nil }
        return value
    }

    private var confirm: String {
        guard let count else { return String(localized: "Välj quiz") }
        return count == 1 ? String(localized: "Välj 1 fråga") : String(localized: "Välj \(count) frågor")
    }

    var body: some View {
        VStack(spacing: Space.item) {
            HStack(spacing: Space.compact) {
                Text("Antal frågor").font(.gameLabel(16)).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                step(-1)
                TextField("1–50", text: $input)
                    .keyboardType(.numberPad).focused($typing).multilineTextAlignment(.center)
                    .font(.scoreNumber(19)).frame(width: 60, height: Layout.target)
                    .panel(radius: Layout.fieldRadius, edge: typing ? .accentPlum : nil)
                    .accessibilityLabel("Antal frågor").accessibilityIdentifier("year-count")
                    .onChange(of: typing) {
                        // Typing replaces the preset regardless of which digit was tapped.
                        guard typing else { return }
                        UIApplication.shared.sendAction(#selector(UIResponderStandardEditActions.selectAll(_:)),
                                                        to: nil, from: nil, for: nil)
                    }
                step(1)
            }
            ViewThatFits(in: .horizontal) {
                presets(YearQuiz.presets[...])
                VStack(spacing: Space.compact) {
                    presets(YearQuiz.presets.prefix(3))
                    presets(YearQuiz.presets.suffix(3))
                }
            }
            if count == nil && !input.isEmpty {
                Text(String(localized: "Ange ett heltal mellan 1 och \(YearQuiz.available.upperBound)."))
                    .font(.gameCaption).foregroundStyle(Mark.wrong.text)
            }
            Button {
                guard let count else { return }
                typing = false
                choose(count)
            } label: { ActionLabel(confirm, "checkmark") }
                .disabled(count == nil).accessibilityLabel(confirm).accessibilityIdentifier("quiz-2026")
        }
        .sensoryFeedback(.selection, trigger: count)
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Klar") { typing = false }.font(.gameLabel(17))
            }
        }
    }

    private func step(_ delta: Int) -> some View {
        let next = (count ?? 0) + delta
        let enabled = count != nil && YearQuiz.available.contains(next)
        return Button {
            typing = false
            input = String(next)
        } label: {
            Image(systemName: delta < 0 ? "minus" : "plus")
                .font(.system(size: 17, weight: .semibold)).frame(width: Layout.target, height: Layout.target)
                .panel(radius: Layout.target / 2)
        }
        .disabled(!enabled).opacity(enabled ? 1 : 0.45)
        .accessibilityLabel(delta < 0 ? String(localized: "En fråga färre") : String(localized: "En fråga till"))
        .accessibilityIdentifier(delta < 0 ? "year-minus" : "year-plus")
    }

    private func presets(_ values: ArraySlice<Int>) -> some View {
        HStack(spacing: 6) {
            ForEach(values, id: \.self) { value in
                let active = value == count
                Button {
                    typing = false
                    input = String(value)
                } label: {
                    Text(value == YearQuiz.available.upperBound ? String(localized: "Alla") : String(value))
                        .font(.gameLabel(17)).foregroundStyle(active ? Color.white : .ink)
                        .frame(minWidth: Layout.target, maxWidth: .infinity, minHeight: Layout.target)
                        .panel(active ? .ink : .white, radius: Layout.fieldRadius)
                }
                .accessibilityLabel(String(localized: "\(value) frågor"))
                .accessibilityAddTraits(active ? .isSelected : [])
                .accessibilityIdentifier("year-count-\(value)")
            }
        }
    }
}

private struct QuizEditor: View {
    private struct Selected: Identifiable {
        let id: Int
        let question: SofaQuiz.Item
    }
    let original: SofaQuiz
    let inLobby: Bool
    let saved: (SofaQuiz) -> Void
    @Environment(Game.self) private var game
    @State private var draft: SofaQuiz
    @State private var selection: Selected?
    @State private var saving = false
    @State private var issue: String?
    @FocusState private var typing: Bool
    @Environment(\.dismiss) private var dismiss

    init(original: SofaQuiz, inLobby: Bool, saved: @escaping (SofaQuiz) -> Void) {
        self.original = original
        self.inLobby = inLobby
        self.saved = saved
        _draft = State(initialValue: original)
    }

    var body: some View {
        QuizSheet(title: original.id == nil ? String(localized: "Nytt quiz") : String(localized: "Redigera quiz"),
                  dirty: draft != original, busy: saving, ready: draft.isValid,
                  action: inLobby ? String(localized: "Spara och välj") : String(localized: "Spara quiz"),
                  issue: issue, submit: save) {
            VStack(alignment: .leading, spacing: Space.compact) {
                Text("Quizets namn").font(.gameLabel(17))
                TextField("Till exempel Familjekampen", text: $draft.title)
                    .focused($typing).submitLabel(.done).font(.gameBody)
                    .padding(Space.row).panel(radius: Layout.fieldRadius, edge: typing ? .accentPlum : nil)
                    .accessibilityIdentifier("quiz-title")
                if !draft.title.isEmpty && !draft.validTitle {
                    Text("Ange ett namn med 1–48 tecken.").font(.gameCaption).foregroundStyle(Mark.wrong.text)
                }
                Text("Alla med rumskoden kan se frågorna under spelet. De visas på det språk du skriver.")
                    .font(.gameCaption).foregroundStyle(Color.muted).fixedSize(horizontal: false, vertical: true)
            }
            HStack {
                Text("Frågor").font(.sectionHeading)
                Spacer()
                Text("\(draft.questions.count) / \(SofaQuiz.maxItems)").font(.gameLabel(16)).foregroundStyle(Color.accentPlum)
            }
            ForEach(draft.questions.indices, id: \.self) { i in
                let question = draft.questions[i]
                Button {
                    typing = false
                    selection = Selected(id: i, question: question)
                } label: {
                    HStack(spacing: Space.item) {
                        Text("\(i + 1)").font(.scoreNumber(17)).frame(width: 34, height: 34).background(Color.mist, in: Circle())
                        Text(question.text).font(.gameLabel(17)).multilineTextAlignment(.leading).lineLimit(3)
                        Spacer()
                        Image(systemName: "pencil").foregroundStyle(Color.accentPlum)
                    }.padding(Space.row).panel()
                }.accessibilityIdentifier("quiz-question-\(i)")
            }
            if draft.questions.count < SofaQuiz.maxItems {
                Button {
                    typing = false
                    selection = Selected(id: draft.questions.count, question: .init())
                } label: {
                    ActionLabel(String(localized: "Lägg till fråga"), "plus", .lavender)
                }.accessibilityIdentifier("quiz-add")
            }
        }
        .sheet(item: $selection) { selected in
            QuestionEditor(number: selected.id + 1, original: selected.question,
                           existing: selected.id < draft.questions.count) { change in
                let index = selected.id
                if let change {
                    if index < draft.questions.count { draft.questions[index] = change }
                    else { draft.questions.append(change) }
                } else { draft.questions.remove(at: index) }
                issue = nil
            }
        }
    }

    private func save() {
        guard game.signedIn, draft.isValid, !saving else { return }
        typing = false
        saving = true
        issue = nil
        let api = game.api
        Task {
            defer { saving = false }
            do {
                let value = try await api.saveQuiz(draft)
                guard game.api.token == api.token else { return }
                saved(value)
                dismiss()
            } catch {
                switch (error as? Failure)?.code {
                case "social_content": issue = String(localized: "Ändra texten. Undvik länkar, kontaktuppgifter och olämpligt innehåll.")
                case "bad_request": issue = String(localized: "Kontrollera frågorna. Du kan spara upp till 12 quiz.")
                default: issue = String(localized: "Kunde inte spara quizet. Försök igen.")
                }
            }
        }
    }
}

private struct QuestionEditor: View {
    let number: Int
    let original: SofaQuiz.Item
    let existing: Bool
    let update: (SofaQuiz.Item?) -> Void
    @State private var item: SofaQuiz.Item
    @State private var deleting = false
    @Environment(\.dismiss) private var dismiss
    @FocusState private var field: Int?

    init(number: Int, original: SofaQuiz.Item, existing: Bool, update: @escaping (SofaQuiz.Item?) -> Void) {
        self.number = number
        self.original = original
        self.existing = existing
        self.update = update
        _item = State(initialValue: original)
    }

    var body: some View {
        QuizSheet(title: String(localized: "Fråga \(number)"), dirty: original != item,
                  ready: item.issue == nil, action: String(localized: "Klar"), submitID: "question-submit",
                  issue: item.issue, submit: { update(item.trimmed); dismiss() }) {
            TextField("Skriv din fråga", text: $item.text, axis: .vertical)
                .lineLimit(2...5).font(.questionText(21)).focused($field, equals: 0)
                .padding(Space.row).panel(edge: field == 0 ? .accentPlum : nil)
                .accessibilityIdentifier("quiz-text")
            VStack(alignment: .leading, spacing: Space.compact) {
                Text("Svarsalternativ").font(.sectionHeading)
                Text("Tryck på bokstaven för rätt svar.").font(.gameCaption).foregroundStyle(Color.muted)
                ForEach(0..<4, id: \.self) { i in
                    answer(i)
                }
            }
            TextField("Förklaring efter svaret (valfritt)", text: Binding(
                get: { item.explanation ?? "" }, set: { item.explanation = $0.isEmpty ? nil : $0 }
            ), axis: .vertical)
                .lineLimit(2...5).font(.gameBody).focused($field, equals: 5)
                .padding(Space.row).panel(radius: Layout.fieldRadius, edge: field == 5 ? .accentPlum : nil)
                .accessibilityIdentifier("quiz-explanation")
            if existing {
                Button(role: .destructive) { deleting = true } label: {
                    Label("Ta bort fråga", systemImage: "trash").font(.gameLabel(17)).foregroundStyle(Mark.wrong.text)
                        .frame(maxWidth: .infinity, minHeight: Layout.target)
                }
                .alert("Ta bort frågan?", isPresented: $deleting) {
                    Button("Avbryt", role: .cancel) {}
                    Button("Ta bort", role: .destructive) { update(nil); dismiss() }
                }
            }
        }
        .sensoryFeedback(.selection, trigger: item.correct)
    }

    private func answer(_ i: Int) -> some View {
        let selected = item.correct == i
        let letter = ["A", "B", "C", "D"][i]
        return HStack(spacing: Space.compact) {
            Button { item.correct = i; field = nil } label: {
                AnswerKey(index: i, mark: selected ? .right : nil)
                    .frame(width: Layout.target, height: Layout.target).contentShape(Rectangle())
            }
            .accessibilityLabel(Text("Rätt svar, \(letter)")).accessibilityIdentifier("quiz-correct-\(i)")
            .accessibilityAddTraits(selected ? .isSelected : [])
            TextField("Svar \(letter)", text: $item.choices[i])
                .font(.gameBody).focused($field, equals: i + 1).submitLabel(.next)
                .onSubmit { field = i + 2 }
                .accessibilityIdentifier("quiz-choice-\(i)")
        }
        .padding(.leading, Space.compact).padding(.trailing, Space.row).padding(.vertical, Space.detail)
        .panel(selected ? Mark.right.badge : .white, radius: Layout.fieldRadius, edge: field == i + 1 ? .accentPlum : nil)
    }
}

/// Both levels require an explicit discard for edits, even when swiping down.
private struct QuizSheet<Content: View>: View {
    let title: String
    let dirty: Bool
    var busy = false
    let ready: Bool
    let action: String
    var submitID = "quiz-submit"
    let issue: String?
    let submit: () -> Void
    @ViewBuilder let content: () -> Content
    @Environment(\.dismiss) private var dismiss
    @State private var discarding = false

    var body: some View {
        NavigationStack {
            // Reserve real space for the action above the keyboard so VoiceOver
            // and automatic scrolling can focus all four answers unobstructed.
            VStack(spacing: 0) {
                ScrollView {
                    VStack(alignment: .leading, spacing: Space.row, content: content)
                        .padding(Space.page).frame(maxWidth: Layout.pageLimit)
                }
                .scrollDismissesKeyboard(.interactively)
                .background(LinearGradient.gameBackground.ignoresSafeArea())
                VStack(spacing: Space.compact) {
                    if let issue {
                        Text(issue).font(.gameCaption).foregroundStyle(ready ? Mark.wrong.text : Color.muted)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    Button(action: submit) {
                        ActionLabel(busy ? String(localized: "Sparar …") : action, "checkmark")
                    }.disabled(!ready).accessibilityIdentifier(submitID)
                }.padding(.horizontal, Space.page).padding(.vertical, Space.item).background(Color.paper)
            }
            .foregroundStyle(Color.ink).buttonStyle(Press())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) { Text(title).font(.topBarTitle).accessibilityAddTraits(.isHeader) }
                ToolbarItem(placement: .cancellationAction) {
                    Button("Avbryt") { if dirty { discarding = true } else { dismiss() } }.font(.gameLabel(17))
                }
            }
        }.disabled(busy).interactiveDismissDisabled(busy || dirty)
        .alert("Släng ändringarna?", isPresented: $discarding) {
            Button("Avbryt", role: .cancel) {}
            Button("Släng", role: .destructive) { dismiss() }
        }
    }
}
