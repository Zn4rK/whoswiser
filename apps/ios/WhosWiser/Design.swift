import SwiftUI

/// Spacing follows the same rhythm as Android. Keep page, card and section
/// separate so one can change without altering the others.
enum Space {
    static let compact: CGFloat = 8
    static let item: CGFloat = 12
    static let row: CGFloat = 16
    static let page: CGFloat = 20
    static let card: CGFloat = 20
    static let section: CGFloat = 20
    static let bottom: CGFloat = 32
}

enum Layout {
    static let target: CGFloat = 44
    static let buttonRadius: CGFloat = 20
    static let cardRadius: CGFloat = 24
    static let pageLimit: CGFloat = 620
}

extension Color {
    init(rgb: Int) {
        self.init(red: Double(rgb >> 16) / 255, green: Double((rgb >> 8) & 255) / 255, blue: Double(rgb & 255) / 255)
    }
    static let ink = Color(rgb: 0x251948)
    static let paper = Color(rgb: 0xF3EFFF)
    static let violet = Color(rgb: 0x6340DF)
    static let sun = Color(rgb: 0xFFCF4A)
    static let sea = Color(rgb: 0x56E7BC)
    static let coral = Color(rgb: 0xFF9783)
    static let mist = Color(rgb: 0xE9E0FF)
    static let muted = Color(rgb: 0x625980)
    static let lagoon = Color(rgb: 0x89F2E0)
    static let butter = Color(rgb: 0xFFE599)

    var edgeColor: Color {
        switch self {
        case .white: Color(rgb: 0xDAD3F1)
        case .violet: Color(rgb: 0x4124A2)
        case .sun: Color(rgb: 0xE58A10)
        case .butter: Color(rgb: 0xEBB345)
        case .lagoon, .sea: Color(rgb: 0x30BAAB)
        case .coral: Color(rgb: 0xED575C)
        default: Color(rgb: 0xBCAFEE)
        }
    }
}

extension Font {
    static func rounded(_ size: CGFloat, _ weight: Font.Weight = .heavy) -> Font {
        .system(size: size, weight: weight, design: .rounded)
    }
}

extension View {
    func panel(_ color: Color = .white, radius: CGFloat = Layout.cardRadius, edge: CGFloat = 4) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        let fill = LinearGradient(
            colors: [.white.opacity(color == .violet ? 0.18 : 0.38), .clear],
            startPoint: .top, endPoint: .bottom)
        return background {
            shape.fill(color.edgeColor).offset(y: edge)
                .shadow(color: Color.ink.opacity(0.10), radius: 7, y: 4)
            shape.fill(color).overlay(shape.fill(fill))
                .overlay(shape.strokeBorder(.white.opacity(0.6), lineWidth: 3))
                .overlay(shape.strokeBorder(color.edgeColor.opacity(0.68), lineWidth: 1.15))
        }
    }

    func field() -> some View {
        font(.rounded(22, .bold)).padding(Space.row)
            .background(Color.paper, in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Color.violet.opacity(0.24), lineWidth: 1.5))
    }
}

// These files are shared with the Android and web clients, outside the asset catalog.
enum Artwork {
    static func image(_ name: String, ext: String = "png") -> UIImage? {
        Bundle.main.url(forResource: name, withExtension: ext).flatMap { UIImage(contentsOfFile: $0.path) }
    }
    static let sky = image("sky", ext: "jpg")
    static let owl = image("owl")
    static let google = image("google")
    static let logo = image("wordmark")
    static let duel = image("duel")
    static let sofa = image("sofa")
    static let trophy = image("trophy")
}

struct Sky: View {
    /// Omit the height for an edge-to-edge sky on the shared display.
    var height: CGFloat? = nil
    var veil: Double = 0

    var body: some View {
        Color.paper.overlay(alignment: .top) {
            GeometryReader { geo in
                let h = height ?? geo.size.height
                ZStack {
                    if let image = Artwork.sky {
                        landscape(image, width: geo.size.width, height: h)
                    }
                    Color.paper.opacity(veil)
                    if height != nil {
                        LinearGradient(stops: [
                            .init(color: .clear, location: 0.75),
                            .init(color: Color.paper, location: 1)
                        ], startPoint: .top, endPoint: .bottom)
                    }
                }
                .frame(width: geo.size.width, height: h)
            }.clipped()
        }
        .allowsHitTesting(false).accessibilityHidden(true)
    }

