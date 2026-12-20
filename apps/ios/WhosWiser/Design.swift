import SwiftUI

/// Spacing follows the same rhythm as Android. Keep page, card and section
/// separate so one can change without altering the others.
enum Space {
    static let detail: CGFloat = 4
    static let compact: CGFloat = 8
    static let item: CGFloat = 12
    static let row: CGFloat = 16
    static let page: CGFloat = 24
    static let card: CGFloat = 20
    static let section: CGFloat = 24
    static let bottom: CGFloat = 32
}

enum Layout {
    static let target: CGFloat = 44
    static let buttonRadius: CGFloat = 18
    static let cardRadius: CGFloat = 24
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
    static let muted = Color(rgb: 0x625980)
    static let lagoon = Color(rgb: 0xABF1E1)
    static let peach = Color(rgb: 0xFFE5D4)
    static let lavender = Color(rgb: 0xE9E2FF)
    static let mintPaper = Color(rgb: 0xD4F5E9)
    static let butter = Color(rgb: 0xFFEEBB)

    static let outline = ink.opacity(0.11)
}

extension Font {
    static let pageHeading = Font.heading(26)
    static let sectionHeading = Font.heading(20)
    static let topBarTitle = Font.heading(19)
    static let primaryAction = Font.system(size: 17, weight: .semibold)
    static let gameBody = Font.gameText(17)
    static let gameCaption = Font.gameText(15)

    static func heading(_ size: CGFloat) -> Font { .system(size: size, weight: .semibold) }
    static func gameLabel(_ size: CGFloat) -> Font { .system(size: size, weight: .medium) }
    static func gameText(_ size: CGFloat) -> Font { .system(size: size, weight: .regular) }

    static func questionText(_ size: CGFloat) -> Font { .system(size: size, weight: .medium) }
    static func answerText(_ size: CGFloat) -> Font { .system(size: size, weight: .regular) }

    static func welcomeHeadline(_ size: CGFloat) -> Font { .custom("Nunito-ExtraBold", fixedSize: size) }
    static func scoreNumber(_ size: CGFloat) -> Font { .custom("Nunito-Bold", fixedSize: size) }
}

/// Use the same font instances to measure and draw the travelling heading.
enum TopicType {
    static func title(_ size: CGFloat) -> UIFont {
        UIFont(name: "Nunito-Bold", size: size) ?? .systemFont(ofSize: size, weight: .semibold)
    }

    static func category(_ size: CGFloat) -> UIFont { .systemFont(ofSize: size, weight: .medium) }
}

extension View {
    func panel(_ color: Color = .white, radius: CGFloat = Layout.cardRadius) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        return background(color, in: shape)
            .overlay(shape.strokeBorder(Color.outline, lineWidth: 1).allowsHitTesting(false))
            .contentShape(shape)
    }

    func field() -> some View {
        font(.gameText(18)).padding(Space.row)
            .background(Color.paper, in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Color.violet.opacity(0.24), lineWidth: 1.5))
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
}

// The same four-point star appears on the top card of the counter and in the margin.
private let paperStar = Path { star in
    star.addLines([CGPoint(x: 0, y: -41), CGPoint(x: 9, y: -10), CGPoint(x: 34, y: 0),
                   CGPoint(x: 9, y: 10), CGPoint(x: 0, y: 41), CGPoint(x: -9, y: 10),
                   CGPoint(x: -34, y: 0), CGPoint(x: -9, y: -10)])
    star.closeSubpath()
}

