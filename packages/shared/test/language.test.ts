import { describe, expect, it } from "vitest";
import { bankSv } from "../src/bank";
import { RoomViewSchema, type Seat } from "../src/contract";
import { answerQuestion, joinDuel, languageOf, newDuel, offeredCategories, pickCategory, revealQuestion, roundLanguages, setLanguage, turnOf, viewFor } from "../src/duel";
import { ALL_LANGUAGES, createLibrary, parseLanguage, type Translation } from "../src/language";
import { mustGet } from "../src/questions";
import { createRng } from "../src/rng";
import { advanceRoom, createRoom, joinRoom, roomAnswer, roomLanguages, roomView } from "../src/room";
import { catalogFor, growPoolLayout, layoutCatalog, poolCatalog } from "../src/select";
import { translations } from "../src/translations";
import { makeBank } from "./helpers";

const source = makeBank(6, 24);
const english = (text: string) => `English ${text}`;
/** Every third question exists only in Swedish. */
const texts = new Map<string, Translation>(source.all.filter((_, i) => i % 3).map((q) => [q.id, {
  topic: english(q.topic), question: english(q.question), options: q.options.map(english), explanation: "Because.",
}]));
const library = createLibrary(source, { en: texts });

it("reads the language from a header", () => {
  for (const value of ["en", "EN", "en-GB", " en_US "]) expect(parseLanguage(value)).toBe("en");
  for (const value of [undefined, null, "", "sv", "sv-SE", "xx", "english"]) expect(parseLanguage(value)).toBe("sv");
});

describe("a duel in two languages", () => {
  function play(languages: ["sv" | "en", "sv" | "en"]) {
    const duel = newDuel("d", "ABCDE", { id: "a", name: "Anna" }, 0);
    setLanguage(duel, 0, languages[0]);
    joinDuel(duel, { id: "b", name: "Bo" }, 0);
    setLanguage(duel, 1, languages[1]);
    const shown = new Map<string, string[]>();
    let now = 0;
    for (let turn = turnOf(duel); turn; turn = turnOf(duel)) {
      const { seat } = turn;
      const bank = library.bankIn(languageOf(duel, seat));
      if (turn.action === "pick") {
        const [category] = viewFor(duel, seat, bank).categoryChoices;
        pickCategory(duel, seat, category!, library.sharedBank(roundLanguages(duel)), new Set(), now);
      }
      const q = revealQuestion(duel, seat, bank, now);
      const id = duel.rounds[q.round]!.questionIds[q.index]!;
      shown.set(id, [...shown.get(id) ?? [], q.question]);
      // Everyone picks the right answer, found in their own text.
      const question = mustGet(bank, id);
      const choice = q.options.indexOf(question.options[question.answer]!);
      expect(choice).toBeGreaterThanOrEqual(0);
      expect(answerQuestion(duel, seat, { round: q.round, index: q.index, choice }, bank, now += 3_000)).toMatchObject({ correct: true, correctChoice: choice });
    }
    return { duel, shown };
  }

  it("gives both players the same questions, each in their own language", () => {
    const { duel, shown } = play(["sv", "en"]);
    expect(shown.size).toBe(18);
    for (const [id, versions] of shown) {
      expect(texts.has(id)).toBe(true);
      expect(versions.sort()).toEqual([mustGet(source, id).question, texts.get(id)!.question].sort());
    }
    const view = (seat: Seat) => viewFor(duel, seat, library.bankIn(languageOf(duel, seat)));
    expect(view(0).scores).toEqual([18, 18]);
    expect(view(1).rounds[0]!.questions[0]!.topic).toBe(english(view(0).rounds[0]!.questions[0]!.topic!));
    // Category names stay the shared key that clients translate and pick artwork by.
    expect(view(1).rounds.map((r) => r.category)).toEqual(view(0).rounds.map((r) => r.category));
  });

  it("still draws Swedish-only questions when both read Swedish", () => {
    const { shown } = play(["sv", "sv"]);
    expect([...shown.keys()].some((id) => !texts.has(id))).toBe(true);
  });

  it("waits for the opponent before drawing for both languages", () => {
    const duel = newDuel("open", "ABCDE", { id: "a", name: "Anna" }, 0);
    setLanguage(duel, 0, "sv");
    expect(roundLanguages(duel)).toEqual(ALL_LANGUAGES);
    expect(viewFor(duel, 0, library.bankIn("sv")).categoryChoices).toEqual([]);
    joinDuel(duel, { id: "b", name: "Amy" }, 1);
    setLanguage(duel, 1, "en");
    const bank = library.sharedBank(roundLanguages(duel));
    const ids = pickCategory(duel, 0, offeredCategories(duel, bank, 0)[0]!, bank, new Set(), 0);
    expect(ids.every((id) => texts.has(id))).toBe(true);
  });
});

