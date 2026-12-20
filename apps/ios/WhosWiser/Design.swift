import SwiftUI
import ImageIO

/// Spacing follows the same rhythm as Android. Keep page, card and section
/// separate so one can change without altering the others.
enum Space {
    static let detail: CGFloat = 4
    static let compact: CGFloat = 8
    static let item: CGFloat = 12
    static let row: CGFloat = 16
    static let page: CGFloat = 20
    static let card: CGFloat = 20
    static let section: CGFloat = 16
    static let bottom: CGFloat = 32
}

enum Layout {
    static let target: CGFloat = 44
    static let fieldRadius: CGFloat = 16
    static let buttonRadius: CGFloat = 18
    static let cardRadius: CGFloat = 26
    static let edge: CGFloat = 1
    static let rowArt: CGFloat = 36
    static let modeArt: CGFloat = 52
    static let pageLimit: CGFloat = 620
}

extension Color {
    init(rgb: Int) {
        self.init(red: Double(rgb >> 16) / 255, green: Double((rgb >> 8) & 255) / 255, blue: Double(rgb & 255) / 255)
    }
    static let ink = Color(rgb: 0x291837)
    static let paper = Color(rgb: 0xFFFAF5)
    static let muted = Color(rgb: 0x68556D)
    static let accentPlum = Color(rgb: 0x7634A6)
    static let apricot = Color(rgb: 0xFFD276)
    static let selectedTab = Color(rgb: 0xF1E3FF)
    static let rose = Color(rgb: 0xF9C9CF)
    static let sun = Color(rgb: 0xFFDA68)
    static let sea = Color(rgb: 0xB6E5DC)
    static let coral = Color(rgb: 0xFFB6AD)
    static let mist = Color(rgb: 0xF3EAF9)
    static let lavender = Color(rgb: 0xDDC5FB)
    static let butter = Color(rgb: 0xFFF0BD)
    static let outline = Color(rgb: 0xEDE1E2)
    static let lip = Color(rgb: 0xEADBE0)

    // Match the web and Android roster even after the players are re-sorted by score.
    static func roomPlayer(_ name: String) -> Color {
        let swatches: [Color] = [.sea, .lavender, .rose, .sun, .apricot]
        let index = name.utf16.reduce(0) { ($0 * 3 + Int($1)) % swatches.count }
        return swatches[index]
    }
}

extension LinearGradient {
    static var gameBackground: LinearGradient {
        LinearGradient(colors: [Color(rgb: 0xFFE9D9), Color.paper, Color(rgb: 0xF5E9F1)],
                       startPoint: .top, endPoint: .bottom)
    }
}

private struct Rays: Shape {
    let source: UnitPoint

    func path(in rect: CGRect) -> Path {
        let center = CGPoint(x: rect.width * source.x, y: rect.height * source.y)
        let radius = hypot(rect.width, rect.height) + hypot(rect.midX - center.x, rect.midY - center.y)
        let pitch = CGFloat.pi * 2 / 16
        func point(_ angle: CGFloat) -> CGPoint {
            CGPoint(x: center.x + radius * cos(angle), y: center.y + radius * sin(angle))
        }
        var rays = Path()
        for i in 0..<16 {
            let start = CGFloat(i) * pitch + 0.08
            rays.addLines([center, point(start), point(start + 0.44 * pitch)])
            rays.closeSubpath()
        }
        return rays
    }
}

/// Keep decoration behind the contents. The owl and travelling topic can extend past the edge.
private struct FeatureBackground: View {
    let color: Color
    let source: UnitPoint
    let radius: CGFloat

    private var lip: Color {
        switch color {
        case .butter: Color(rgb: 0xEACD85)
        case .rose: Color(rgb: 0xD58D9B)
        case .sea: Color(rgb: 0x6CB3AE)
        case .lavender: Color(rgb: 0xAD83D6)
        default: Color(rgb: 0xDF8B37)
        }
    }

