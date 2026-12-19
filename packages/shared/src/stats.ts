/**
 * Global statistics for one question: how often it is answered right, which
 * options are picked, who gets it wrong, and how often it is reported.
 * Pure functions; the Worker's StatsDO persists the documents.
 */
import type { QuestionStatsView, ReportReason } from "./contract";
import type { Question } from "./questions";
import { difficultyLabel, seedDifficulty, updateRatings } from "./rating";

/** Below this the share of right answers is noise and is not shown to players. */
export const MIN_ATTEMPTS_FOR_SHARE = 20;
/** Quarantine: at least this many open reports … */
export const QUARANTINE_MIN_REPORTS = 3;
/** … that are also at least this share of all attempts. */
export const QUARANTINE_REPORT_SHARE = 0.05;
/** Suspicion checks need this many right and wrong answers each, or strong-player answers. */
export const SUSPICION_MIN_SAMPLES = 15;
/** How much higher the mean skill of wrong answerers must be than that of right answerers. */
export const INVERTED_SKILL_MARGIN = 0.2;

export type Suspicion = "inverted_skill" | "popular_distractor";

export interface QuestionStats {
  attempts: number;
  correct: number;
  /** Picks per original option index. Timeouts are attempts without a pick. */
  optionCounts: number[];
  totalMs: number;
  /** Calibrated difficulty. */
  b: number;
  /** Sums of the answerers' skill, to compare who gets it right with who gets it wrong. */
  thetaRightSum: number;
  thetaWrongSum: number;
  /** The same option counts for players whose skill is above average (θ > 0). */
  strongAttempts: number;
  strongOptionCounts: number[];
  reports: Partial<Record<ReportReason, number>>;
  /** Reports already handled by a reviewer; only newer ones count towards quarantine. */
  reviewedReports: number;
  quarantined: boolean;
}

export interface AnswerSample {
  /** Original option index, or null on a timeout. */
  choice: number | null;
  correct: boolean;
  ms: number;
  /** The player's skill in the category before this answer. */
  theta: number;
}

export const newQuestionStats = (question: Question): QuestionStats => ({
  attempts: 0,
  correct: 0,
  optionCounts: [0, 0, 0, 0],
  totalMs: 0,
  b: seedDifficulty(question.difficulty),
  thetaRightSum: 0,
  thetaWrongSum: 0,
  strongAttempts: 0,
  strongOptionCounts: [0, 0, 0, 0],
  reports: {},
  reviewedReports: 0,
  quarantined: false,
});

/** Adds one answer and recalibrates b. Returns the b the player was measured against. */
export function recordAnswer(stats: QuestionStats, sample: AnswerSample): number {
  const before = stats.b;
  // Only the question's side of the update is applied here; the player's side lives with the player.
  stats.b = updateRatings(sample.theta, before, sample.correct, 0, stats.attempts).b;
  stats.attempts++;
  stats.totalMs += sample.ms;
  if (sample.correct) {
    stats.correct++;
    stats.thetaRightSum += sample.theta;
  } else stats.thetaWrongSum += sample.theta;
  if (sample.choice !== null) stats.optionCounts[sample.choice]!++;
  if (sample.theta > 0) {
    stats.strongAttempts++;
    if (sample.choice !== null) stats.strongOptionCounts[sample.choice]!++;
  }
  return before;
}

export const reportCount = (stats: QuestionStats) => Object.values(stats.reports).reduce((sum, n) => sum + (n ?? 0), 0);

/** Adds a report and quarantines the question when the open reports cross both thresholds. */
export function recordReport(stats: QuestionStats, reason: ReportReason): void {
  stats.reports[reason] = (stats.reports[reason] ?? 0) + 1;
  const open = reportCount(stats) - stats.reviewedReports;
  if (open >= QUARANTINE_MIN_REPORTS && open >= QUARANTINE_REPORT_SHARE * stats.attempts) stats.quarantined = true;
}

/** A reviewer has looked at it: back in rotation, and the reports so far no longer count. */
export function clearQuarantine(stats: QuestionStats): void {
  stats.quarantined = false;
  stats.reviewedReports = reportCount(stats);
}

/**
 * Signs that the key or the wording is wrong, independent of reports:
 *  - inverted_skill: the players who miss it are clearly stronger than those who get it.
 *  - popular_distractor: above-average players pick one wrong option more often than the key.
 */
export function suspicions(stats: QuestionStats, answer: number): Suspicion[] {
  const found: Suspicion[] = [];
  const wrong = stats.attempts - stats.correct;
  if (stats.correct >= SUSPICION_MIN_SAMPLES && wrong >= SUSPICION_MIN_SAMPLES) {
    const gap = stats.thetaWrongSum / wrong - stats.thetaRightSum / stats.correct;
    if (gap > INVERTED_SKILL_MARGIN) found.push("inverted_skill");
  }
  if (stats.strongAttempts >= SUSPICION_MIN_SAMPLES) {
    const key = stats.strongOptionCounts[answer] ?? 0;
    if (stats.strongOptionCounts.some((picks, option) => option !== answer && picks > key)) found.push("popular_distractor");
  }
  return found;
}

export const toStatsView = (stats: QuestionStats, simulated: boolean): QuestionStatsView => ({
  attempts: stats.attempts,
  correctShare: stats.attempts >= MIN_ATTEMPTS_FOR_SHARE ? stats.correct / stats.attempts : null,
  difficulty: difficultyLabel(stats.b),
  simulated,
});
