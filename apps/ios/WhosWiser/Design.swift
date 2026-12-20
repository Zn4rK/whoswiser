import SwiftUI
import ImageIO

/// Spacing follows the same rhythm as Android. Keep page, card and section
/// separate so one can change without altering the others.
enum Space {
    static let detail: CGFloat = 4
    static let compact: CGFloat = 8
    static let item: CGFloat = 12
    static let row: CGFloat = 16
    static let page: CGFloat = 24
    static let card: CGFloat = 20
    static let section: CGFloat = 16
    static let bottom: CGFloat = 32
}

enum Layout {
    static let target: CGFloat = 44
    static let fieldRadius: CGFloat = 16
    static let buttonRadius: CGFloat = 20
    static let cardRadius: CGFloat = 24
    static let edge: CGFloat = 1.5
    static let rowArt: CGFloat = 36
    static let modeArt: CGFloat = 52
    static let pageLimit: CGFloat = 620
}

extension Color {
    init(rgb: Int) {
        self.init(red: Double(rgb >> 16) / 255, green: Double((rgb >> 8) & 255) / 255, blue: Double(rgb & 255) / 255)
    }
    static let ink = Color(rgb: 0x251941)
    static let paper = Color(rgb: 0xFFF9EF)
    static let violet = Color(rgb: 0x6540E8)
    static let sun = Color(rgb: 0xFFD566)
    static let sea = Color(rgb: 0x7AE9C2)
    static let coral = Color(rgb: 0xFFAB9E)
    static let mist = Color(rgb: 0xEFEBFF)
    static let muted = Color(rgb: 0x5E527D)
    static let lagoon = Color(rgb: 0xABF1E1)
    static let peach = Color(rgb: 0xFFE5D4)
    static let lavender = Color(rgb: 0xE9E2FF)
    static let mintPaper = Color(rgb: 0xD4F5E9)
    static let butter = Color(rgb: 0xFFEAB3)
    static let butterPaper = Color(rgb: 0xFFEEBB)

    static let outline = Color(rgb: 0xD9CFE8)
    static let tintedOutline = Color(rgb: 0x40285F).opacity(0.20)

    var panelOutline: Color {
        self == .white || self == .mist || self == .paper ? .outline : .tintedOutline
    }
}

extension View {
    func panel(_ color: Color = .white, radius: CGFloat = Layout.cardRadius, edge: Color? = nil) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        return background(color, in: shape)
            .overlay(shape.strokeBorder(edge ?? color.panelOutline, lineWidth: Layout.edge).allowsHitTesting(false))
            .contentShape(shape)
    }

    func field() -> some View {
        font(.gameText(18)).padding(Space.row)
            .panel(.paper, radius: Layout.fieldRadius)
    }
}

// These files are shared with the Android and web clients, outside the asset catalog.
enum Artwork {
    static func image(_ name: String, ext: String = "png") -> UIImage? {
        Bundle.main.url(forResource: name, withExtension: ext).flatMap { UIImage(contentsOfFile: $0.path) }
    }
    static let owl = image("owl")
    static let google = image("google")
    static let logo = image("wordmark")
    static let duel = image("duel")
    static let sofa = image("sofa")
    static let trophy = image("trophy")
    static let friends = image("friends")
    static let code = image("code")
}

// The four-point star on the top card of the question counter.
private let paperStar = Path { star in
    star.addLines([CGPoint(x: 0, y: -41), CGPoint(x: 9, y: -10), CGPoint(x: 34, y: 0),
                   CGPoint(x: 9, y: 10), CGPoint(x: 0, y: 41), CGPoint(x: -9, y: 10),
                   CGPoint(x: -34, y: 0), CGPoint(x: -9, y: -10)])
    star.closeSubpath()
}

/// Paint only the background, so the travelling topic is never clipped by the fold.
private struct FoldedPaper: View {
    let category: String
    let corner: CGFloat

