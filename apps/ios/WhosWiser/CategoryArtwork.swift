/// Match the Swedish names and legacy aliases in packages/shared/src/categories.ts.
/// Only known identifiers may select an image from the app's asset catalogs.
enum CategoryArtwork {
    private static let names = [
        "Geografi": "geografi",
        "Flaggor och huvudstäder": "flaggor-och-huvudstader",
        "Historia": "historia",
        "Kungligheter och makthavare": "kungligheter-och-makthavare",
        "Vetenskap": "vetenskap",
        "Rymden": "rymden",
        "Teknik och uppfinningar": "teknik-och-uppfinningar",
        "Kropp och knopp": "kropp-och-knopp",
        "Djur": "djur",
        "Natur och väder": "natur-och-vader",
        "Språk och ord": "sprak-och-ord",
        "Litteratur": "litteratur",
        "Barn och unga": "barn-och-unga",
        "Konst och design": "konst-och-design",
        "Mytologi och legender": "mytologi-och-legender",
        "Musik": "musik",
        "Film": "film",
        "Tv-serier": "tv-serier",
        "Sport": "sport",
        "Spel": "spel",
        "Mat och dryck": "mat-och-dryck",
        "Företag och varumärken": "foretag-och-varumarken",
        "Vardag och traditioner": "vardag-och-traditioner",
        "Fordon och resor": "fordon-och-resor",
        "Djur och natur": "djur",
        "Språk": "sprak-och-ord",
        "Konst och kultur": "konst-och-design",
        "Film och tv": "film",
        "Film & TV": "film",
        "Sport och spel": "sport",
        "Samhälle": "vardag-och-traditioner",
        "Blandat": "mixed",
    ]
    private static let ids = Set(names.values)

    /// An absent category is the mixed pool. A new, unrecognized category has its own fallback.
    static func name(for category: String?) -> String {
        guard let category else { return "mixed" }
        return names[category] ?? (ids.contains(category) ? category : "unknown")
    }
}