/// Static, cropped shapes printed at the edges, with an empty center for content.
struct PaperBackground: View {
    var body: some View {
        Color.paper.overlay {
            Canvas { ctx, size in
                let unit = min(1.7, max(0.82, min(size.width, size.height) / 400))
                var mark = ctx
                mark.translateBy(x: 0, y: size.height * 0.21)
                mark.rotate(by: .degrees(-21))
                mark.scaleBy(x: unit, y: unit)
                var question = Path()
                question.move(to: CGPoint(x: -23, y: -21))
                question.addCurve(to: CGPoint(x: 22, y: -24), control1: CGPoint(x: -20, y: -48), control2: CGPoint(x: 21, y: -46))
                question.addCurve(to: CGPoint(x: 2, y: 7), control1: CGPoint(x: 23, y: -7), control2: CGPoint(x: 2, y: -9))
                let style = StrokeStyle(lineWidth: 12, lineCap: .round)
                mark.stroke(question, with: .color(Color.violet.opacity(0.21)), style: style)
                mark.stroke(question, with: .color(Color.paper), style: StrokeStyle(lineWidth: 7, lineCap: .round))
                mark.stroke(Path(ellipseIn: CGRect(x: -3, y: 19, width: 10, height: 10)),
                            with: .color(Color.violet.opacity(0.21)), lineWidth: 2.5)

                var sparkle = ctx
                sparkle.translateBy(x: size.width - 4, y: size.height * 0.37)
                sparkle.rotate(by: .degrees(12))
                sparkle.scaleBy(x: unit, y: unit)
                sparkle.fill(paperStar, with: .color(Color.sun.opacity(0.54)))

                var paper = ctx
                paper.translateBy(x: 0, y: size.height * 0.79)
                paper.rotate(by: .degrees(19))
                paper.scaleBy(x: unit, y: unit)
                let slip = CGRect(x: -46, y: -41, width: 64, height: 82)
                paper.fill(Path(roundedRect: slip, cornerRadius: 12), with: .color(Color.lavender))
                paper.stroke(Path(roundedRect: slip.offsetBy(dx: 8, dy: -9), cornerRadius: 12),
                             with: .color(Color.violet.opacity(0.15)), lineWidth: 2.5)

                var mint = ctx
                mint.translateBy(x: size.width, y: size.height * 0.88)
                mint.scaleBy(x: unit, y: unit)
                var bend = Path()
                bend.addLines([CGPoint(x: 8, y: -39), CGPoint(x: -23, y: -16), CGPoint(x: 6, y: 32)])
                mint.stroke(bend, with: .color(Color.sea.opacity(0.46)), style: StrokeStyle(lineWidth: 11, lineJoin: .round))
            }
        }.allowsHitTesting(false).accessibilityHidden(true)
    }
}

/// Paint only the background, so the travelling topic is never clipped by the fold.
private struct FoldedPaper: View {
    let category: String
    let corner: CGFloat

    var body: some View {
        let shade = [Color.peach, .lavender, .mintPaper, .butter][CategoryArtwork.paperIndex(for: category)]
        Canvas { context, size in
            let w = size.width, h = size.height
            let c = min(corner, w / 4, h / 3)
            let r = c * 0.86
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
            context.stroke(flap, with: .color(Color.ink.opacity(0.06)), lineWidth: 1)
            context.stroke(sheet, with: .color(Color.ink.opacity(0.10)), lineWidth: 1.5)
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
    case duel, sofa, trophy

    private var image: UIImage? {
        switch self {
        case .duel: Artwork.duel
        case .sofa: Artwork.sofa
        case .trophy: Artwork.trophy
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
                    Image(systemName: "chevron.left").font(.gameLabel(18))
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
        .background { PaperBackground().ignoresSafeArea() }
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
            Text("Kunde inte hämta spelet").font(.headline)
            Button { Task { await action() } } label: { ActionLabel("Försök igen", "arrow.clockwise") }
        }.frame(maxWidth: .infinity).padding(Space.card)
    }
}

struct Owl: View {
    var body: some View {
        Image(uiImage: Artwork.owl ?? UIImage(systemName: "bird.fill")!)
            .resizable().scaledToFit().accessibilityHidden(true)
            .arrive()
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
                Image(systemName: value == .right ? "checkmark" : "xmark").font(.gameLabel(12))
            }
        }.frame(width: 22, height: 22)
            .accessibilityLabel(value == .right ? "Rätt" : value == .wrong ? "Fel" : "Inget svar")
    }
}

/// Render the shared vector artwork in its original colors at every screen size.
struct CategoryIcon: View {
    let category: String?
    var size: CGFloat = 40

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