    var body: some View {
        let shade = [Color.peach, .lavender, .mintPaper, .butterPaper][CategoryArtwork.paperIndex(for: category)]
        Canvas { context, size in
            // Inset the path by half a stroke so the rounded edges stay the same
            // width as the answer panels and the fold never clips the outline.
            let inset = Layout.edge / 2
            context.translateBy(x: inset, y: inset)
            let w = size.width - Layout.edge, h = size.height - Layout.edge
            let c = min(corner, w / 4, h / 3)
            let r = max(0, min(c * 0.86, Layout.cardRadius) - inset)
            var sheet = Path()
            sheet.move(to: CGPoint(x: r, y: 0))
            sheet.addLine(to: CGPoint(x: w - c, y: 0))
            sheet.addLine(to: CGPoint(x: w, y: c))
            sheet.addLine(to: CGPoint(x: w, y: h - r))
            sheet.addQuadCurve(to: CGPoint(x: w - r, y: h), control: CGPoint(x: w, y: h))
            sheet.addLine(to: CGPoint(x: r, y: h))
            sheet.addQuadCurve(to: CGPoint(x: 0, y: h - r), control: CGPoint(x: 0, y: h))
            sheet.addLine(to: CGPoint(x: 0, y: r))
            sheet.addQuadCurve(to: CGPoint(x: r, y: 0), control: .zero)
            sheet.closeSubpath()
            context.fill(sheet, with: .color(shade))
            var flap = Path()
            flap.move(to: CGPoint(x: w - c, y: 0))
            flap.addLine(to: CGPoint(x: w - c, y: c * 0.58))
            flap.addQuadCurve(to: CGPoint(x: w - c * 0.58, y: c), control: CGPoint(x: w - c, y: c))
            flap.addLine(to: CGPoint(x: w, y: c))
            context.fill(flap, with: .color(Color.ink.opacity(0.105)))
            context.stroke(sheet, with: .color(.tintedOutline), style: StrokeStyle(lineWidth: Layout.edge, lineJoin: .round))
        }.accessibilityHidden(true)
    }
}

extension View {
    func questionPaper(_ category: String, motion: TopicMotion, corner: CGFloat = 30) -> some View {
        background { FoldedPaper(category: category, corner: corner).opacity(1 - motion.travel) }
            .zIndex(1)
    }
}

struct QuestionCounter: View {
    let index, total: Int
    var scale: CGFloat = 1
    var room = false

    var body: some View {
        HStack(spacing: 9 * scale) {
            ZStack {
                RoundedRectangle(cornerRadius: 4 * scale)
                    .fill(Color.violet.opacity(0.34)).rotationEffect(.degrees(-15)).offset(x: -4 * scale, y: -2 * scale)
                RoundedRectangle(cornerRadius: 4 * scale)
                    .fill(Color.violet)
                    .overlay {
                        Canvas { context, size in
                            context.translateBy(x: size.width / 2, y: size.height / 2)
                            context.scaleBy(x: scale * 0.15, y: scale * 0.15)
                            context.fill(paperStar, with: .color(.white))
                        }
                    }
                    .rotationEffect(.degrees(8))
            }.frame(width: 17 * scale, height: 22 * scale).padding(.leading, 5 * scale).accessibilityHidden(true)
            (Text("\(index + 1)").font(.scoreNumber(25 * scale)).foregroundColor(.ink)
             + Text(" / \(total)").font(.gameLabel(17 * scale)).foregroundColor(.muted))
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.72)
                .accessibilityLabel("Fråga \(index + 1) av \(total)")
                .accessibilityIdentifier(room ? "room-progress" : "play-progress")
        }
    }
}

struct CountdownRing: View {
    let deadline: ContinuousClock.Instant
    let limitMs: Double
    var size: CGFloat = 50
    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        TimelineView(.periodic(from: .now, by: reduced ? 0.25 : 0.1)) { _ in
            let value = QuizTime(remaining: ContinuousClock.now.duration(to: deadline), limitMs: limitMs)
            let accent = value.seconds <= 5 ? Color(rgb: 0xB62D48) : Color.violet
            ZStack {
                Circle().fill(.white)
                Circle().strokeBorder(accent.opacity(0.13), lineWidth: size * 0.08)
                Circle().inset(by: size * 0.04)
                    .trim(from: 0, to: value.fraction)
                    .stroke(accent, style: StrokeStyle(lineWidth: size * 0.08, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                Text("\(value.seconds)").font(.scoreNumber(size * 0.41)).monospacedDigit()
                    .foregroundStyle(value.seconds <= 5 ? accent : Color.ink)
                    .accessibilityLabel(value.seconds == 1 ? "1 sekund kvar" : "\(value.seconds) sekunder kvar")
                    .accessibilityIdentifier("question-time")
            }
        }.frame(width: size, height: size)
    }
}

struct RoomTime: View {
    let room: Room
    let clock: RoomQuestionClock
    let size: CGFloat

    var body: some View {
        if room.phase == .question, let q = room.question {
            CountdownRing(deadline: clock.deadline, limitMs: q.timeLimitMs, size: size)
        } else {
            Image(systemName: "checkmark").font(.system(size: size * 0.42, weight: .semibold))
                .foregroundStyle(Color.ink).frame(width: size, height: size)
                .background(Color.sea, in: Circle()).accessibilityLabel("Frågan är stängd")
        }
    }
}

enum GameIcon {
    case duel, sofa, trophy, friends, code

