import SwiftUI

/// A local draft survives live lobby snapshots. Only Save writes to the Worker.
struct RoomBallot: View {
    let code: String
    let gameNumber: Int
    let voting: Room.Voting
    let guest: RoomGuest?
    let onDeparture: (Error) -> Bool
    let didSave: (Room) -> Void
    @Environment(Game.self) private var game
    @Environment(\.dismiss) private var dismiss
    @State private var selected: [String]
    @State private var press: TopicPress?
    @State private var countText: String
    @State private var custom: Bool
    @State private var saving = false
    @State private var error: String?
    @FocusState private var typing: Bool
    private let mixed = "Blandat"

    init(code: String, gameNumber: Int, voting: Room.Voting, guest: RoomGuest?,
         onDeparture: @escaping (Error) -> Bool, didSave: @escaping (Room) -> Void) {
        self.code = code
        self.gameNumber = gameNumber
        self.voting = voting
        self.guest = guest
        self.onDeparture = onDeparture
        self.didSave = didSave
        _selected = State(initialValue: voting.mine?.categories ?? [])
        let saved = voting.mine?.count
        _countText = State(initialValue: saved.map(String.init) ?? "")
        _custom = State(initialValue: saved.map { !voting.counts.contains($0) } ?? false)
    }

    private var count: Int? { Int(countText) }
    private var orderedTopics: [String] {
        return voting.categories.sorted { lhs, rhs in
            if lhs == mixed || rhs == mixed { return lhs == mixed && rhs != mixed }
            return CategoryArtwork.precedes(lhs, rhs)
        }
    }

