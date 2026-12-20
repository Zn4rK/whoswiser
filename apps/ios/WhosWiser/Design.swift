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
    static let ink = Color(rgb: 0x251948)
    static let paper = Color(rgb: 0xF7F6FD)
    static let violet = Color(rgb: 0x6340DF)
    static let sun = Color(rgb: 0xFFD566)
    static let sea = Color(rgb: 0x7AE9C2)
    static let coral = Color(rgb: 0xFFAB9E)
    static let mist = Color(rgb: 0xEFEBFF)
    static let muted = Color(rgb: 0x625980)
    static let lagoon = Color(rgb: 0xABF1E1)
    static let butter = Color(rgb: 0xFFEAB3)

    static let outline = ink.opacity(0.09)
}

extension Font {
    /// Named instances of the shared Nunito variable font, from body copy to display.
    static func rounded(_ size: CGFloat, _ weight: Font.Weight = .bold) -> Font {
        let face = switch weight {
        case .medium: "Nunito-Medium"
        case .semibold: "Nunito-SemiBold"
        case .bold: "Nunito-Bold"
        case .heavy: "Nunito-ExtraBold"
        case .black: "Nunito-Black"
        default: "Nunito-Regular"
        }
        return .custom(face, fixedSize: size)
    }

    static let pageHeading = Font.rounded(30, .heavy)
    static let sectionHeading = Font.rounded(22, .heavy)
    static let gameBody = Font.rounded(17, .medium)
    static let gameCaption = Font.rounded(15, .semibold)
}

extension View {
    func panel(_ color: Color = .white, radius: CGFloat = Layout.cardRadius) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        return background(color, in: shape)
            .overlay(shape.strokeBorder(Color.outline, lineWidth: 1).allowsHitTesting(false))
            .contentShape(shape)
    }

    func field() -> some View {
        font(.rounded(20, .semibold)).padding(Space.row)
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
        .font(.rounded(size * 0.5, .heavy)).frame(width: size, height: size)
        .pop(on: mark)
    }
}

struct Press: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduced
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed && !reduced ? 0.982 : 1)
            .opacity(configuration.isPressed ? 0.82 : 1)
            .animation(reduced ? nil : .smooth(duration: 0.16), value: configuration.isPressed)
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
        .font(.rounded(18, .heavy)).padding(.horizontal, Space.row).padding(.vertical, Space.row)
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
                    Image(systemName: "chevron.left").font(.rounded(18))
                        .frame(width: Layout.target, height: Layout.target).panel(.white, radius: 22)
                }.accessibilityLabel("Tillbaka")
                Spacer()
                if let category {
                    QuestionCategory(category: category)
                } else {
                    HStack(spacing: Space.compact) {
                        icon?.art(32)
                        Text(title).font(.sectionHeading)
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
        .background { Sky(height: 355, veil: 0.69).ignoresSafeArea() }
        .toolbar(.hidden, for: .navigationBar)
    }
}

struct QuestionCategory: View {
    let category: String
    var scale: CGFloat = 1

    var body: some View {
        HStack(spacing: Space.compact * scale) {
            CategoryGlyph(category: category, size: 18 * scale)
            Text(category).lineLimit(2).minimumScaleFactor(0.82)
                .multilineTextAlignment(.center).accessibilityIdentifier("room-category")
        }
        .font(.rounded(17 * scale)).foregroundStyle(Color.ink)
        .padding(.horizontal, Space.row * scale).padding(.vertical, Space.compact * scale)
        .panel(CategoryTheme(category).color, radius: 38)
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
            .font(.rounded(size * 0.53, .heavy)).foregroundStyle(Color.ink)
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
                Image(systemName: value == .right ? "checkmark" : "xmark").font(.rounded(12, .heavy))
            }
        }.frame(width: 22, height: 22)
            .accessibilityLabel(value == .right ? "Rätt" : value == .wrong ? "Fel" : "Inget svar")
    }
}

/// Native symbols share a consistent stroke and a soft, color-coded background.
struct CategoryTheme {
    let symbol: String
    let color: Color

    init(_ category: String) {
        let style: (String, Color) = switch category {
        case "Geografi": ("globe.europe.africa", .lagoon)
        case "Flaggor och huvudstäder": ("flag", .mist)
        case "Historia": ("building.columns", .butter)
        case "Kungligheter och makthavare": ("crown", .mist)
        case "Vetenskap": ("atom", .lagoon)
        case "Rymden": ("moon.stars", .mist)
        case "Teknik och uppfinningar": ("lightbulb", .lagoon)
        case "Kropp och knopp": ("brain.head.profile", .mist)
        case "Djur": ("pawprint", .butter)
        case "Natur och väder": ("cloud.sun", .lagoon)
        case "Språk och ord": ("text.bubble", .mist)
        case "Litteratur": ("book", .lagoon)
        case "Barn och unga": ("teddybear", .butter)
        case "Konst och design": ("paintpalette", .mist)
        case "Mytologi och legender": ("wand.and.stars", .butter)
        case "Musik": ("music.note", .coral)
        case "Film": ("film", .butter)
        case "Tv-serier": ("tv", .mist)
        case "Sport": ("soccerball", .coral)
        case "Spel": ("gamecontroller", .lagoon)
        case "Mat och dryck": ("fork.knife", .mist)
        case "Företag och varumärken": ("briefcase", .butter)
        case "Vardag och traditioner": ("party.popper", .mist)
        case "Fordon och resor": ("airplane", .lagoon)
        default: ("shuffle", .butter)
        }
        (symbol, color) = style
    }
}

struct CategoryGlyph: View {
    let category: String
    var size: CGFloat = 22

    var body: some View {
        Image(systemName: CategoryTheme(category).symbol)
            .resizable().scaledToFit().fontWeight(.semibold)
            .frame(width: size, height: size)
            .foregroundStyle(Color.ink).accessibilityHidden(true)
    }
}

struct CategoryBadge: View {
    let category: String
    var size: CGFloat = 46

    var body: some View {
        let color = CategoryTheme(category).color
        let shape = RoundedRectangle(cornerRadius: size * 0.33, style: .continuous)
        CategoryGlyph(category: category, size: size * 0.52)
            .frame(width: size, height: size)
            .background(color, in: shape)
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
            Text(Settings.title).font(.rounded(size, .heavy)).minimumScaleFactor(0.6)
        }
    }
}

struct Glint: View {
    let color: Color
    let width: CGFloat

    var body: some View {
        Spark().fill(color).frame(width: width, height: width * 1.3)
            .allowsHitTesting(false).accessibilityHidden(true)
            .arrive(delay: 0.08)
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

    func skyPanel(radius: CGFloat = Layout.cardRadius) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        return background {
            Sky(veil: 0.54).clipShape(shape)
                .overlay(shape.strokeBorder(Color.outline, lineWidth: 1))
        }
    }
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
