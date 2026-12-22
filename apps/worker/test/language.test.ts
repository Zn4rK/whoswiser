import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import {
  LANGUAGE_HEADER, LanguagesSchema, TOPIC_INTRO_MS, translate, type AnswerResult, type DuelView, type PoolNext,
  type PoolOverview, type PoolResult, type Progress, type QuestionView, type RoomView,
} from "@whoswiser/shared";
import { bankSv as source } from "@whoswiser/shared/bank";
import { existsEverywhere, translations } from "@whoswiser/shared/translations";
import { Player } from "./client";

const english = translations.en!;
const bySwedish = new Map(source.all.map((q) => [q.question, q]));
const byEnglish = new Map([...english].filter(([id]) => existsEverywhere(id)).map(([id, text]) => [text.question, source.byId.get(id)!]));

/** Calls the API as a player whose app is set to one language. */
const as = (player: Player, language?: string) => async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  const response = await exports.default.fetch("http://test/api" + path, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { Authorization: `Bearer ${player.session.token}`, "X-WhosWiser-Client": "android", ...(language && { [LANGUAGE_HEADER]: language }) },
  });
  expect(response.status, path).toBe(200);
  return response.json();
};

it("lists the languages for the app's picker", async () => {
  const response = await exports.default.fetch("http://test/api/languages");
  const list = LanguagesSchema.parse(await response.json());
  expect(list.map(({ id }) => id)).toEqual(["sv", "en"]);
  expect(list[0]!.questions).toBe(source.all.length);
  expect(list[1]!.questions).toBe(source.all.filter(q => existsEverywhere(q.id)).length);
});

it("lets a Swedish and an English player meet on the same questions", async () => {
  const [anna, amy] = [await Player.signUp("Anna"), await Player.signUp("Amy")];
  const [sv, en] = [as(anna), as(amy, "en-GB")];
  const { id, code } = await sv<DuelView>("POST", "/duels");
  await en("POST", `/invites/${code}/join`);
  const seen: Record<"sv" | "en", string[]> = { sv: [], en: [] };
  const turn = async (language: "sv" | "en") => {
    const call = language === "sv" ? sv : en;
    const find = language === "sv" ? bySwedish : byEnglish;
    for (;;) {
      const duel = await call<DuelView>("GET", `/duels/${id}`);
      if (duel.action === "pick") await call("POST", `/duels/${id}/category`, { category: duel.categoryChoices[0] });
      else if (duel.action === "play") {
        const q = await call<QuestionView>("POST", `/duels/${id}/reveal`);
        const question = find.get(q.question);
        expect(question, `${language}: ${q.question}`).toBeDefined();
        expect(existsEverywhere(question!.id)).toBe(true);
        const text = language === "sv" ? question! : translate(question!, english.get(question!.id));
        expect([...q.options].sort()).toEqual([...text.options].sort());
        seen[language].push(question!.id);
        const choice = q.options.indexOf(text.options[text.answer]!);
        const result = await call<AnswerResult>("POST", `/duels/${id}/answer`, { round: q.round, index: q.index, choice });
        expect(result).toMatchObject({ correct: true, correctChoice: choice, questionId: question!.id, explanation: text.explanation });
      } else return duel;
    }
  };
  for (const player of ["sv", "en", "sv", "en", "sv", "en", "sv"] as const) await turn(player);
  expect(seen.en).toHaveLength(18);
  expect([...seen.sv].sort()).toEqual([...seen.en].sort());

  // Each home list is stored in the reader's language, and a rematch remembers both.
  const topic = (duels: DuelView[]) => duels[0]!.rounds[0]!.questions[0]!.topic;
  const first = source.byId.get(seen.sv[0]!)!;
  expect(topic(await sv("GET", "/duels"))).toBe(first.topic);
  expect(topic(await en("GET", "/duels"))).toBe(english.get(first.id)!.topic);
  const rematch = await en<DuelView>("POST", `/duels/${id}/rematch`);
  const picked = await en<DuelView & { question: QuestionView }>("POST", `/duels/${rematch.id}/category`, { category: rematch.categoryChoices[0], open: true });
  expect(byEnglish.has(picked.question.question)).toBe(true);
});

it("offers only sets that can be read, with one ranking for both languages", async () => {
  const [anna, amy] = [await Player.guest("Anna"), await Player.guest("Amy")];
  const [sv, en] = [as(anna, "sv"), as(amy, "en")];
  const [all, some] = [await sv<PoolOverview>("GET", "/pool"), await en<PoolOverview>("GET", "/pool")];
  expect(some.mixed.setsTotal).toBeLessThan(all.mixed.setsTotal);
  expect(some.mixed.setsTotal).toBeGreaterThan(0);

  const next = await en<PoolNext>("POST", "/pool/next", { open: true });
  const { setId } = next.ticket!;
  for (const [call, find] of [[en, byEnglish], [sv, bySwedish]] as const) {
    for (let index = 0; index < 10; index++) {
      const q = await call<QuestionView>("POST", `/pool/sets/${setId}/reveal`);
      expect(find.has(q.question), q.question).toBe(true);
      await call("POST", `/pool/sets/${setId}/answer`, { round: 0, index, choice: 0 });
    }
  }
  const [a, b] = [await sv<PoolResult>("GET", `/pool/sets/${setId}/result`), await en<PoolResult>("GET", `/pool/sets/${setId}/result`)];
  expect(a.players).toBe(2);
  expect(b.players).toBe(2);
  expect(b.questions.map((q) => byEnglish.get(q.question)!.id)).toEqual(a.questions.map((q) => bySwedish.get(q.question)!.id));
});

