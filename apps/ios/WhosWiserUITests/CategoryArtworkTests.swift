import UIKit
import XCTest

final class CategoryArtworkTests: XCTestCase {
    func testEveryCollectibleHasArtworkAndAnAttainableMilestone() {
        for (category, threshold) in Collectibles.avatars {
            XCTAssertTrue(CategoryArtwork.categories.contains(category), category)
            XCTAssertGreaterThanOrEqual(threshold, 0)
        }
        XCTAssertEqual(Collectibles.level(9), 1)
        XCTAssertEqual(Collectibles.level(10), 2)
    }

    func testFinishedDailyAndOngoingQuizHaveSeparateDestinations() throws {
        let response = """
        {"answered":14,"correct":10,
          "daily":{"date":"2026-03-29","completed":true,
            "ticket":{"setId":"daily-2026-03-29","number":1,"category":null,"questionCount":10,"answered":10}},
          "best":{"setId":"daily-2026-03-29","category":null,"score":8,"timeMs":47105,"questionCount":10},
          "resume":{"setId":"space","number":5,"category":"Rymden","questionCount":10,"answered":4},
          "rivals":[{"id":"opponent","wins":2,"draws":1,"losses":0}]}
        """
        let progress = try JSONDecoder().decode(PlayerProgress.self, from: Data(response.utf8))
        XCTAssertEqual(progress.daily.detail, "Klar · Visa resultat")
        XCTAssertEqual(progress.best?.setId, progress.daily.ticket.setId)
        XCTAssertEqual(progress.resume?.setId, "space")
        XCTAssertEqual(progress.rivals.first?.wins, 2)
        XCTAssertEqual(Collectibles.level(progress.correct), 2)
    }

    func testDailyRolloverFollowsStockholmClockChanges() throws {
        let parser = ISO8601DateFormatter()
        let spring = try XCTUnwrap(parser.date(from: "2026-03-29T00:00:00+01:00"))
        let autumn = try XCTUnwrap(parser.date(from: "2026-10-25T00:00:00+02:00"))
        XCTAssertEqual(PlayerProgress.untilTomorrow(now: spring), 23 * 3600 + 1)
        XCTAssertEqual(PlayerProgress.untilTomorrow(now: autumn), 25 * 3600 + 1)
    }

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
