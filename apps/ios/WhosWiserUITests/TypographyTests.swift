import CoreText
import UIKit
import XCTest

final class TypographyTests: XCTestCase {
    func testBundledFontProvidesEveryReadingWeight() throws {
        // The UI test runner is a separate process and does not read the app's UIAppFonts.
        let bundle = Bundle(for: Self.self)
        let url = try XCTUnwrap(bundle.url(forResource: "familjen_grotesk", withExtension: "ttf"))
        if UIFont(name: "FamiljenGrotesk-Regular", size: 17) == nil {
            XCTAssertTrue(CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil))
        }

        let roles: [(ReadingType, Int)] = [
            (.body, 400), (.answer, 500), (.label, 500), (.question, 625), (.heading, 700)
        ]
        for (role, expected) in roles {
            let font = role.font(18)
            XCTAssertEqual(font.familyName, "Familjen Grotesk")
            XCTAssertEqual(font.pointSize, 18)
            let axes = CTFontCopyVariation(font) as? [NSNumber: NSNumber]
            // Core Text can omit the default axis position.
            XCTAssertEqual(axes?[0x77676874]?.intValue ?? 400, expected)
        }
        XCTAssertEqual(TopicType.category(15), ReadingType.label.font(15))
    }
}