    private var colors: [Color] {
        switch color {
        case .butter: [Color(rgb: 0xFFF8E1), Color(rgb: 0xFFEBB4)]
        case .rose: [Color(rgb: 0xFFE1DE), Color(rgb: 0xF5B0B9)]
        case .sea: [Color(rgb: 0xD3F2ED), Color(rgb: 0x90D6CE)]
        case .lavender: [Color(rgb: 0xF1E3FF), Color(rgb: 0xD5B3FB)]
        default: [Color(rgb: 0xFFE896), Color(rgb: 0xFFB958)]
        }
    }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing)
        .overlay {
            if color != .butter {
                GeometryReader { geo in
                    let light = RadialGradient(colors: [.white.opacity(0.24), .white.opacity(0)],
                                               center: source, startRadius: 0,
                                               endRadius: max(geo.size.width, geo.size.height) * 0.73)
                    if color == .apricot {
                        Rays(source: source).fill(light)
                    } else {
                        light
                    }
                }
            }
        }
        .clipShape(shape)
        .overlay(shape.strokeBorder(.white.opacity(0.45), lineWidth: 1.5))
        .background(shape.fill(lip).offset(y: color == .butter ? 2 : 3))
        .allowsHitTesting(false).accessibilityHidden(true)
    }
}

extension View {
    func feature(_ color: Color = .apricot, source: UnitPoint = UnitPoint(x: 0.78, y: 0.72),
                 radius: CGFloat = Layout.cardRadius) -> some View {
        background { FeatureBackground(color: color, source: source, radius: radius) }
            .contentShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
    }

    func marker() -> some View {
        background {
            GeometryReader { geo in
                Rectangle().fill(Color.sun)
                    .frame(height: geo.size.height * 0.23)
                    .offset(y: geo.size.height * 0.63)
            }
        }
    }

    func panel(_ color: Color = .white, radius: CGFloat = Layout.cardRadius, edge: Color? = nil) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        let border: Color = edge ?? (color == .white || color == .paper ? .outline : .clear)
        return background(color, in: shape)
            .background(shape.fill(color == .white ? Color.lip : .clear).offset(y: 2))
            .overlay(shape.strokeBorder(border, lineWidth: edge == nil ? Layout.edge : 2).allowsHitTesting(false))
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
    static let logo = image("wordmark")
    static let owl = image("owl")
    static let google = image("google")
    static let duel = image("play-duel")
    static let sofa = image("play-sofa")
    static let trophy = image("play-trophy")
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

extension View {
    func questionPanel(_ motion: TopicMotion, radius: CGFloat = Layout.cardRadius) -> some View {
        background {
            FeatureBackground(color: .butter, source: UnitPoint(x: 0.88, y: 1), radius: radius)
                .opacity(1 - motion.travel)
        }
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
                    .fill(Color.accentPlum.opacity(0.34)).rotationEffect(.degrees(-15)).offset(x: -4 * scale, y: -2 * scale)
                RoundedRectangle(cornerRadius: 4 * scale)
                    .fill(Color.accentPlum)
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
            let accent = value.seconds <= 5 ? Color(rgb: 0xB62D48) : Color.accentPlum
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
            Image(systemName: "lock.fill").font(.system(size: size * 0.42, weight: .semibold))
                .foregroundStyle(Color.muted).frame(width: size, height: size)
                .background(Color.mist, in: Circle()).accessibilityLabel("Frågan är stängd")
        }
    }
}