it("draws a daily quiz that everyone can read", async () => {
  const amy = as(await Player.guest("Amy"), "en");
  const { daily } = await amy<Progress>("GET", "/progress");
  const q = await amy<QuestionView>("POST", `/pool/sets/${daily.ticket.setId}/reveal`);
  expect(existsEverywhere(byEnglish.get(q.question)!.id)).toBe(true);
});

it("shows guests a Soffquiz question in their own language", async () => {
  const host = await Player.signUp("Alma");
  const room = await as(host)<RoomView>("POST", "/rooms", { play: false });
  const guest = (ticket: string, language?: string) => async (path: string, body?: unknown): Promise<RoomView> => {
    const response = await exports.default.fetch(`http://test/api/rooms/${room.code}${path}`, {
      method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined,
      headers: { "X-Room-Ticket": ticket.repeat(64), ...(language && { [LANGUAGE_HEADER]: language }) },
    });
    expect(response.status).toBe(200);
    return response.json<RoomView>();
  };
  const [siv, amy] = [guest("a"), guest("b", "en")];
  await siv("/join", { name: "Siv" });
  await amy("/join", { name: "Amy" });
  await as(host)("POST", `/rooms/${room.code}/next`, { index: -1, game: 1 });
  const [mine, theirs] = [await siv(""), await amy("")];
  const question = bySwedish.get(mine.question!.question)!;
  expect(mine.language).toBe("sv");
  expect(theirs.language).toBe("en");
  expect(existsEverywhere(question.id)).toBe(true);
  const text = english.get(question.id)!;
  expect(theirs.question!.question).toBe(text.question);
  expect(theirs.question!.options.map((option) => text.options.indexOf(option)))
    .toEqual(mine.question!.options.map((option) => question.options.indexOf(option)));
  await new Promise((resolve) => setTimeout(resolve, TOPIC_INTRO_MS + 5));
  expect((await amy("/answer", { index: 0, choice: 0, game: 1 })).details!.explanation).toBe(text.explanation);
});

it("tells the reviewer which language a report is about", async () => {
  const amy = as(await Player.guest("Amy"), "en");
  const { ticket, question } = await amy<PoolNext>("POST", "/pool/next", { open: true });
  await amy("POST", `/pool/sets/${ticket!.setId}/answer`, { round: 0, index: 0, choice: 0 });
  const questionId = byEnglish.get(question!.question)!.id;
  await amy("POST", "/reports", { questionId, reason: "typo", note: "Misspelt" });
  const response = await exports.default.fetch("http://test/api/admin/questions", { headers: { Authorization: `Bearer ${env.ADMIN_TOKEN}` } });
  const rows = await response.json<{ questionId: string; notes: unknown[] }[]>();
  expect(rows.find((row) => row.questionId === questionId)!.notes).toMatchObject([{ note: "Misspelt", language: "en" }]);
});


it("plays and resumes a full international category even without any complete shared sets", async () => {
  const guest = await Player.guest("Sam");
  const en = as(guest, "en");
  const category = "Fordon och resor";
  const { ticket, question } = await en<PoolNext>("POST", "/pool/next", { category, open: true });
  expect(ticket?.category).toBe(category);
  expect(existsEverywhere(byEnglish.get(question!.question)!.id)).toBe(true);
  const resumed = await en<PoolNext>("POST", "/pool/next", { category, open: true });
  expect(resumed.ticket).toEqual(ticket);
  expect(resumed.question?.question).toBe(question!.question);
  expect(resumed.question?.startsAt).toBe(question!.startsAt);
  expect((await en<Progress>("GET", "/progress")).resume?.setId).toBe(ticket!.setId);
});

it("refuses direct access to an untranslated set in English", async () => {
  const { catalog, catalogIn } = await import("../src/catalog");
  const set = catalog.mixed.find(s => !catalogIn("en").byId.has(s.id))!;
  const guest = await Player.guest("Mel");
  const response = await exports.default.fetch(`http://test/api/pool/sets/${set.id}/reveal`, {
    method: "POST", headers: { Authorization: `Bearer ${guest.session.token}`, [LANGUAGE_HEADER]: "en" },
  });
  expect(response.status).toBe(404);
  expect((await as(guest, "en")<Progress>("GET", "/progress")).resume).toBeNull();
});