    private var image: UIImage? {
        switch self {
        case .duel: Artwork.duel
        case .sofa: Artwork.sofa
        case .trophy: Artwork.trophy
        case .friends: Artwork.friends
        case .code: Artwork.code
        }
    }

    @ViewBuilder func art(_ size: CGFloat) -> some View {
        if let image {
            Image(uiImage: image).resizable().scaledToFit()
                .frame(width: size, height: size)
                .accessibilityHidden(true)
        }
    }
}

/// One indicator for tappable rows. The title and hint carry the meaning for VoiceOver.
struct RowIndicator: View {
    var locked = false

    var body: some View {
        Image(systemName: locked ? "lock" : "arrow.right")
            .font(.system(size: 18, weight: .semibold))
            .foregroundStyle(Color.ink)
            .frame(width: 20, height: 20)
            .accessibilityHidden(true)
    }
}

/// The order of the four colors matches the guests' phones and the TV.
struct AnswerKey: View {
    let index: Int
    var mark: String? = nil
    var size: CGFloat = 34

    var body: some View {
        let color = Color.option(index)
        ZStack {
            if let mark {
                Circle().fill(Color.ink)
                Image(systemName: mark).foregroundStyle(.white)
            } else {
                Circle().fill(color)
                Text(["A", "B", "C", "D"][index]).foregroundStyle(Color.ink)
            }
        }
        .font(.gameLabel(size * 0.5)).frame(width: size, height: size)
        .pop(on: mark)
    }
}

struct VoterPill: View {
    let name: String
    var mine = false
    var colored = false
    var compact = false

    var body: some View {
        Text(verbatim: name)
            .font(.gameLabel(compact ? 14 : 15))
            .lineLimit(compact ? 1 : 2).minimumScaleFactor(0.65)
            .padding(.horizontal, compact ? 7 : 9).padding(.vertical, compact ? 1 : 2)
            .foregroundStyle(mine ? Color.white : .ink)
            .background(mine ? Color.violet : colored ? .white.opacity(0.92) : Color(rgb: 0xEEE8FF), in: Capsule())
    }
}

/// Each name is an indivisible item, even if it contains spaces.
private struct VoterRows: SwiftUI.Layout {
    private func rows(_ children: Subviews, width: CGFloat) -> [CGRect] {
        var x: CGFloat = 0, y: CGFloat = 0, bottom: CGFloat = 0
        return children.map { child in
            let size = child.sizeThatFits(ProposedViewSize(width: width.isFinite ? width : nil, height: nil))
            if x > 0 && x + size.width > width {
                x = 0
                y = bottom + 5
            }
            let rect = CGRect(x: x, y: y, width: min(width, size.width), height: size.height)
            x = rect.maxX + 5
            bottom = max(bottom, rect.maxY)
            return rect
        }
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let frames = rows(subviews, width: proposal.width ?? .infinity)
        return CGSize(width: frames.map(\.maxX).max() ?? 0, height: frames.map(\.maxY).max() ?? 0)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (child, frame) in zip(subviews, rows(subviews, width: bounds.width)) {
            child.place(at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
                        anchor: .topLeading, proposal: ProposedViewSize(frame.size))
        }
    }
}

/// The scrolling phone wraps freely. The shared board has fixed-height cells,
/// so fit complete names on one line and expose the remainder via Alla svar.
struct VoterNames: View {
    let names: [String]
    var you: String? = nil
    var colored = false
    var mirrored = false

    private func label(_ name: String) -> String { name == you ? "\(name) (du)" : name }