    private var valid: Bool {
        guard let count else { return countText.isEmpty && !custom }
        return count >= 1 && count <= voting.maxCount
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Space.row) {
                    FeatureHeading(title: String(localized: "Flest röster vinner"), icon: .sofa, color: .rose,
                                   detail: String(localized: "Välj antal frågor, ämnen eller båda."))
                    Text("Antal frågor").font(.sectionHeading).accessibilityAddTraits(.isHeader)
                    amountChoices
                    VStack(alignment: .leading, spacing: Space.detail) {
                        HStack(alignment: .firstTextBaseline) {
                            Text("Ämnen").font(.sectionHeading).accessibilityAddTraits(.isHeader)
                            Spacer()
                            Text(selected.contains(mixed) ? CategoryArtwork.label(for: mixed) : String(localized: "\(selected.count) av 3 valda")).font(.gameLabel(15))
                                .foregroundStyle(Color.accentPlum).pop(on: selected)
                        }
                        Text("Blandat ger frågor från alla ämnen.")
                            .font(.gameCaption).foregroundStyle(Color.muted)
                    }
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 132), spacing: Space.item)], spacing: Space.item) {
                        ForEach(orderedTopics, id: \.self) { category in
                            topic(category)
                        }
                    }
                }.padding(Space.page)
            }
            .scrollDismissesKeyboard(.immediately)
            .background(LinearGradient.gameBackground.ignoresSafeArea())
            .safeAreaInset(edge: .bottom) {
                VStack(spacing: Space.compact) {
                    if let error { Text(error).font(.gameText(13)).foregroundStyle(.red) }
                    Button {
                        guard valid, !saving else { return }
                        typing = false
                        saving = true
                        Task { await save() }
                    } label: {
                        ActionLabel(voting.mine != nil && count == nil && selected.isEmpty ? String(localized: "Ta bort min röst") : String(localized: "Spara min röst"), "checkmark")
                    }
                    .disabled(!valid || saving || (count == nil && selected.isEmpty && voting.mine == nil))
                    .accessibilityIdentifier("vote-save")
                }.padding(.horizontal, Space.page).padding(.vertical, Space.item).background(Color.paper)
                    .overlay(alignment: .top) { Divider() }
            }
            .foregroundStyle(Color.ink)
            .buttonStyle(Press())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) { Text("Din röst").font(.topBarTitle).accessibilityAddTraits(.isHeader) }
                ToolbarItem(placement: .cancellationAction) { Button("Avbryt") { dismiss() }.font(.gameLabel(17)) }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Rensa") {
                        selected = []
                        press = nil
                        countText = ""
                        custom = false
                        typing = false
                    }.font(.gameLabel(17)).accessibilityIdentifier("vote-clear")
                }
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Klar") { typing = false }.font(.gameLabel(17))
                }
            }
            .disabled(saving)
        }
        .interactiveDismissDisabled(saving)
        .sensoryFeedback(.selection, trigger: selected)
        .sensoryFeedback(.selection, trigger: custom ? nil : count)
        .presentationDragIndicator(.visible)
    }

    private var amountChoices: some View {
        VStack(spacing: Space.compact) {
            HStack(spacing: Space.compact) {
                ForEach(voting.counts, id: \.self) { value in
                    let active = !custom && value == count
                    Button {
                        typing = false
                        custom = false
                        countText = active ? "" : String(value)
                    } label: {
                        Text("\(value)").font(.heading(18)).pop(on: active)
                            .frame(maxWidth: .infinity, minHeight: Layout.target)
                            .panel(active ? .rose : .white, radius: 22, edge: active ? .ink : nil)
                    }
                    .accessibilityValue(active ? String(localized: "Valt") : "")
                    .accessibilityIdentifier("vote-count-\(value)")
                }
            }
            customAmount
        }
    }

    private var customAmount: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Button {
                    countText = ""
                    custom.toggle()
                    typing = custom
                } label: {
                    Label("Eget antal", systemImage: custom ? "checkmark.circle.fill" : "plus.circle")
                        .foregroundStyle(Color.accentPlum).font(.gameLabel(16)).frame(minHeight: Layout.target)
                }.accessibilityIdentifier("vote-custom")
                Spacer()
                if custom {
                    TextField("1–\(voting.maxCount)", text: $countText)
                        .keyboardType(.numberPad).focused($typing).multilineTextAlignment(.center)
                        .font(.gameLabel(18)).frame(width: 92, height: 44).panel(.white, radius: Layout.fieldRadius)
                        .accessibilityIdentifier("vote-number")
                } else {
                    Text("1–\(voting.maxCount)").font(.gameText(14)).foregroundStyle(Color.muted)
                }
            }.frame(minHeight: Layout.target)
            if !valid && !countText.isEmpty {
                Text(String(localized: "Ange ett heltal mellan 1 och \(voting.maxCount)."))
                    .font(.gameText(13)).foregroundStyle(.red)
            }
        }
    }

    private func topic(_ category: String) -> some View {
        let active = selected.contains(category)
        let disabled = !active && category != mixed && selected.count >= 3
        return Button {
            typing = false
            press = TopicPress(category)
            if active { selected.removeAll { $0 == category } }
            else if category == mixed { selected = [mixed] }
            else {
                selected.removeAll { $0 == mixed }
                if selected.count < 3 { selected.append(category) }
            }
        } label: {
            VStack(alignment: .leading, spacing: Space.compact) {
                HStack {
                    CategoryIcon(category: category, press: press)
                    Spacer()
                    if active {
                        Image(systemName: "checkmark.circle.fill").font(.system(size: 20))
                            .foregroundStyle(Color.accentPlum, Color.white).accessibilityHidden(true)
                    }
                }
                Text(CategoryArtwork.label(for: category)).font(.gameLabel(16)).lineLimit(2, reservesSpace: true).minimumScaleFactor(0.8)
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(.horizontal, Space.row).padding(.vertical, Space.item)
            .panel(active ? .rose : .white, radius: Layout.buttonRadius, edge: active ? .ink : nil)
        }
        .accessibilityLabel(CategoryArtwork.label(for: category))
        .disabled(disabled).opacity(disabled ? 0.48 : 1)
        .accessibilityValue(active ? String(localized: "Valt") : "")
        .accessibilityIdentifier("vote-category-\(category)")
    }

    private func save() async {
        defer { saving = false }
        let number: Any = count.map { $0 as Any } ?? NSNull()
        do {
            let update: Room
            if let guest {
                update = try await guest.send(.vote(game: gameNumber, categories: selected, count: count))
            } else {
                update = try await game.api.post("rooms/\(code)/vote",
                                                 ["game": gameNumber, "categories": selected, "count": number])
            }
            didSave(update)
            dismiss()
        } catch {
            if onDeparture(error) { return }
            self.error = String(localized: "Din röst kunde inte sparas. Försök igen.")
        }
    }
}
