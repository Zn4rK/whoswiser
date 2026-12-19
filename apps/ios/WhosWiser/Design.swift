import SwiftUI

extension Color {
    init(rgb: Int) {
        self.init(red: Double(rgb >> 16) / 255, green: Double((rgb >> 8) & 255) / 255, blue: Double(rgb & 255) / 255)
    }
    static let ink = Color(rgb: 0x211941)
    static let paper = Color(rgb: 0xFFF9EF)
    static let violet = Color(rgb: 0x6842ED)
    static let sun = Color(rgb: 0xFFCF4A)
    static let sea = Color(rgb: 0x52E2B4)
    static let coral = Color(rgb: 0xFF756B)
    static let mist = Color(rgb: 0xEEE8FF)
    static let muted = Color(rgb: 0x67617B)
}

extension Font {
    static func rounded(_ size: CGFloat, _ weight: Font.Weight = .heavy) -> Font {
        .system(size: size, weight: weight, design: .rounded)
    }
}

extension View {
    func panel(_ color: Color = .white, radius: CGFloat = 23, edge: CGFloat = 4) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        return background {
            shape.fill(color).overlay(shape.fill(Color.ink.opacity(color == .white ? 0.1 : 0.24))).offset(y: edge)
                .overlay(shape.fill(color))
                .overlay(shape.strokeBorder(Color.ink.opacity(0.08), lineWidth: 1.3))
        }
    }

    func field() -> some View {
        font(.rounded(22, .bold)).padding(18).panel(.white, radius: 20)
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Color.ink.opacity(0.16), lineWidth: 2))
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
        .font(.rounded(19)).frame(maxWidth: .infinity).padding(.vertical, 17)
        .foregroundStyle(color == .violet || color == .ink ? .white : Color.ink)
        .panel(color, radius: 20, edge: 5)
        .opacity(enabled ? 1 : 0.5)
    }
}

struct Page<Content: View>: View {
    let title: String
    var category: String? = nil
    var background: Color = .paper
    @ViewBuilder var content: () -> Content
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button { dismiss() } label: {
                    Image(systemName: "chevron.left").font(.rounded(18))
                        .frame(width: 44, height: 44).panel(.white, radius: 16, edge: 3)
                }.accessibilityLabel("Tillbaka")
                Spacer()
                if let category {
                    QuestionCategory(category: category)
                } else {
                    Text(title).font(.rounded(20))
                }
                Spacer()
                Color.clear.frame(width: 44, height: 44)
            }.padding(.horizontal, 22).padding(.vertical, 8)
            ScrollView {
                VStack(alignment: .leading, spacing: 18, content: content)
                    .padding(.horizontal, 22).padding(.top, 14).padding(.bottom, 30)
                    .frame(maxWidth: 620)
                    .frame(maxWidth: .infinity)
            }.scrollDismissesKeyboard(.immediately)
        }
        .foregroundStyle(Color.ink)
        .buttonStyle(Press())
        .background(background.ignoresSafeArea())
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
        .background(CategoryTheme(category).color, in: Capsule())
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
    // The shared brand image is a standalone resource outside the asset catalog.
    private static let artwork = Bundle.main.url(forResource: "owl", withExtension: "png")
        .flatMap { UIImage(contentsOfFile: $0.path) } ?? UIImage(systemName: "bird.fill")!
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var floating = false
    var body: some View {
        Image(uiImage: Self.artwork).resizable().scaledToFit().accessibilityHidden(true)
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
            .background(color, in: Circle())
            .overlay(Circle().strokeBorder(Color.ink.opacity(0.1), lineWidth: 2))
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
    private static let artwork = Bundle.main.url(forResource: "wordmark", withExtension: "png")
        .flatMap { UIImage(contentsOfFile: $0.path) }

    var body: some View {
        if let artwork = Self.artwork {
            Image(uiImage: artwork)
                .resizable().scaledToFit()
                .frame(maxWidth: size * 6.7, maxHeight: size * 1.21)
                .accessibilityLabel(Settings.title)
                .accessibilityIdentifier("brand-title")
        } else {
            Text(Settings.title).font(.rounded(size, .black)).minimumScaleFactor(0.6)
        }
    }
}

/// Concentric glows behind the mascot leave the left edge clear for text.
struct Spotlight: View {
    var body: some View {
        LinearGradient(colors: [Color(rgb: 0x4823C7), .violet, Color(rgb: 0x8756FF)],
                       startPoint: .bottomLeading, endPoint: .topTrailing)
            .overlay(alignment: .trailing) {
                ZStack {
                    ForEach(0..<3) { i in
                        Circle().fill(.white.opacity(0.09)).scaleEffect(0.7 + Double(i) * 0.4)
                    }
                }.aspectRatio(1, contentMode: .fit)
            }
            .clipped().allowsHitTesting(false).accessibilityHidden(true)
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

    func spotlight(radius: CGFloat = 24) -> some View {
        background { Spotlight().clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous)) }
            .panel(.violet, radius: radius, edge: 5)
    }
}

extension Color {
    static func option(_ index: Int) -> Color {
        [Color.sun, .sea, .coral, .mist][index]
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
