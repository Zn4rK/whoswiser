import { describe, expect, it } from "vitest";
import { createRng } from "../src/rng";
import { difficultyLabel, expectedCorrect, GUESS_CHANCE, playerK, questionK, seedDifficulty, skillBar, skillLevel, updateRatings } from "../src/rating";
import {
  clearQuarantine,
  MIN_ATTEMPTS_FOR_SHARE,
  newQuestionStats,
  recordAnswer,
  recordReport,
  suspicions,
  toStatsView,
  type QuestionStats,
} from "../src/stats";
import { applyAnswer, buildProfile, newSkillRow, percentileAmong } from "../src/profile";
import { makeBank } from "./helpers";

const question = makeBank().all[0]!; // difficulty 1, answer 0

describe("rating model", () => {
  it("never predicts below the guessing chance and is 62.5 % for an even match", () => {
    expect(expectedCorrect(0, 0)).toBeCloseTo(0.625);
    expect(expectedCorrect(-10, 10)).toBeGreaterThanOrEqual(GUESS_CHANCE);
    expect(expectedCorrect(-10, 10)).toBeLessThan(0.251);
    expect(expectedCorrect(10, -10)).toBeCloseTo(1);
    expect(expectedCorrect(1, 0)).toBeGreaterThan(expectedCorrect(0, 0));
  });

  it("moves skill and difficulty in opposite directions, by the surprise", () => {
    const right = updateRatings(0, 0, true, 0, 0);
    expect(right.theta).toBeCloseTo(0.6 * 0.375);
    expect(right.b).toBeCloseTo(-0.4 * 0.375);
    const wrong = updateRatings(0, 0, false, 0, 0);
    expect(wrong.theta).toBeLessThan(0);
    expect(wrong.b).toBeGreaterThan(0);
    // An expected result barely moves anything.
    const expected = updateRatings(3, -3, true, 0, 0);
    expect(Math.abs(expected.theta - 3)).toBeLessThan(0.01);
  });

  it("uses K-factors that shrink with evidence and stay above a floor", () => {
    expect(playerK(0)).toBeCloseTo(0.6);
    expect(playerK(20)).toBeCloseTo(0.3);
    expect(playerK(100_000)).toBe(0.06);
    expect(questionK(30)).toBeCloseTo(0.2);
    expect(questionK(100_000)).toBe(0.02);
  });

  it("recovers a question's true difficulty from simulated answers", () => {
    const rng = createRng(42);
    for (const truth of [-1.5, 0, 1.5]) {
      const stats = newQuestionStats({ ...question, difficulty: 2 });
      for (let i = 0; i < 3000; i++) {
        const theta = (rng() + rng() + rng() - 1.5) * 2;
        recordAnswer(stats, { choice: 0, correct: rng() < expectedCorrect(theta, truth), ms: 5000, theta });
      }
      expect(Math.abs(stats.b - truth)).toBeLessThan(0.45);
      expect(difficultyLabel(stats.b)).toBe(truth < 0 ? "easy" : truth > 0 ? "hard" : "medium");
    }
  });

  it("seeds from the writer's level and maps skill to a bar and ten levels", () => {
    expect([1, 2, 3].map((d) => seedDifficulty(d as 1 | 2 | 3))).toEqual([-1, 0, 1]);
    expect(difficultyLabel(-1)).toBe("easy");
    expect(difficultyLabel(0)).toBe("medium");
    expect(difficultyLabel(1)).toBe("hard");
    expect(skillBar(0)).toBe(0.5);
    expect(skillLevel(0)).toBe(5);
    expect(skillLevel(-9)).toBe(1);
    expect(skillLevel(9)).toBe(10);
  });
});