    /// Keep both islands visible in portrait by blending the empty center of the sky.
    @ViewBuilder private func landscape(_ image: UIImage, width: CGFloat, height: CGFloat) -> some View {
        let sky = Image(uiImage: image).resizable().scaledToFill()
        if width < height * 1.45 {
            sky.frame(width: width, height: height, alignment: .leading).clipped()
                .overlay {
                    sky.frame(width: width, height: height, alignment: .trailing).clipped()
                        .mask {
                            LinearGradient(colors: [.clear, .white],
                                           startPoint: UnitPoint(x: 0.43, y: 0.5),
                                           endPoint: UnitPoint(x: 0.57, y: 0.5))
                        }
                }
        } else {
            sky.frame(width: width, height: height).clipped()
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
                .shadow(color: Color.ink.opacity(0.14), radius: size / 17, y: size / 16)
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
                Circle().fill(color.edgeColor).offset(y: 2)
                Circle().fill(color.gradient)
                Text(["A", "B", "C", "D"][index]).foregroundStyle(Color.ink)
            }
        }
        .font(.rounded(size * 0.5, .black)).frame(width: size, height: size)
        .overlay(Circle().strokeBorder(.white.opacity(0.58), lineWidth: 1.5))
        .pop(on: mark)
    }
}

struct Press: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduced
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !reduced ? 0.965 : 1)
            .offset(y: configuration.isPressed && !reduced ? 3 : 0)
            .opacity(configuration.isPressed && reduced ? 0.75 : 1)
            .animation(reduced ? nil : .spring(duration: 0.18), value: configuration.isPressed)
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
        HStack(spacing: 10) {
            Text(title)
            Image(systemName: icon)
        }
        .font(.rounded(19)).frame(maxWidth: .infinity).padding(.vertical, Space.row)
        .foregroundStyle(color == .violet || color == .ink ? .white : Color.ink)
        .panel(color, radius: Layout.buttonRadius, edge: 5)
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
                    Image(systemName: "chevron.left").font(.rounded(18))
                        .frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22, edge: 3)
                }.accessibilityLabel("Tillbaka")
                Spacer()
                if let category {
                    QuestionCategory(category: category)
                } else {
                    HStack(spacing: 7) {
                        icon?.art(36)
                        Text(title).font(.rounded(21, .black))
                    }
                }
                Spacer()
                Color.clear.frame(width: Layout.target, height: Layout.target)
            }.padding(.horizontal, Space.page).padding(.vertical, Space.compact)
            ScrollView {
                VStack(alignment: .leading, spacing: Space.section, content: content)
                    .padding(.horizontal, Space.page).padding(.top, Space.row).padding(.bottom, Space.bottom)
                    .frame(maxWidth: Layout.pageLimit)
                    .frame(maxWidth: .infinity)
            }.scrollDismissesKeyboard(.immediately)
        }
        .foregroundStyle(Color.ink)
        .buttonStyle(Press())
        .background { Sky(height: 425, veil: 0.48).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
    }
}

struct QuestionCategory: View {
    let category: String
    var scale: CGFloat = 1

    var body: some View {
        HStack(spacing: 6 * scale) {
            CategoryGlyph(category: category, size: 20 * scale)
            Text(category).lineLimit(2).minimumScaleFactor(0.82)
                .multilineTextAlignment(.center).accessibilityIdentifier("room-category")
        }
        .font(.rounded(18 * scale)).foregroundStyle(Color.ink)
        .padding(.horizontal, 12 * scale).padding(.vertical, 6 * scale)
        .panel(CategoryTheme(category).color, radius: 38, edge: 2)
        .pop(on: category)
    }
}

struct RetryView: View {
    let action: () async -> Void
    var body: some View {
        VStack(spacing: 18) {
            Text("Kunde inte hämta spelet").font(.headline)
            Button { Task { await action() } } label: { Label("Försök igen", systemImage: "arrow.clockwise") }
        }.frame(maxWidth: .infinity).padding(25)
    }
}

struct Owl: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var floating = false
    var body: some View {
        Image(uiImage: Artwork.owl ?? UIImage(systemName: "bird.fill")!)
            .resizable().scaledToFit().accessibilityHidden(true)
            .shadow(color: Color.violet.opacity(0.22), radius: 7, y: 8)
            .rotationEffect(.degrees(reduceMotion ? 0 : floating ? 3 : -3))
            .offset(y: reduceMotion ? 0 : floating ? -4 : 2)
            .onChange(of: reduceMotion, initial: true) {
                if reduceMotion { floating = false }
                else {
                    withAnimation(.easeInOut(duration: 2).repeatForever(autoreverses: true)) { floating = true }
                }
            }
    }
}

struct Spark: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.midX, y: 0))
        for point in [CGPoint(x: rect.width, y: rect.midY), CGPoint(x: rect.midX, y: rect.height),
                      CGPoint(x: 0, y: rect.midY), CGPoint(x: rect.midX, y: 0)] {
            path.addQuadCurve(to: point, control: CGPoint(x: rect.midX, y: rect.midY))
        }
        return path
    }
}

struct Avatar: View {
    let name: String?
    var color: Color = .sun
    var size: CGFloat = 44
    var body: some View {
        Text(name.map { String($0.prefix(1)).uppercased() } ?? "?")
            .font(.rounded(size * 0.53, .black)).foregroundStyle(Color.ink)
            .frame(width: size, height: size)
            .background(color.gradient, in: Circle())
            .overlay(Circle().strokeBorder(.white.opacity(0.64), lineWidth: 1.5))
            .shadow(color: Color.ink.opacity(0.12), radius: 3, y: 2)
            .accessibilityHidden(true)
    }
}

