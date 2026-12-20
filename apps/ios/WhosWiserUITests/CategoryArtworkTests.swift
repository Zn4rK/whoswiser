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
        for topic in catalog.categories {
            XCTAssertEqual(CategoryArtwork.name(for: topic.sv), topic.id)
            XCTAssertEqual(CategoryArtwork.name(for: topic.id), topic.id)
        }
        for id in catalog.categories.map(\.id) + ["mixed", "unknown"] {
            let artwork = try XCTUnwrap(UIImage(named: id, in: bundle, compatibleWith: nil), id)
            XCTAssertEqual(artwork.size.width, artwork.size.height, id)
            XCTAssertGreaterThan(artwork.size.width, 0, id)
            XCTAssertNotEqual(artwork.renderingMode, .alwaysTemplate, id)
        }
    }

    func testLegacyAndMixedNames() {
        for (old, canonical) in [
            "Djur och natur": "djur", "Språk": "sprak-och-ord", "Konst och kultur": "konst-och-design",
            "Film och tv": "film", "Film & TV": "film", "Sport och spel": "sport", "Samhälle": "vardag-och-traditioner"
        ] {
            XCTAssertEqual(CategoryArtwork.name(for: old), canonical)
        }
        XCTAssertEqual(CategoryArtwork.name(for: "Blandat"), "mixed")
        XCTAssertEqual(CategoryArtwork.name(for: "mixed"), "mixed")
        XCTAssertEqual(CategoryArtwork.name(for: nil), "mixed")
        XCTAssertEqual(CategoryArtwork.name(for: "Nytt ämne"), "unknown")
        XCTAssertEqual(CategoryArtwork.name(for: "owl"), "unknown")
    }
}
