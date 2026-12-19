/**
 * Skill and difficulty on one scale, updated online after every answer.
 *
 * Model: P(right) = GUESS + (1 − GUESS) · σ(θ − b)
 *   θ  the player's skill in the question's category (0 = an average player)
 *   b  the question's difficulty (0 = an average question)
 *   GUESS = 1/4, because any of four options can be picked blind.
 *
 * Update (Elo-style, on the surprise `right − P`):
 *   θ ← θ + K_player · (right − P)      b ← b − K_question · (right − P)
 * Both K-factors shrink as evidence accumulates, so early answers move a rating
 * quickly and a well-known question or player barely moves.
 */
import type { DifficultyLabel } from "./contract";

export const GUESS_CHANCE = 0.25;
export const RATING_LIMIT = 4;

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const expectedCorrect = (theta: number, b: number) => GUESS_CHANCE + (1 - GUESS_CHANCE) * sigmoid(theta - b);

/** The writer's 1/2/3 becomes a starting b of −1/0/+1 until real answers say otherwise. */
export const seedDifficulty = (level: 1 | 2 | 3) => level - 2;

/** 0.6 for a new player, halved after 20 answers in the category, never below 0.06. */
export const playerK = (answers: number) => Math.max(0.06, 0.6 / (1 + answers / 20));
/** 0.4 for a new question, halved after 30 attempts, never below 0.02. */
export const questionK = (attempts: number) => Math.max(0.02, 0.4 / (1 + attempts / 30));

export interface RatingUpdate {
  theta: number;
  b: number;
  /** The probability the model gave a right answer before it saw the outcome. */
  expected: number;
}

export function updateRatings(theta: number, b: number, right: boolean, playerAnswers: number, questionAttempts: number): RatingUpdate {
  const expected = expectedCorrect(theta, b);
  const surprise = (right ? 1 : 0) - expected;
  return {
    theta: clamp(theta + playerK(playerAnswers) * surprise, -RATING_LIMIT, RATING_LIMIT),
    b: clamp(b - questionK(questionAttempts) * surprise, -RATING_LIMIT, RATING_LIMIT),
    expected,
  };
}

/** An average player gets an "easy" question right about 71 % of the time or more, a "hard" one under 54 %. */
export const difficultyLabel = (b: number): DifficultyLabel => (b < -0.5 ? "easy" : b > 0.5 ? "hard" : "medium");

/** θ from −2.5 to +2.5 mapped to 0–1 for a bar. */
export const skillBar = (theta: number) => clamp((theta + 2.5) / 5, 0, 1);
/** Ten levels over the same span; an untouched θ of 0 is level 5. */
export const skillLevel = (theta: number) => clamp(Math.ceil(skillBar(theta) * 10), 1, 10);