enum GameIcon: String {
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
            Group {
                if (self == .sofa || self == .duel || self == .trophy) && size >= 50 {
                    // Let the owl finish greeting before the two home tiles take turns.
                    let delay = self == .trophy ? 0.15 : size < 90 ? 0.5 : self == .sofa ? 1.65 : 3.35
                    AnimatedPiece(still: image, sheet: "motion_" + rawValue, delay: delay)
                } else {
                    Image(uiImage: image).resizable().scaledToFit()
                }
            }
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

/// Separate verdicts from the decorative mint and rose used by the game modes.
extension Mark {
    var badge: Color { Color(rgb: self == .right ? 0xE2F1CB : 0xFBDBD6) }
    var text: Color { Color(rgb: self == .right ? 0x36551A : 0x922443) }
    var symbol: Color { Color(rgb: self == .right ? 0x416D1E : 0xAB3052) }
    var edge: Color { Color(rgb: self == .right ? 0xAECF87 : 0xECB7B3) }
    var lip: Color { Color(rgb: self == .right ? 0x91B46B : 0xD99296) }
    var gradient: LinearGradient {
        let start = Color(rgb: self == .right ? 0xF3FAE4 : 0xFFF0EA)
        let end = Color(rgb: self == .right ? 0xD9EEB9 : 0xFAD1CD)
        return LinearGradient(colors: [start, end], startPoint: .leading, endPoint: .trailing)
    }
}

extension View {
    func answerPanel(_ mark: Mark?, pending: Bool = false, radius: CGFloat = Layout.buttonRadius) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        return foregroundStyle(Color.ink)
            .background {
                if let mark {
                    shape.fill(mark.gradient)
                        .overlay(shape.strokeBorder(mark.edge, lineWidth: 1))
                        .background(shape.fill(mark.lip).offset(y: 2))
                } else {
                    shape.fill(pending ? Color.butter : .white)
                        .overlay(shape.strokeBorder(pending ? Color.sun : .outline, lineWidth: 1))
                        .background(shape.fill(Color.lip).offset(y: 2))
                }
            }
            .contentShape(shape)
    }
}

/// Keep color reserved for the selected answer and feedback.
struct AnswerKey: View {
    let index: Int
    var mark: Mark? = nil
    var pending = false
    var size: CGFloat = 34
    var celebrate = false
    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        ZStack {
            if let mark {
                Circle().fill(mark.symbol)
                Image(systemName: mark == .right ? "checkmark" : "xmark")
                    .font(.system(size: size * 0.48, weight: .bold)).foregroundStyle(.white)
            } else if pending {
                Circle().fill(Color.white)
                Circle().fill(Color.muted).frame(width: size * 0.32, height: size * 0.32)
            } else {
                Circle().fill(Color.mist)
                Text(["A", "B", "C", "D"][index]).foregroundStyle(Color.ink)
            }
        }
        .font(.gameLabel(size * 0.5)).frame(width: size, height: size)
        .modifier(AnswerMotion(mark: mark))
        .overlay {
            if celebrate && !reduced { AnswerGlints() }
        }
    }
}

/// Three flashes of the question counter's star, confined to the selected badge.
private struct AnswerGlints: View {
    @State private var fired = false

    var body: some View {
        KeyframeAnimator(initialValue: 0.0, trigger: fired) { progress in
            Canvas { context, size in
                let points = [CGPoint(x: -0.87, y: -0.50), CGPoint(x: -0.22, y: -0.98), CGPoint(x: 0.76, y: -0.65)]
                for (i, point) in points.enumerated() {
                    let t = (CGFloat(progress) - CGFloat(i) * 0.08) / 0.84
                    guard t > 0, t < 1 else { continue }
                    let distance = size.width * (0.67 - 0.3 * (1 - t) * (1 - t))
                    let scale = sin(.pi * t) * (i == 1 ? 13 : 10) / 82
                    var star = context
                    star.translateBy(x: size.width / 2 + distance * point.x, y: size.height / 2 + distance * point.y)
                    star.rotate(by: .degrees(32 * Double(t) - 16))
                    star.scaleBy(x: scale, y: scale)
                    star.fill(paperStar, with: .color(Color(rgb: 0xF9AC19)))
                }
            }
        } keyframes: { _ in
            LinearKeyframe(1, duration: 0.46)
        }
        .accessibilityHidden(true).allowsHitTesting(false)
        .onAppear { fired = true }
    }
}

