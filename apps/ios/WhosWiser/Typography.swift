import CoreText
import SwiftUI

/// Reuse the variable font's five weights at any size, including while mirroring.
/// A custom axis value keeps the question and answer between the named faces.
struct ReadingType {
    static let body = ReadingType(400)
    static let answer = ReadingType(450)
    static let label = ReadingType(500)
    static let question = ReadingType(550)
    static let heading = ReadingType(600)

    private let descriptor: CTFontDescriptor

    private init(_ weight: CGFloat) {
        let base = CTFontDescriptorCreateWithNameAndSize("FamiljenGrotesk-Regular" as CFString, 0)
        let axis = NSNumber(value: 0x77676874) // OpenType 'wght'
        descriptor = CTFontDescriptorCreateCopyWithVariation(base, axis, weight)
    }

    func font(_ size: CGFloat) -> UIFont {
        CTFontCreateWithFontDescriptor(descriptor, size, nil) as UIFont
    }
}

extension Font {
    static let pageHeading = Font.heading(26)
    static let sectionHeading = Font.heading(20)
    static let topBarTitle = Font.heading(19)
    static let primaryAction = Font.heading(17)
    static let gameBody = Font.gameText(17)
    static let gameCaption = Font.gameText(15)

    static func heading(_ size: CGFloat) -> Font { Font(ReadingType.heading.font(size)) }
    static func gameLabel(_ size: CGFloat) -> Font { Font(ReadingType.label.font(size)) }
    static func gameText(_ size: CGFloat) -> Font { Font(ReadingType.body.font(size)) }
    static func questionText(_ size: CGFloat) -> Font { Font(ReadingType.question.font(size)) }
    static func answerText(_ size: CGFloat) -> Font { Font(ReadingType.answer.font(size)) }

    static func welcomeHeadline(_ size: CGFloat) -> Font { .custom("Nunito-ExtraBold", fixedSize: size) }
    static func scoreNumber(_ size: CGFloat) -> Font { .custom("Nunito-Bold", fixedSize: size) }
}

/// Measure and draw the travelling heading with the same font instances.
enum TopicType {
    static func title(_ size: CGFloat) -> UIFont {
        UIFont(name: "Nunito-Bold", size: size) ?? .systemFont(ofSize: size, weight: .semibold)
    }

    static func category(_ size: CGFloat) -> UIFont { ReadingType.label.font(size) }
}