    var body: some View {
        Group {
            if mirrored {
                ViewThatFits(in: .horizontal) {
                    if names.count > 3 { strip(names.count) }
                    if names.count >= 3 { strip(3) }
                    if names.count >= 2 { strip(2) }
                    strip(1)
                    VoterPill(name: "+\(names.count)", colored: colored, compact: true)
                }
            } else {
                VoterRows {
                    ForEach(names, id: \.self) { name in
                        VoterPill(name: label(name), mine: name == you, colored: colored)
                    }
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(names.map(label).joined(separator: " · "))
    }

    private func strip(_ limit: Int) -> some View {
        HStack(spacing: 4) {
            ForEach(names.prefix(limit), id: \.self) { name in
                VoterPill(name: name, colored: colored, compact: true)
            }
            if names.count > limit {
                VoterPill(name: "+\(names.count - limit)", colored: colored, compact: true)
            }
        }.fixedSize()
    }
}

struct Press: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduced
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !reduced ? 0.982 : 1)
            .opacity(configuration.isPressed ? 0.82 : 1)
            .animation((reduced || configuration.isPressed) ? nil : .easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

struct ActionLabel: View {
    let title: String
    let icon: String
    var color: Color = .violet
    @Environment(\.isEnabled) private var enabled
    init(_ title: String, _ icon: String, _ color: Color = .violet) {
        self.title = title
        self.icon = icon
        self.color = color
    }
    var body: some View {
        HStack(spacing: Space.item) {
            Text(title).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
            Image(systemName: icon).font(.system(size: 17, weight: .semibold))
        }
        .font(.primaryAction).padding(.horizontal, Space.row).padding(.vertical, Space.row)
        .frame(maxWidth: .infinity, minHeight: 56)
        .foregroundStyle(color == .violet || color == .ink ? .white : Color.ink)
        .panel(color, radius: Layout.buttonRadius)
        .opacity(enabled ? 1 : 0.5)
    }
}

struct Page<Content: View>: View {
    let title: String
    var category: String? = nil
    var icon: GameIcon? = nil
    @ViewBuilder var content: () -> Content
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button { dismiss() } label: {
                    Image(systemName: "chevron.left").font(.system(size: 18, weight: .medium))
                        .frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22)
                }.accessibilityLabel("Tillbaka")
                Spacer()
                if let category {
                    QuestionCategory(category: category)
                } else {
                    HStack(spacing: Space.compact) {
                        icon?.art(32)
                        Text(title).font(.topBarTitle)
                    }
                }
                Spacer()
                Color.clear.frame(width: Layout.target, height: Layout.target)
            }.padding(.horizontal, Space.page).padding(.vertical, Space.item)
            ScrollView {
                VStack(alignment: .leading, spacing: Space.section, content: content)
                    .padding(.horizontal, Space.page).padding(.top, Space.row).padding(.bottom, Space.bottom)
                    .frame(maxWidth: Layout.pageLimit)
                    .frame(maxWidth: .infinity)
            }.scrollDismissesKeyboard(.immediately)
        }
        .foregroundStyle(Color.ink)
        .buttonStyle(Press())
        .background(Color.paper.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
    }
}

struct QuestionCategory: View {
    let category: String
    var scale: CGFloat = 1

    var body: some View {
        HStack(spacing: Space.compact * scale) {
            CategoryIcon(category: category, size: 27 * scale)
            Text(category).lineLimit(2).minimumScaleFactor(0.82)
                .multilineTextAlignment(.center).accessibilityIdentifier("room-category")
        }
        .font(.gameLabel(17 * scale)).foregroundStyle(Color.ink)
        .padding(.horizontal, Space.item * scale).padding(.vertical, 6 * scale)
        .panel(.white, radius: 38)
        .pop(on: category)
    }
}

struct RetryView: View {
    let action: () async -> Void
    var body: some View {
        VStack(spacing: Space.row) {
            Text("Kunde inte hämta spelet").font(.heading(17))
            Button { Task { await action() } } label: { ActionLabel("Försök igen", "arrow.clockwise") }
        }.frame(maxWidth: .infinity).padding(Space.card)
    }
}

struct Owl: View {
    var interactive = false
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var clip: Clip? = .wave
    @State private var frame: UIImage?

    private enum Clip: String { case wave, spin }
    private var playing: Clip? { phase == .active && !reduced ? clip : nil }

    var body: some View {
        Group {
            if interactive && !reduced {
                Button { clip = .spin } label: { artwork }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Snurra på ugglan")
                    .accessibilityIdentifier("owl-spin")
            } else {
                artwork.accessibilityHidden(true)
            }
        }
        .arrive()
        .task(id: playing) {
            guard let playing else { return }
            await play(playing)
            if !Task.isCancelled { clip = nil; frame = nil }
        }
        .onChange(of: playing) { if playing == nil { frame = nil; clip = nil } }
        .onDisappear { frame = nil; clip = .wave }
    }

    private var artwork: some View {
        Image(uiImage: frame ?? Artwork.owl ?? UIImage(systemName: "bird.fill")!)
            .renderingMode(.original).resizable().scaledToFit()
    }

    private func play(_ clip: Clip) async {
        guard let url = Bundle.main.url(forResource: "owl_\(clip.rawValue)", withExtension: "webp"),
              let sheet = await Self.decode(url), !Task.isCancelled else { return }
        // Hold one sheet only during playback. Absolute deadlines keep the
        // 36 frames on the same two-second timeline even on a busy screen.
        let start = ContinuousClock.now
        for index in 0..<36 {
            let rect = CGRect(x: (index % 6) * 320, y: (index / 6) * 320, width: 320, height: 320)
            guard !Task.isCancelled, let cell = sheet.cropping(to: rect) else { return }
            frame = UIImage(cgImage: cell)
            let end = start.advanced(by: .seconds(Double(index + 1) / 18))
            do { try await Task.sleep(until: end, clock: .continuous) }
            catch { return }
        }
    }

