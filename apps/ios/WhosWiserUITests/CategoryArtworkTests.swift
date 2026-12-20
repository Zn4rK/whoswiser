import UIKit
import XCTest

final class CategoryArtworkTests: XCTestCase {
    func testEveryCategoryLoadsFromTheCompiledCatalog() throws {
        struct Taxonomy: Decodable {
            struct Topic: Decodable { let id, sv: String }
            let categories: [Topic]
        }

        let bundle = Bundle(for: Self.self)
        let url = try XCTUnwrap(bundle.url(forResource: "taxonomy", withExtension: "json"))
        let catalog = try JSONDecoder().decode(Taxonomy.self, from: Data(contentsOf: url))
        XCTAssertFalse(catalog.categories.isEmpty)
        let expected = catalog.categories.map(\.sv).sorted {
            $0.compare($1, locale: Locale(identifier: "sv_SE")) == .orderedAscending
        }
        XCTAssertEqual(CategoryArtwork.categories, expected, "The instant picker must omit aliases and Blandat.")
        for (index, topic) in catalog.categories.enumerated() {
            XCTAssertEqual(CategoryArtwork.name(for: topic.sv), topic.id)
            XCTAssertEqual(CategoryArtwork.name(for: topic.id), topic.id)
            XCTAssertEqual(CategoryArtwork.paperIndex(for: topic.sv), index % 4)
            XCTAssertEqual(CategoryArtwork.paperIndex(for: topic.id), index % 4)
        }
        for id in catalog.categories.map(\.id) + ["mixed", "unknown"] {
            let artwork = try XCTUnwrap(UIImage(named: id, in: bundle, compatibleWith: nil), id)
            XCTAssertEqual(artwork.size.width, artwork.size.height, id)
            XCTAssertGreaterThan(artwork.size.width, 0, id)
            XCTAssertNotEqual(artwork.renderingMode, .alwaysTemplate, id)
        }
    }

    func testServerExtrasLeaveAllBundledRowsInPlace() {
        let bundled = CategoryArtwork.categories
        XCTAssertEqual(CategoryArtwork.orderedCategories(including: []), bundled)
        let updates = ["Sport", "Nytt ämne", "Historia", "Nytt ämne", "Ytterligare ett"]
        XCTAssertEqual(CategoryArtwork.orderedCategories(including: updates), bundled + ["Nytt ämne", "Ytterligare ett"])
    }

    func testLegacyAndMixedNames() {
        for (old, canonical) in [
            "Djur och natur": "djur", "Språk": "sprak-och-ord", "Konst och kultur": "konst-och-design",
            "Film och tv": "film", "Film & TV": "film", "Sport och spel": "sport", "Samhälle": "vardag-och-traditioner"
        ] {
            XCTAssertEqual(CategoryArtwork.name(for: old), canonical)
            XCTAssertEqual(CategoryArtwork.paperIndex(for: old), CategoryArtwork.paperIndex(for: canonical))
        }
        XCTAssertEqual(CategoryArtwork.name(for: "Blandat"), "mixed")
        XCTAssertEqual(CategoryArtwork.name(for: "mixed"), "mixed")
        XCTAssertEqual(CategoryArtwork.name(for: nil), "mixed")
        XCTAssertEqual(CategoryArtwork.name(for: "Nytt ämne"), "unknown")
        XCTAssertEqual(CategoryArtwork.name(for: "owl"), "unknown")
    }
}