describe("question statistics", () => {
  const filled = (run: (stats: QuestionStats) => void) => {
    const stats = newQuestionStats(question);
    run(stats);
    return stats;
  };

  it("counts attempts, options, time and timeouts", () => {
    const stats = filled((s) => {
      expect(recordAnswer(s, { choice: 0, correct: true, ms: 4000, theta: 0.5 })).toBe(-1);
      recordAnswer(s, { choice: 2, correct: false, ms: 6000, theta: -0.5 });
      recordAnswer(s, { choice: null, correct: false, ms: 20000, theta: 0 });
    });
    expect(stats).toMatchObject({ attempts: 3, correct: 1, optionCounts: [1, 0, 1, 0], totalMs: 30000, strongAttempts: 1, strongOptionCounts: [1, 0, 0, 0] });
    expect(stats.thetaRightSum).toBe(0.5);
    expect(stats.thetaWrongSum).toBe(-0.5);
  });

  it("only shows the share of right answers once there are enough attempts", () => {
    const stats = newQuestionStats(question);
    for (let i = 0; i < MIN_ATTEMPTS_FOR_SHARE - 1; i++) recordAnswer(stats, { choice: i % 4, correct: i % 4 === 0, ms: 1, theta: 0 });
    expect(toStatsView(stats, false)).toMatchObject({ attempts: 19, correctShare: null, simulated: false });
    recordAnswer(stats, { choice: 0, correct: true, ms: 1, theta: 0 });
    expect(toStatsView(stats, false).correctShare).toBeCloseTo(6 / 20);
  });

  it("quarantines at three reports that are at least 5 % of attempts", () => {
    const busy = filled((s) => (s.attempts = 100));
    recordReport(busy, "outdated");
    recordReport(busy, "outdated");
    recordReport(busy, "typo");
    expect(busy.quarantined).toBe(false); // 3 % of attempts
    recordReport(busy, "wrong_answer");
    recordReport(busy, "wrong_answer");
    expect(busy).toMatchObject({ quarantined: true, reports: { outdated: 2, typo: 1, wrong_answer: 2 } });

    const fresh = filled((s) => (s.attempts = 4));
    recordReport(fresh, "unclear");
    recordReport(fresh, "unclear");
    expect(fresh.quarantined).toBe(false);
    recordReport(fresh, "unclear");
    expect(fresh.quarantined).toBe(true);
  });

  it("counts only new reports after a reviewer has cleared it", () => {
    const stats = filled((s) => (s.attempts = 10));
    for (let i = 0; i < 3; i++) recordReport(stats, "outdated");
    clearQuarantine(stats);
    expect(stats).toMatchObject({ quarantined: false, reviewedReports: 3 });
    recordReport(stats, "outdated");
    recordReport(stats, "outdated");
    expect(stats.quarantined).toBe(false);
    recordReport(stats, "outdated");
    expect(stats.quarantined).toBe(true);
  });

  it("flags a question that strong players miss more than weak players", () => {
    const healthy = filled((s) => {
      for (let i = 0; i < 20; i++) recordAnswer(s, { choice: 0, correct: true, ms: 1, theta: 0.8 });
      for (let i = 0; i < 20; i++) recordAnswer(s, { choice: 1, correct: false, ms: 1, theta: -0.8 });
    });
    expect(suspicions(healthy, 0)).toEqual([]);

    const inverted = filled((s) => {
      for (let i = 0; i < 20; i++) recordAnswer(s, { choice: 0, correct: true, ms: 1, theta: -0.6 });
      for (let i = 0; i < 20; i++) recordAnswer(s, { choice: 1, correct: false, ms: 1, theta: 0.9 });
    });
    expect(suspicions(inverted, 0)).toEqual(["inverted_skill", "popular_distractor"]);

    const few = filled((s) => {
      for (let i = 0; i < 5; i++) recordAnswer(s, { choice: 1, correct: false, ms: 1, theta: 0.9 });
    });
    expect(suspicions(few, 0)).toEqual([]);
  });

  it("flags a wrong option that above-average players prefer to the key", () => {
    const stats = filled((s) => {
      for (let i = 0; i < 9; i++) recordAnswer(s, { choice: 0, correct: true, ms: 1, theta: 0.5 });
      for (let i = 0; i < 12; i++) recordAnswer(s, { choice: 3, correct: false, ms: 1, theta: 0.5 });
      for (let i = 0; i < 30; i++) recordAnswer(s, { choice: 0, correct: true, ms: 1, theta: -0.5 });
    });
    expect(suspicions(stats, 0)).toEqual(["popular_distractor"]);
  });
});

describe("player profile", () => {
  it("raises skill on right answers, more for hard questions", () => {
    const easy = newSkillRow("A");
    const hard = newSkillRow("A");
    applyAnswer(easy, true, 3000, -1);
    applyAnswer(hard, true, 5000, 1);
    expect(hard.theta).toBeGreaterThan(easy.theta);
    expect(easy).toMatchObject({ answers: 1, correct: 1, totalMs: 3000 });
    applyAnswer(easy, false, 1000, -1);
    expect(easy.theta).toBeLessThan(0);
  });

  it("builds the view: every category, strongest and weakest, percentiles only with enough answers", () => {
    const rows = [
      { category: "Geografi", theta: 1.2, answers: 12, correct: 10, totalMs: 60_000 },
      { category: "Musik", theta: -0.8, answers: 6, correct: 2, totalMs: 42_000 },
      { category: "Sport", theta: 2, answers: 2, correct: 2, totalMs: 4_000 }, // too few answers to rank
    ];
    const scopes = { local: { answered: 7, correct: 4 }, global: { answered: 13, correct: 10 } };
    const view = buildProfile("Alex", ["Geografi", "Historia", "Musik", "Sport"], rows, scopes, { Geografi: 80, Sport: 99 }, false);
    expect(view).toMatchObject({ name: "Alex", answered: 20, correct: 14, strongest: "Geografi", weakest: "Musik", scopes, simulated: false });
    expect(view.categories.map((c) => c.category)).toEqual(["Sport", "Geografi", "Musik", "Historia"]);
    expect(view.categories[1]).toMatchObject({ answered: 12, correct: 10, level: 8, avgMs: 5000, percentile: 80 });
    expect(view.categories[0]!.percentile).toBeNull(); // two answers are not enough to compare
    expect(view.categories[3]).toMatchObject({ answered: 0, level: 5, percentile: null });
  });

  it("has no strongest or weakest before enough is played", () => {
    const view = buildProfile("Alex", ["A", "B"], [], { local: { answered: 0, correct: 0 }, global: { answered: 0, correct: 0 } }, {}, true);
    expect(view).toMatchObject({ answered: 0, strongest: null, weakest: null, simulated: true });
  });

  it("computes a percentile only against enough other players", () => {
    expect(percentileAmong(0.5, [0, 1])).toBeNull();
    expect(percentileAmong(0.5, [-1, 0, 0.2, 0.4, 1, 2, 3, 4])).toBe(50);
  });
});
