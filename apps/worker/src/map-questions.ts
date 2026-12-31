import { mapPoint, mapTopic, shuffled, type Language, type Room } from "@whoswiser/shared";
import sweden from "./map-sweden.json";
import world from "./map-world.json";

const places = [
  ...sweden.map(place => ({ ...place, region: "se" as const })),
  ...world.map(place => ({ ...place, region: "world" as const })),
];

// Prefer unseen landmarks worldwide, alternating regions while both still have fresh places.
export function drawMaps(language: Language, history: string[], count: number): Room["questions"] {
  const recent = new Map(history.map((id, i) => [id, i]));
  const pool = shuffled(places, Math.random).sort((a, b) => (recent.get(a.source) ?? -1) - (recent.get(b.source) ?? -1));
  const result: Room["questions"] = [];
  while (result.length < count && pool.length) {
    const previous = result.at(-1)?.map?.region;
    const i = pool.findIndex(p => p.region !== previous && !recent.has(p.source));
    const place = pool.splice(Math.max(0, i), 1)[0]!;
    const text = place[language], alt = place[language === "sv" ? "en" : "sv"];
    result.push({
      category: "Geografi", topic: mapTopic(place.region, language), question: text.question, options: [], answer: -1,
      map: { ...mapPoint(place.lat, place.lon), region: place.region, key: place.source, sv: place.sv.name, en: place.en.name },
      details: { explanation: text.fact, source: { title: "Wikipedia", url: place.source }, difficulty: null },
      translation: { question: alt.question, options: [], explanation: alt.fact },
    });
  }
  return result;
}