struct MarkView: View {
    let value: Mark?
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 7).fill(value == .right ? Color.sea : value == .wrong ? Color.coral : Color.mist)
            if let value {
                Image(systemName: value == .right ? "checkmark" : "xmark").font(.rounded(12, .black))
            }
        }.frame(width: 22, height: 22)
            .accessibilityLabel(value == .right ? "Rätt" : value == .wrong ? "Fel" : "Inget svar")
    }
}

/// Keep the same symbols in the app, on the big screen and on guests' phones.
struct CategoryTheme {
    let glyph: String
    let color: Color

    init(_ category: String) {
        let style: (String, Color) = switch category {
        case "Geografi": ("🌍", .sea)
        case "Flaggor och huvudstäder": ("🚩", .mist)
        case "Historia": ("🏛️", .sun)
        case "Kungligheter och makthavare": ("👑", .mist)
        case "Vetenskap": ("🔬", .sea)
        case "Rymden": ("🚀", .mist)
        case "Teknik och uppfinningar": ("💡", .sea)
        case "Kropp och knopp": ("🧠", .mist)
        case "Djur": ("🐾", .sun)
        case "Natur och väder": ("🌤️", .sea)
        case "Språk och ord": ("💬", .mist)
        case "Litteratur": ("📚", .sea)
        case "Barn och unga": ("🧸", .sun)
        case "Konst och design": ("🎨", .mist)
        case "Mytologi och legender": ("🐉", .sun)
        case "Musik": ("🎵", .coral)
        case "Film": ("🎬", .sun)
        case "Tv-serier": ("📺", .mist)
        case "Sport": ("⚽", .coral)
        case "Spel": ("🎮", .sea)
        case "Mat och dryck": ("🍕", .mist)
        case "Företag och varumärken": ("💼", .sun)
        case "Vardag och traditioner": ("🎉", .mist)
        case "Fordon och resor": ("✈️", .sea)
        default: ("🎲", .sun)
        }
        (glyph, color) = style
    }
}

struct CategoryGlyph: View {
    let category: String
    var size: CGFloat = 22

    var body: some View {
        Text(CategoryTheme(category).glyph).font(.system(size: size))
            .fixedSize().accessibilityHidden(true)
    }
}

struct CategoryBadge: View {
    let category: String
    var size: CGFloat = 46

    var body: some View {
        let color = CategoryTheme(category).color
        let shape = RoundedRectangle(cornerRadius: size * 0.33, style: .continuous)
        CategoryGlyph(category: category, size: size * 0.59)
            .frame(width: size, height: size)
            .background(color.gradient, in: shape)
            .overlay(shape.strokeBorder(.white.opacity(0.42), lineWidth: 1.5))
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
                .shadow(color: Color.violet.opacity(0.23), radius: 5, y: 4)
                .accessibilityLabel(Settings.title)
                .accessibilityIdentifier("brand-title")
        } else {
            Text(Settings.title).font(.rounded(size, .black)).minimumScaleFactor(0.6)
        }
    }
}

struct Glint: View {
    let color: Color
    let width: CGFloat
    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        let star = Spark().fill(color).frame(width: width, height: width * 1.3)
            .allowsHitTesting(false).accessibilityHidden(true)
        if reduced {
            star
        } else {
            star.phaseAnimator([false, true]) { view, bright in
                view.scaleEffect(bright ? 1.14 : 1)
                    .rotationEffect(.degrees(bright ? 15 : 0))
            } animation: { _ in
                .easeInOut(duration: 1.2 + Double(width) / 40)
            }
        }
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
                CubicKeyframe(1.13, duration: 0.11)
                SpringKeyframe(1.0, duration: 0.24, spring: .bouncy)
            }
        }
    }
}

extension View {
    /// Apply to small details only so controls stay under the player's finger.
    func pop<Value: Equatable>(on value: Value) -> some View { modifier(Pop(trigger: value)) }

    func skyPanel(radius: CGFloat = 24) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        return background {
            Sky(veil: 0.26).clipShape(shape)
                .overlay(shape.strokeBorder(.white.opacity(0.8), lineWidth: 3))
        }.panel(.white, radius: radius, edge: 5)
    }
}

extension Color {
    static func option(_ index: Int) -> Color {
        [Color.sun, .sea, .coral, Color(rgb: 0xC3A2FF)][index]
    }
}

extension Room.Voting {
    var summaryWithIcons: String {
        if leaders.isEmpty { return "\(CategoryTheme("Blandat").glyph) Blandat" }
        return leaders.prefix(3).map {
            "\(CategoryTheme($0.category).glyph) \($0.category) (\($0.votes))"
        }.joined(separator: " · ")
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
            .shadow(color: Color.violet.opacity(0.14), radius: 8, y: 4)
            .contentShape(Rectangle())
            .accessibilityElement(children: .ignore)
            .accessibilityAddTraits(.isImage)
            .accessibilityLabel("QR-kod för rum \(code)")
            .accessibilityIdentifier("room-qr")
    }
}
