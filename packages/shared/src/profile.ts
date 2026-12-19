/** A player's record per category: the numbers behind "Din profil". Pure, shared by UserDO and LocalBackend. */
import { canonicalCategory } from "./categories";
import type { ProfileView } from "./contract";
import { skillBar, skillLevel, updateRatings } from "./rating";

export interface SkillRow {
  category: string;
  theta: number;
  answers: number;
  correct: number;
  totalMs: number;
}

export interface ScopeTally {
  local: { answered: number; correct: number };
  global: { answered: number; correct: number };
}

/** A category needs this many answers before it can be called strongest or weakest, or be compared. Low on purpose: a profile should come alive in the first session. */
export const MIN_ANSWERS_TO_RANK = 3;

export const newSkillRow = (category: string): SkillRow => ({ category, theta: 0, answers: 0, correct: 0, totalMs: 0 });

/** Applies one answer against a question of difficulty `b`. */
export function applyAnswer(row: SkillRow, correct: boolean, ms: number, b: number): void {
  row.theta = updateRatings(row.theta, b, correct, row.answers, 0).theta;
  row.answers++;
  row.totalMs += ms;
  if (correct) row.correct++;
}

/** Rows saved under an older category name count towards the category that replaced it. */
function foldLegacy(rows: readonly SkillRow[]): Map<string, SkillRow> {
  const folded = new Map<string, SkillRow>();
  for (const row of rows) {
    const category = canonicalCategory(row.category);
    const known = folded.get(category);
    const answers = (known?.answers ?? 0) + row.answers;
    folded.set(category, {
      category,
      theta: known && answers > 0 ? (known.theta * known.answers + row.theta * row.answers) / answers : row.theta,
      answers,
      correct: (known?.correct ?? 0) + row.correct,
      totalMs: (known?.totalMs ?? 0) + row.totalMs,
    });
  }
  return folded;
}

export function buildProfile(
  name: string,
  categories: readonly string[],
  rows: readonly SkillRow[],
  scopes: ScopeTally,
  percentiles: Readonly<Record<string, number>>,
  simulated: boolean,
): ProfileView {
  const byCategory = foldLegacy(rows);
  const all = categories.map((category) => byCategory.get(category) ?? newSkillRow(category));
  const ranked = all.filter((row) => row.answers >= MIN_ANSWERS_TO_RANK).sort((a, b) => b.theta - a.theta);
  return {
    name,
    answered: all.reduce((sum, row) => sum + row.answers, 0),
    correct: all.reduce((sum, row) => sum + row.correct, 0),
    categories: [...all]
      .sort((a, b) => Number(b.answers > 0) - Number(a.answers > 0) || b.theta - a.theta || a.category.localeCompare(b.category, "sv"))
      .map((row) => ({
        category: row.category,
        answered: row.answers,
        correct: row.correct,
        level: skillLevel(row.theta),
        skill: skillBar(row.theta),
        avgMs: row.answers ? Math.round(row.totalMs / row.answers) : 0,
        percentile: row.answers >= MIN_ANSWERS_TO_RANK ? (percentiles[row.category] ?? null) : null,
      })),
    strongest: ranked[0]?.category ?? null,
    weakest: ranked.length > 1 ? ranked.at(-1)!.category : null,
    scopes,
    simulated,
  };
}

/** Percent of `others` below `mine`; null when there are too few to compare with. */
export function percentileAmong(mine: number, others: readonly number[], minOthers = 5): number | null {
  if (others.length < minOthers) return null;
  return Math.round((100 * others.filter((theta) => theta < mine).length) / others.length);
}
