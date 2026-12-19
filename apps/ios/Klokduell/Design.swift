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
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.965 : 1)
            .offset(y: configuration.isPressed ? 3 : 0)
            .animation(.spring(duration: 0.18), value: configuration.isPressed)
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
            Image(systemName: "sparkles").accessibilityHidden(true)
            Text(category).lineLimit(2).minimumScaleFactor(0.82)
                .multilineTextAlignment(.center).accessibilityIdentifier("room-category")
        }
        .font(.rounded(18 * scale)).foregroundStyle(Color.ink)
        .padding(.horizontal, 12 * scale).padding(.vertical, 6 * scale)
        .background(Color.sun, in: RoundedRectangle(cornerRadius: 16 * scale))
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
            .rotationEffect(.degrees(floating ? 3 : -3))
            .offset(y: floating ? -4 : 2)
            .onAppear {
                if !reduceMotion {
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

struct CategoryBadge: View {
    let category: String
    private var style: (String, Color) {
        switch category {
        case "Geografi": ("globe.europe.africa.fill", .sea)
        case "Flaggor och huvudstäder": ("flag.fill", .coral)
        case "Historia": ("building.columns.fill", .sun)
        case "Kungligheter och makthavare": ("crown.fill", .sun)
        case "Vetenskap": ("atom", .sea)
        case "Rymden": ("moon.stars.fill", .mist)
        case "Teknik och uppfinningar": ("lightbulb.fill", .sun)
        case "Kropp och knopp": ("heart.fill", .coral)
        case "Djur": ("pawprint.fill", .sun)
        case "Natur och väder": ("leaf.fill", .sea)
        case "Språk och ord": ("character.bubble.fill", .mist)
        case "Litteratur": ("book.fill", .sea)
        case "Barn och unga": ("teddybear.fill", .sun)
        case "Konst och design": ("paintpalette.fill", .coral)
        case "Mytologi och legender": ("wand.and.stars", .mist)
        case "Musik": ("music.note", .coral)
        case "Film": ("movieclapper.fill", .sun)
        case "Tv-serier": ("tv.fill", .mist)
        case "Sport": ("basketball.fill", .coral)
        case "Spel": ("gamecontroller.fill", .sea)
        case "Mat och dryck": ("fork.knife", .sun)
        case "Företag och varumärken": ("bag.fill", .mist)
        case "Vardag och traditioner": ("gift.fill", .coral)
        case "Fordon och resor": ("car.fill", .sea)
        default: ("shuffle", .sun)
        }
    }
    var body: some View {
        Image(systemName: style.0).font(.rounded(22, .bold)).frame(width: 46, height: 46)
            .background(style.1, in: RoundedRectangle(cornerRadius: 15))
            .accessibilityHidden(true)
    }
}
