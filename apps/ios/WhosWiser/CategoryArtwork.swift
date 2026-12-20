import Foundation

/// Match the Swedish names and legacy aliases in packages/shared/src/categories.ts.
/// Only known identifiers may select an image from the app's asset catalogs.
enum CategoryArtwork {
    private static let taxonomy = [
        ("Geografi", "geografi"),
        ("Flaggor och huvudstäder", "flaggor-och-huvudstader"),
        ("Historia", "historia"),
        ("Kungligheter och makthavare", "kungligheter-och-makthavare"),
        ("Vetenskap", "vetenskap"),
        ("Rymden", "rymden"),
        ("Teknik och uppfinningar", "teknik-och-uppfinningar"),
        ("Kropp och knopp", "kropp-och-knopp"),
        ("Djur", "djur"),
        ("Natur och väder", "natur-och-vader"),
        ("Språk och ord", "sprak-och-ord"),
        ("Litteratur", "litteratur"),
        ("Barn och unga", "barn-och-unga"),
        ("Konst och design", "konst-och-design"),
        ("Mytologi och legender", "mytologi-och-legender"),
        ("Musik", "musik"),
        ("Film", "film"),
        ("Tv-serier", "tv-serier"),
        ("Sport", "sport"),
        ("Spel", "spel"),
        ("Mat och dryck", "mat-och-dryck"),
        ("Företag och varumärken", "foretag-och-varumarken"),
        ("Vardag och traditioner", "vardag-och-traditioner"),
        ("Fordon och resor", "fordon-och-resor"),
    ]
    private static let canonical = Dictionary(uniqueKeysWithValues: taxonomy)
    private static let aliases = [
        "Djur och natur": "djur",
        "Språk": "sprak-och-ord",
        "Konst och kultur": "konst-och-design",
        "Film och tv": "film",
        "Film & TV": "film",
        "Sport och spel": "sport",
        "Samhälle": "vardag-och-traditioner",
        "Blandat": "mixed",
    ]
    private static let ids = Set(canonical.values).union(["mixed"])

    /// Keep the original taxonomy order separate from the alphabetized picker.
    static func paperIndex(for category: String) -> Int {
        let id = name(for: category)
        return (taxonomy.firstIndex { $0.1 == id } ?? 1) % 4
    }

    /// Same initial order as the Swedish question bank. No network request or
    /// guessed availability is needed to show the first tappable shelves.
    static let categories = canonical.keys.sorted {
        $0.compare($1, locale: Locale(identifier: "sv_SE")) == .orderedAscending
    }

    static func orderedCategories(including server: [String]) -> [String] {
        var known = Set(categories)
        return categories + server.filter { known.insert($0).inserted }
    }

    /// An absent category is the mixed pool. A new, unrecognized category has its own fallback.
    static func name(for category: String?) -> String {
        guard let category else { return "mixed" }
        return canonical[category] ?? aliases[category] ?? (ids.contains(category) ? category : "unknown")
    }
}
