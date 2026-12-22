import { MIN_ATTEMPTS_FOR_SHARE, seedDifficulty, suspicions, type AdminQuestion, type Question, type QuestionStats, type ReportReason } from "@whoswiser/shared";

export interface ReportNote {
  reason: ReportReason;
  note: string;
  at: number;
  /** The language the player saw the question in. */
  language?: string;
}

/** A question's statistics as a reviewer sees them, key and all. */
export function toAdminQuestion(question: Question, stats: QuestionStats, notes: ReportNote[]): AdminQuestion {
  return {
    questionId: question.id,
    category: question.category,
    question: question.question,
    options: question.options.map((text, i) => ({ text, correct: i === question.answer, picks: stats.optionCounts[i] ?? 0 })),
    attempts: stats.attempts,
    correctShare: stats.attempts >= MIN_ATTEMPTS_FOR_SHARE ? stats.correct / stats.attempts : null,
    difficulty: Math.round(stats.b * 100) / 100,
    seedDifficulty: seedDifficulty(question.difficulty),
    reports: stats.reports,
    notes,
    quarantined: stats.quarantined,
    suspicious: suspicions(stats, question.answer),
  };
}

export const needsReview = (row: AdminQuestion) => row.quarantined || row.suspicious.length > 0 || Object.keys(row.reports).length > 0;
