import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import {
  AdminQuestionSchema,
  AnswerResultSchema,
  ProfileViewSchema,
  type AdminQuestion,
  type AnswerResult,
  type ProfileView,
  type QuestionView,
} from "@whoswiser/shared";
import { bankSv } from "@whoswiser/shared/bank";
import { catalogSv } from "@whoswiser/shared/pools";
import { Player } from "./client";

// The last set: nothing else in the test suite plays it, so its statistics are ours alone.
const set = catalogSv.mixed.at(-1)!;
const ADMIN = { Authorization: "Bearer dev-only-admin-token" };

/** Answers the next question of the set with the shown option `choice`. */
async function answerNext(player: Player, choice: number): Promise<AnswerResult> {
  const q = await player.call<QuestionView>("POST", `/pool/sets/${set.id}/reveal`);
  return AnswerResultSchema.parse(await player.call("POST", `/pool/sets/${set.id}/answer`, { round: 0, index: q.index, choice }));
}

const review = async () => (await (await exports.default.fetch("http://test/api/admin/questions", { headers: ADMIN })).json()) as AdminQuestion[];

describe("answer statistics", () => {
  it("counts every answer once and reveals the share only after 20 attempts", async () => {
    let last: AnswerResult | undefined;
    for (let i = 0; i < 20; i++) {
      const player = await Player.signUp(`P${i}`);
      last = await answerNext(player, i % 4);
      expect(last.questionId).toBe(set.questionIds[0]);
      expect(last.stats).toMatchObject({ attempts: i + 1, simulated: false });
      if (i < 19) expect(last.stats!.correctShare).toBeNull();
      if (i === 0) {
        // A retried answer is served from storage and not counted again.
        const retry = await player.call<AnswerResult>("POST", `/pool/sets/${set.id}/answer`, { round: 0, index: 0, choice: 3 });
        expect(retry.stats!.attempts).toBe(1);
        expect(retry.correct).toBe(last.correct);
      }
    }
    expect(last!.stats!.correctShare).toBeGreaterThanOrEqual(0);
    expect(last!.stats!.correctShare).toBeLessThanOrEqual(1);
    expect(["easy", "medium", "hard"]).toContain(last!.stats!.difficulty);
  }, 20_000); // twenty sign-ups, each with a new set of Durable Objects

  it("also records duel answers", async () => {
    const anna = await Player.signUp("Anna");
    const duel = await anna.call<{ id: string; categoryChoices: string[] }>("POST", "/duels");
    await anna.call("POST", `/duels/${duel.id}/category`, { category: duel.categoryChoices[0] });
    const q = await anna.call<QuestionView>("POST", `/duels/${duel.id}/reveal`);
    const result = AnswerResultSchema.parse(await anna.call("POST", `/duels/${duel.id}/answer`, { round: 0, index: q.index, choice: 0 }));
    expect(result.stats!.attempts).toBeGreaterThanOrEqual(1);
    const profile = await anna.call<ProfileView>("GET", "/profile");
    expect(profile.answered).toBe(1);
  });
});

describe("profile", () => {
  it("keeps the player's answers and skill per category", async () => {
    const player = await Player.signUp("Profil");
    const empty = ProfileViewSchema.parse(await player.call("GET", "/profile"));
    expect(empty).toMatchObject({ name: "Profil", answered: 0, strongest: null, simulated: false });
    expect(empty.categories).toHaveLength(bankSv.categories.length);

    let right = 0;
    for (let i = 0; i < 10; i++) right += (await answerNext(player, 0)).correct ? 1 : 0;
    const profile = ProfileViewSchema.parse(await player.call("GET", "/profile"));
    expect(profile).toMatchObject({ answered: 10, correct: right });
    expect(profile.scopes.local.answered + profile.scopes.global.answered).toBe(10);
    expect(profile.categories.reduce((sum, c) => sum + c.answered, 0)).toBe(10);
    const played = profile.categories.filter((c) => c.answered > 0);
    expect(new Set(played.map((c) => c.category))).toEqual(new Set(set.questionIds.map((id) => bankSv.byId.get(id)!.category)));
    for (const c of played) expect(c.level === 5 && c.correct === 0 && c.answered > 1).toBe(false);
  });
});

describe("reports and quarantine", () => {
  it("accepts one report per player for an answered question, and nothing else", async () => {
    const player = await Player.signUp("Rapport");
    const unanswered = set.questionIds[1]!;
    expect((await player.raw("POST", "/reports", { questionId: unanswered, reason: "outdated" })).status).toBe(409);
    const answered = (await answerNext(player, 0)).questionId;
    expect((await player.raw("POST", "/reports", { questionId: answered, reason: "nonsense" })).status).toBe(400);
    expect((await player.raw("POST", "/reports", { questionId: answered, reason: "typo", note: "x".repeat(281) })).status).toBe(400);
    expect(await player.call("POST", "/reports", { questionId: answered, reason: "typo", note: "Stavas fel" })).toEqual({ accepted: true });
    expect(await player.call("POST", "/reports", { questionId: answered, reason: "outdated" })).toEqual({ accepted: false });
  });

  it("quarantines after enough reports, lists it for review and lets a reviewer clear it", async () => {
    expect((await exports.default.fetch("http://test/api/admin/questions")).status).toBe(401);
    expect((await exports.default.fetch("http://test/api/admin/questions", { headers: { Authorization: "Bearer nope" } })).status).toBe(401);

    // The second question of the set: answered and reported by three fresh players.
    const target = set.questionIds[1]!;
    const directory = env.DIRECTORY.get(env.DIRECTORY.idFromName("directory"));
    for (let i = 0; i < 3; i++) {
      const player = await Player.signUp(`Q${i}`);
      await answerNext(player, 0);
      expect((await answerNext(player, 1)).questionId).toBe(target);
      expect(await directory.quarantined()).not.toContain(target);
      await player.call("POST", "/reports", { questionId: target, reason: "outdated", note: i === 0 ? "Gäller inte längre" : undefined });
    }
    expect(await directory.quarantined()).toContain(target);

    const row = (await review()).find((r) => r.questionId === target)!;
    AdminQuestionSchema.parse(row);
    expect(row).toMatchObject({ quarantined: true, reports: { outdated: 3 } });
    expect(row.attempts).toBeGreaterThanOrEqual(3); // other tests may have played the set too
    expect(row.notes.map((n) => n.note)).toEqual(["Gäller inte längre"]);
    expect(row.options.filter((o) => o.correct)).toHaveLength(1);
    expect(row.options.reduce((sum, o) => sum + o.picks, 0)).toBe(row.attempts);

    const cleared = await exports.default.fetch(`http://test/api/admin/questions/${target}/clear`, { method: "POST", headers: ADMIN });
    expect(await cleared.json()).toMatchObject({ questionId: target, quarantined: false });
    expect(await directory.quarantined()).not.toContain(target);
    expect((await exports.default.fetch("http://test/api/admin/questions/nope/clear", { method: "POST", headers: ADMIN })).status).toBe(404);
  });
});