/// Only move the badge. The text, input area and other choices stay fixed.
private struct AnswerMotion: ViewModifier {
    let mark: Mark?
    @Environment(\.accessibilityReduceMotion) private var reduced

    func body(content: Content) -> some View {
        let wrong = mark == .wrong
        let animate = !reduced && mark != nil
        return content.keyframeAnimator(initialValue: 0.0, trigger: mark) { view, amount in
            let t = animate ? amount : 0
            view.scaleEffect(1 + t * (wrong ? -0.04 : 0.18))
                .rotationEffect(.degrees(t * (wrong ? 7 : -7)))
                .offset(x: wrong ? -2*t : 0)
        } keyframes: { _ in
            CubicKeyframe(1, duration: 0.10)
            CubicKeyframe(-0.45, duration: 0.09)
            CubicKeyframe(0.18, duration: 0.08)
            CubicKeyframe(0, duration: 0.08)
        }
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
            .background(mine ? Color.accentPlum : colored ? .white.opacity(0.92) : Color.mist, in: Capsule())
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
            .scaleEffect(configuration.isPressed && !reduced ? 0.955 : 1)
            .opacity(configuration.isPressed ? 0.82 : 1)
            .animation((reduced || configuration.isPressed) ? nil : .spring(duration: 0.26, bounce: 0.38), value: configuration.isPressed)
    }
}

/// Section introductions use one illustration beside their copy. Controls below
/// remain in the scroll view, including when a long title wraps or the keyboard opens.
struct FeatureHeading: View {
    let title: String
    let icon: GameIcon
    let color: Color
    var detail: String? = nil

    var body: some View {
        HStack(spacing: Space.item) {
            VStack(alignment: .leading, spacing: Space.compact) {
                Text(title).font(.pageHeading).tracking(-0.45).accessibilityAddTraits(.isHeader)
                if let detail { Text(detail).font(.gameText(16)) }
            }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            icon.art(76)
        }
        .multilineTextAlignment(.leading).foregroundStyle(Color.ink)
        .padding(Space.card)
        .feature(color, source: UnitPoint(x: 0.83, y: 0.5))
    }
}

struct ActionLabel: View {
    let title: String
    let icon: String
    let color: Color
    @Environment(\.isEnabled) private var enabled
    init(_ title: String, _ icon: String, _ color: Color = .ink) {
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
        .foregroundStyle(color == .accentPlum || color == .ink ? .white : Color.ink)
        .panel(color, radius: 48)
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
            HStack(spacing: Space.item) {
                Button { dismiss() } label: {
                    Image(systemName: "chevron.left").font(.system(size: 18, weight: .medium))
                        .frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22)
                }.accessibilityLabel("Tillbaka")
                if let category {
                    QuestionCategory(category: category)
                } else {
                    Text(title).font(.sectionHeading).tracking(-0.3)
                        .lineLimit(2).minimumScaleFactor(0.82).accessibilityAddTraits(.isHeader)
                }
                Spacer(minLength: 0)
                icon?.art(Layout.target)
            }
            .padding(.horizontal, Space.page).padding(.vertical, Space.compact)
            .frame(maxWidth: Layout.pageLimit)
            ScrollView {
                VStack(alignment: .leading, spacing: Space.section, content: content)
                    .padding(.horizontal, Space.page).padding(.top, Space.item).padding(.bottom, Space.bottom)
                    .frame(maxWidth: Layout.pageLimit)
                    .frame(maxWidth: .infinity)
            }.scrollDismissesKeyboard(.immediately)
        }
        .foregroundStyle(Color.ink)
        .buttonStyle(Press())
        .background(LinearGradient.gameBackground.ignoresSafeArea())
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
    var reaction: Mark?
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var clip: Clip?
    @State private var frame: UIImage?

    private enum Clip: String { case wave, spin, peek }
    private var playing: Clip? { phase == .active && !reduced ? clip : nil }

    init(interactive: Bool = false, reaction: Mark? = nil) {
        self.interactive = interactive
        self.reaction = reaction
        _clip = State(initialValue: reaction == .wrong ? .peek : .wave)
    }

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
            await SpriteSheet.play("owl_" + playing.rawValue, size: 320,
                                   fps: reaction == nil ? 18 : 24, halfSize: reaction != nil) { frame = $0 }
            if !Task.isCancelled { clip = nil; frame = nil }
        }
        .task(id: playing == nil && phase == .active && !reduced) {
            guard reaction == nil, phase == .active, !reduced, playing == nil else { return }
            do { try await Task.sleep(for: .seconds(4.5)) } catch { return }
            if clip == nil && !Task.isCancelled { clip = .peek }
        }
        .onChange(of: playing) { if playing == nil { frame = nil; clip = nil } }
        .onDisappear { frame = nil; clip = reaction == nil ? .wave : nil }
    }

    private var artwork: some View {
        Image(uiImage: frame ?? Artwork.owl ?? UIImage(systemName: "bird.fill")!)
            .renderingMode(.original).resizable().scaledToFit()
    }

}

