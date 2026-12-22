import UIKit
import XCTest

final class CategoryArtworkTests: XCTestCase {
    func testLanguageResourcesHaveTheSameKeysAndPlaceholders() throws {
        let bundle = Bundle(for: Self.self)
        func strings(_ language: String) throws -> [String: String] {
            let url = try XCTUnwrap(bundle.url(forResource: "Localizable", withExtension: "strings",
                                               subdirectory: nil, localization: language))
            let data = try Data(contentsOf: url)
            return try PropertyListDecoder().decode([String: String].self, from: data)
        }
        let sv = try strings("sv"), en = try strings("en")
        XCTAssertEqual(Set(sv.keys), Set(en.keys))
        XCTAssertEqual(en["category.mixed"], "Mixed")
        XCTAssertEqual(en["Fråga %lld av %lld"], "Question %lld of %lld")
        let pattern = try Regex("%(?:@|lld|ld|d|%)")
        for key in sv.keys {
            let source = try XCTUnwrap(sv[key])
            let translated = try XCTUnwrap(en[key])
            XCTAssertFalse(translated.isEmpty)
            XCTAssertEqual(source.matches(of: pattern).map { String($0.0) },
                           translated.matches(of: pattern).map { String($0.0) }, key)
        }
    }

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
            struct Topic: Decodable { let id, sv, en: String }
            let categories: [Topic]
        }

        let bundle = Bundle(for: Self.self)
        let url = try XCTUnwrap(bundle.url(forResource: "taxonomy", withExtension: "json"))
        let catalog = try JSONDecoder().decode(Taxonomy.self, from: Data(contentsOf: url))
        XCTAssertFalse(catalog.categories.isEmpty)
        let expected = catalog.categories.map(\.sv).sorted(by: CategoryArtwork.precedes)
        XCTAssertEqual(CategoryArtwork.categories, expected, "The instant picker must omit aliases and Blandat.")
        for (index, topic) in catalog.categories.enumerated() {
            XCTAssertEqual(CategoryArtwork.label(for: topic.sv, language: .en), topic.en)
            XCTAssertEqual(CategoryArtwork.label(for: topic.id, language: .sv), topic.sv)
            XCTAssertEqual(CategoryArtwork.name(for: topic.sv), topic.id)
            XCTAssertEqual(CategoryArtwork.name(for: topic.id), topic.id)
            XCTAssertEqual(CategoryArtwork.paperIndex(for: topic.sv), index % 4)
            XCTAssertEqual(CategoryArtwork.paperIndex(for: topic.id), index % 4)
        }
        var posters = Set<Data>()
        for id in catalog.categories.map(\.id) + ["mixed", "unknown"] {
            let artwork = try XCTUnwrap(UIImage(named: id, in: bundle, compatibleWith: nil), id)
            let image = try XCTUnwrap(artwork.cgImage, id)
            XCTAssertEqual(image.width, 192, id)
            XCTAssertEqual(image.height, 192, id)
            XCTAssertTrue([CGImageAlphaInfo.premultipliedFirst, .premultipliedLast, .first, .last].contains(image.alphaInfo), id)
            XCTAssertNotEqual(artwork.renderingMode, .alwaysTemplate, id)
            let pixels = try XCTUnwrap(artwork.pngData(), id)
            XCTAssertTrue(posters.insert(pixels).inserted, "Duplicate category poster for " + id)
        }
    }

    func testEveryTopicAndInvitationHasAnAnimatedModel() throws {
        let bundle = Bundle(for: Self.self)
        func check(_ name: String, subdirectory: String? = nil) throws {
            let url = try XCTUnwrap(bundle.url(forResource: name, withExtension: "bin", subdirectory: subdirectory), name)
            let data = try Data(contentsOf: url)
            guard data.count >= 32 else { return XCTFail("Missing header in " + name) }
            let header = data.withUnsafeBytes { Array($0.bindMemory(to: UInt32.self).prefix(8)).map(Int.init) }
            XCTAssertEqual(header[0], 0x314c574f, name)
            XCTAssertTrue((1...65535).contains(header[1]), name)
            XCTAssertGreaterThan(header[2], 0, name)
            XCTAssertEqual(header[2], header[3], name)
            XCTAssertEqual(header[3], header[4], name)
            XCTAssertTrue((1...16).contains(header[5]), name)
            XCTAssertEqual(header[6], 36, name)
            XCTAssertEqual(header[7], 36, name)
            let matrices = (32 + 48 * header[1] + 2 * header[4] + 3) & ~3
            let poseSize = header[5] * 64
            guard data.count == matrices + 36 * poseSize else { return XCTFail("Invalid pose data for " + name) }
            // The bundled poster and live animation hand off at the same pose.
            XCTAssertEqual(data[matrices..<(matrices + poseSize)], data.suffix(poseSize), name)
        }
        try check("friends")
        try check("code")
        for topic in CategoryArtwork.categories + ["Blandat", "Okänt ämne"] {
            try check(CategoryArtwork.name(for: topic), subdirectory: "topics")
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