it("shows a Soffquiz guest the TV's question in the guest's language", () => {
  const room = createRoom("ABC234", "host", library.bankIn("sv"), new Set(), createRng(5), 0);
  joinRoom(room, "sv-guest", "Siv");
  joinRoom(room, "en-guest", "Amy", "en");
  expect(roomLanguages(room)).toEqual(["sv", "en"]);
  const draw = { ...library.sharedBank(roomLanguages(room)), byId: library.bankIn("sv").byId };
  advanceRoom(room, "host", -1, 0, { bank: draw, rng: createRng(6) });
  const at = room.startsAt + 100;
  const tv = roomView(room, at, undefined, library.bankIn).question!;
  const amy = roomView(room, at, "en-guest", library.bankIn).question!;
  expect(roomView(room, at, "sv-guest", library.bankIn).question).toEqual(tv);
  expect(amy.question).toBe(english(tv.question));
  expect(amy.options).toEqual(tv.options.map(english));
  expect(amy).toMatchObject({ startsAt: tv.startsAt, category: tv.category });
  const right = room.questions[0]!.answer;
  roomAnswer(room, "en-guest", 0, right, at);
  const done = RoomViewSchema.parse(roomView(room, at, "en-guest", library.bankIn));
  expect(done).toMatchObject({ yourAnswerCorrect: true, details: { explanation: "Because." } });
  // The TV snapshot is untouched by what a guest reads.
  expect(roomView(room, at, undefined, library.bankIn).question).toEqual({ ...tv, serverNow: at });
});

describe("pool sets", () => {
  const everywhere = (id: string) => texts.has(id);
  const layout = growPoolLayout(source, { mixed: [], categories: {} }, everywhere);
  const catalog = layoutCatalog(source, layout);

  it("makes sets that every player can meet on, and spreads the Swedish questions over the rest", () => {
    const shared = catalogFor(catalog, everywhere);
    expect(shared.mixed.length).toBeGreaterThan(0);
    expect(shared.mixed.length).toBeLessThan(catalog.mixed.length);
    expect(shared.mixed.flatMap((set) => set.questionIds).every(everywhere)).toBe(true);
    // A set keeps its id, and with it one ranking for everyone.
    for (const set of shared.mixed) expect(catalog.byId.get(set.id)).toEqual(set);
    for (const set of catalog.mixed) expect(set.questionIds.filter((id) => !everywhere(id)).length).toBeLessThanOrEqual(5);
  });

  it("changes nothing on a second run or when every question is translated", () => {
    expect(growPoolLayout(source, layout, everywhere)).toEqual(layout);
    expect([...layoutCatalog(source, growPoolLayout(source, { mixed: [], categories: {} })).byId]).toEqual([...poolCatalog(source).byId]);
  });

  it("frees the questions of a retired set for new sets", () => {
    const gone = layout.mixed[0]![0]!;
    const smaller = { ...source, all: source.all.filter((q) => q.id !== gone), byId: { get: source.byId.get.bind(source.byId), has: (id: string) => id !== gone && source.byId.has(id) } };
    const next = growPoolLayout(smaller, layout, everywhere);
    expect(next.mixed.slice(0, layout.mixed.length)).toEqual(layout.mixed);
    const offered = layoutCatalog(smaller, next).mixed.flatMap((set) => set.questionIds);
    expect(new Set(offered).size).toBe(offered.length);
    expect(offered.length).toBe(Math.floor(smaller.all.length / 10) * 10);
  });
});

it("has a complete text for every translated question in the real bank", () => {
  for (const [language, rows] of Object.entries(translations)) {
    expect(rows.size, language).toBeGreaterThan(20_000);
    for (const [id, text] of rows) {
      const q = mustGet(bankSv, id);
      expect(text.options).toHaveLength(q.options.length);
      expect(!!text.explanation, id).toBe(!!q.explanation);
    }
  }
});
