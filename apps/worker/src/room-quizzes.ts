import { MIXED_CATEGORY, shuffled, yearQuizTitle, type FixedQuiz, type Language, type SavedQuiz } from "@whoswiser/shared";
import year from "./year-2026.json";

// Keep the author's sequence. Shuffle each set of answers once for every
// screen and language, including guests who join after the selection.
export function prepareQuiz(input: SavedQuiz | "2026", language: Language): FixedQuiz {
  if (input === "2026") {
    const topic = yearQuizTitle(language);
    const other = language === "en" ? "sv" : "en";
    return {
      quiz: { kind: "2026", id: input, title: topic },
      questions: year.map(item => {
        const order = shuffled([0, 1, 2, 3], Math.random);
        const text = item[language];
        const alt = item[other];
        return {
          category: item.category, topic, question: text.text, options: order.map(i => text.choices[i]!),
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
