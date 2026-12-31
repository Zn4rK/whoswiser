import { MIXED_CATEGORY, shuffled, yearQuizTitle, type FixedQuiz, type Language, type SavedQuiz } from "@whoswiser/shared";
import year from "./year-2026.json";

// A single draw and answer order for all screens. Older hosts expect 20
// questions when they select the year without an explicit count.
export function prepareQuiz(input: SavedQuiz | "2026", language: Language, count = 20, yearSeen: number[] = []): FixedQuiz {
  if (input === "2026") {
    const topic = yearQuizTitle(language);
    const other = language === "en" ? "sv" : "en";
    // Exhaust unseen questions first. At a cycle boundary, fill only from
    // the previously played set so even a 50-question round has no repeats.
    const seen = new Set(yearSeen);
    const pool = shuffled([...year.keys()], Math.random);
    const draw = [...pool.filter(i => !seen.has(i)), ...pool.filter(i => seen.has(i)).sort((a, b) => yearSeen.lastIndexOf(a) - yearSeen.lastIndexOf(b))].slice(0, count);
    return {
      quiz: { kind: "2026", id: input, title: topic },
      questions: draw.map(yearIndex => {
        const item = year[yearIndex]!;
        const order = shuffled([0, 1, 2, 3], Math.random);
        const text = item[language];
        const alt = item[other];
        return {
          yearIndex, category: item.category, topic, question: text.text, options: order.map(i => text.choices[i]!),
          answer: order.indexOf(item.correct),
          details: {
            explanation: text.explanation, difficulty: null, source: { title: item.sourceTitle, url: item.source },
          },
          translation: { question: alt.text, options: order.map(i => alt.choices[i]!), explanation: alt.explanation },
        };
      }),
    };
  }
  return {
    quiz: { kind: "custom", id: input.id, title: input.title },
    questions: input.questions.map(item => {
      const order = shuffled([0, 1, 2, 3], Math.random);
      return {
        category: MIXED_CATEGORY, topic: input.title, question: item.text,
        options: order.map(i => item.choices[i]!), answer: order.indexOf(item.correct),
        details: { explanation: item.explanation || null, source: null, difficulty: null },
      };
    }),
  };
}