    private nonisolated static func decode(_ url: URL) async -> CGImage? {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0,
                  [kCGImageSourceShouldCacheImmediately: true] as CFDictionary),
              image.width == 1920, image.height == 1920 else { return nil }
        return image
    }
}

struct Avatar: View {
    let name: String?
    var color: Color = .sun
    var size: CGFloat = 44
    var body: some View {
        Text(name.map { String($0.prefix(1)).uppercased() } ?? "?")
            .font(.gameLabel(size * 0.50)).foregroundStyle(Color.ink)
            .frame(width: size, height: size)
            .background(color, in: Circle())
            .accessibilityHidden(true)
    }
}

struct MarkView: View {
    let value: Mark?
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 7).fill(value == .right ? Color.sea : value == .wrong ? Color.coral : Color.mist)
            if let value {
                Image(systemName: value == .right ? "checkmark" : "xmark").font(.system(size: 12, weight: .medium))
            }
        }.frame(width: 22, height: 22)
            .accessibilityLabel(value == .right ? "Rätt" : value == .wrong ? "Fel" : "Inget svar")
    }
}

/// Render the shared vector artwork in its original colors at every screen size.
struct CategoryIcon: View {
    let category: String?
    var size: CGFloat = Layout.rowArt

    var body: some View {
        Image(CategoryArtwork.name(for: category))
            .renderingMode(.original).resizable().scaledToFit()
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

struct BrandTitle: View {
    let size: CGFloat

    var body: some View {
        if let artwork = Artwork.logo {
            Image(uiImage: artwork)
                .resizable().scaledToFit()
                .frame(maxWidth: size * 6.7, maxHeight: size * 1.21)
                .accessibilityLabel(Settings.title)
                .accessibilityIdentifier("brand-title")
        } else {
            Text(Settings.title).font(.heading(size)).minimumScaleFactor(0.6)
        }
    }
}

/// One short entrance. Returning from a pushed screen does not restart it.
private struct Entrance: ViewModifier {
    let delay: TimeInterval
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var entered = false

    func body(content: Content) -> some View {
        content
            .offset(y: reduced || entered ? 0 : Space.compact)
            .opacity(reduced || entered ? 1 : 0)
            .animation(reduced ? nil : .easeOut(duration: 0.22).delay(delay), value: entered)
            .onAppear { entered = true }
    }
}

private struct Pop<Value: Equatable>: ViewModifier {
    let trigger: Value
    @Environment(\.accessibilityReduceMotion) private var reduced

    func body(content: Content) -> some View {
        if reduced {
            content
        } else {
            content.keyframeAnimator(initialValue: 1.0, trigger: trigger) { view, scale in
                view.scaleEffect(scale)
            } keyframes: { _ in
                CubicKeyframe(1.065, duration: 0.1)
                CubicKeyframe(1.0, duration: 0.14)
            }
        }
    }
}

extension View {
    func arrive(delay: TimeInterval = 0) -> some View { modifier(Entrance(delay: delay)) }

    /// Apply to small details only so controls stay under the player's finger.
    func pop<Value: Equatable>(on value: Value) -> some View { modifier(Pop(trigger: value)) }
}

extension Color {
    static func option(_ index: Int) -> Color {
        [Color.sun, .sea, .coral, Color(rgb: 0xC3A2FF)][index]
    }
}

/// Shared by the lobby and full-screen display. QR input is rendered at one
/// pixel per module. Keep an integer number of display pixels per module
/// and at least four white modules outside the image on every side.
struct RoomQR: View {
    let image: UIImage
    let code: String
    let side: CGFloat
    @Environment(\.displayScale) private var scale

    var body: some View {
        let modules = image.size.width * image.scale
        let pixels = floor(side * scale / (modules + 8))
        let dimension = modules * pixels / scale
        Image(uiImage: image).interpolation(.none).resizable()
            .frame(width: dimension, height: dimension)
            .frame(width: side, height: side)
            .background(.white, in: RoundedRectangle(cornerRadius: side * 0.10, style: .continuous))
            .contentShape(Rectangle())
            .accessibilityElement(children: .ignore)
            .accessibilityAddTraits(.isImage)
            .accessibilityLabel("QR-kod för rum \(code)")
            .accessibilityIdentifier("room-qr")
    }
}