private struct AnimatedPiece: View {
    let still: UIImage
    let sheet: String
    let delay: Double
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var frame: UIImage?

    var body: some View {
        Image(uiImage: frame ?? still).resizable().scaledToFit()
            .task(id: phase == .active && !reduced) {
                frame = nil
                guard phase == .active, !reduced else { return }
                do {
                    try await Task.sleep(for: .seconds(delay))
                    while !Task.isCancelled {
                        await SpriteSheet.play(sheet, size: 192, fps: 24) { frame = $0 }
                        if Task.isCancelled { return }
                        frame = nil
                        try await Task.sleep(for: .seconds(7))
                    }
                } catch { return }
            }
            .onDisappear { frame = nil }
    }
}

@MainActor private enum SpriteSheet {
    // Drop the decoded sheet between gestures, including when leaving the app.
    static func play(_ resource: String, size: Int, fps: Double, halfSize: Bool = false, show: (UIImage) -> Void) async {
        guard let url = Bundle.main.url(forResource: resource, withExtension: "webp"),
              let sheet = await decode(url, extent: 6 * size, halfSize: halfSize), !Task.isCancelled else { return }
        let side = sheet.width / 6
        let start = ContinuousClock.now
        for index in 0..<36 {
            let rect = CGRect(x: (index % 6) * side, y: (index / 6) * side, width: side, height: side)
            guard !Task.isCancelled, let cell = sheet.cropping(to: rect) else { return }
            show(UIImage(cgImage: cell))
            let end = start.advanced(by: .seconds(Double(index + 1) / fps))
            do { try await Task.sleep(until: end, clock: .continuous) }
            catch { return }
        }
    }

    private nonisolated static func decode(_ url: URL, extent: Int, halfSize: Bool) async -> CGImage? {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        // A 160px frame covers even a 3x verdict sticker at a quarter of the sheet memory.
        if halfSize, let thumb = CGImageSourceCreateThumbnailAtIndex(source, 0, [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceThumbnailMaxPixelSize: extent / 2,
            kCGImageSourceShouldCacheImmediately: true
        ] as CFDictionary), thumb.width == extent / 2, thumb.height == extent / 2 { return thumb }
        guard let image = CGImageSourceCreateImageAtIndex(source, 0,
                  [kCGImageSourceShouldCacheImmediately: true] as CFDictionary),
              image.width == extent, image.height == extent else { return nil }
        return image
    }
}

struct Avatar: View {
    let name: String?
    var color: Color = .lavender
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
            RoundedRectangle(cornerRadius: 7).fill(value?.badge ?? Color.mist)
            if let value {
                Image(systemName: value == .right ? "checkmark" : "xmark")
                    .font(.system(size: 12, weight: .bold)).foregroundStyle(value.text)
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
                .frame(maxWidth: size * 6.7, maxHeight: size * 1.18)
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
