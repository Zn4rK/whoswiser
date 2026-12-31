import { distanceKm, mapRadius, mapTopic, type MapTarget } from "./room-map";
import type { MapPoint } from "./contract";
import { ANSWER_TIME_MS, TOPIC_INTRO_MS } from "./config";
import { YEAR_QUIZ_SIZE, type RoomAward, type RoomView, type RoomVote, type User } from "./contract";
import { conflicts, exclude } from "./conflicts";
import { GameError } from "./errors";
import { SOURCE_LANGUAGE, type Language } from "./language";
import { mustGet, type Bank, type Question } from "./questions";
import { difficultyLabel, seedDifficulty } from "./rating";
import { shuffled, type Rng } from "./rng";
import { MIXED_CATEGORY, selectRound } from "./select";

export const ROOM_QUESTIONS = 10;
export const ROOM_LIFETIME_MS = 4 * 60 * 60 * 1000;

interface Participant {
  /** Guests use 64 hex digits. Only a verified bearer can supply a host UUID. */
  ticket: string;
  name: string;
  /** The question language on this player's own screen. The room's when missing. */
  language?: Language;
  score: number;
  choice: number | null;
  vote?: RoomVote;
  mapSupport?: boolean;
  pin?: MapPoint;
  /** Current question only. Older saved rooms may have a choice without a time. */
  elapsedMs?: number;
  fastestMs?: number;
  upsets?: number;
}

export interface Room {
  code: string;
  host: string;
  hostName?: string;
  /** The question language on the TV and the host's phone. */
  language?: Language;
  /** Rooms saved before rematches are still playing their first game. */
  game?: number;
  /** Distinguish a retried reset from a stale command for a different action. */
  lastReset?: "rematch" | "cancel" | "empty";
  expiresAt: number;
  players: Participant[];
  /** Lobby only. Older rooms retain their original question list without voting. */
  voting?: { categories: string[]; counts: number[]; maxCount: number; blocked: string[] };
  /** While a host's selection is active we retain earlier ballots, but freeze voting. */
  quiz?: { id: string; kind: "2026" | "custom"; title: string };
  /** Played 2026 questions in this room, retained across rematches and cancellations. */
  yearSeen?: number[];
  maps?: boolean;
  seen?: string[];
  mapSeen?: string[];
  /** A snapshot keeps ongoing games stable across deployments. */
  questions: (Pick<Question, "category" | "question" | "topic" | "options" | "answer">
    & Pick<RoomView, "details"> & {
      /** Finds the same question in a guest's language. Missing in rooms saved before there was a choice. */
      id?: string; order?: number[];
      yearIndex?: number;
      map?: MapTarget;
      /** Fixed editions travel with their translation, outside the regular question pool. */
      translation?: { question: string; options: string[]; explanation: string };
    })[];
  index: number;
  startsAt: number;
}

function pickQuestions(bank: Bank, blocked: Set<string>, rng: Rng, count: number, categories: string[], history: string[] = []) {
  // Deal one question per winning category per pass. Exhaust the other winners
  // before drawing from the rest of the bank if a small category runs out.
  const seen = new Set(history);
  const pools = categories.map((name) => {
    const pool = shuffled((bank.byCategory.get(name) ?? []).filter(q => !blocked.has(q.id)), rng);
    // We pop from the end. Exhaust unseen questions in the chosen topic before recycling old ones.
    return [...pool.filter(q => seen.has(q.id)), ...pool.filter(q => !seen.has(q.id))];
  });
  const graph = conflicts(bank.all);
  const skipped = new Set<string>();
  const ids: string[] = [];
  while (ids.length < count && pools.some((pool) => pool.length)) {
    for (const pool of pools) {
      let q = pool.pop();
      while (q && skipped.has(q.id)) q = pool.pop();
      if (q) {
        ids.push(q.id);
        exclude(graph, skipped, q.id);
      }
      if (ids.length === count) break;
    }
  }
  if (ids.length < count) {
    const filter = { used: new Set(ids), seen, blocked };
    ids.push(...selectRound(bank, MIXED_CATEGORY, filter, rng, count - ids.length));
  }
  return ids.map((id) => {
    const q = mustGet(bank, id);
    const order = shuffled([0, 1, 2, 3], rng);
    return {
      id, order, category: q.category, topic: q.topic, question: q.question,
      options: order.map((i) => q.options[i]!), answer: order.indexOf(q.answer),
      details: {
        explanation: q.explanation ?? null, source: q.source ?? null,
        difficulty: difficultyLabel(seedDifficulty(q.difficulty)),
      },
    };
  });
}

export function createRoom(code: string, host: string, bank: Bank, blocked: Set<string>, rng: Rng, now: number): Room {
  const questions = pickQuestions(bank, blocked, rng, ROOM_QUESTIONS, []);
  const eligible = bank.categories.filter((name) => name !== MIXED_CATEGORY &&
    bank.byCategory.get(name)?.some((q) => !blocked.has(q.id)));
  const quarantined = [...blocked].filter((id) => bank.byId.has(id));
  const maxCount = Math.min(bank.all.length - quarantined.length, Math.floor(ROOM_LIFETIME_MS / (TOPIC_INTRO_MS + ANSWER_TIME_MS)));
  const voting = {
    categories: [MIXED_CATEGORY, ...shuffled(eligible, rng)],
    counts: [5, 10, 15, 20].filter((count) => count <= maxCount),
    maxCount, blocked: quarantined,
  };
  return { code, host, game: 1, expiresAt: now + ROOM_LIFETIME_MS, players: [], voting, questions, index: -1, startsAt: 0 };
}

const duration = (room: Room) => room.questions[room.index]?.map ? 30_000 : ANSWER_TIME_MS;

function phase(room: Room, now: number): RoomView["phase"] {
  if (room.index < 0) return "lobby";
  if (room.index >= room.questions.length) return "finished";
  if (now >= room.startsAt + duration(room) || room.players.every((p) => p.choice !== null)) return "reveal";
  return "question";
}

export function rematchRoom(
  room: Room, host: string, previousGame: number, bank: Bank, blocked: Set<string>, rng: Rng, now: number,
): boolean {
  return resetRoom("rematch", room, host, previousGame, bank, blocked, rng, now);
}

export function cancelRoom(
  room: Room, host: string, previousGame: number, bank: Bank, blocked: Set<string>, rng: Rng, now: number,
): boolean {
  return resetRoom("cancel", room, host, previousGame, bank, blocked, rng, now);
}

/** Reset the game in place so every connected screen and guest ticket stays in the room. */
function resetRoom(
  action: "cancel" | "rematch" | "empty",
  room: Room, host: string, previousGame: number, bank: Bank, blocked: Set<string>, rng: Rng, now: number,
): boolean {
  if (host !== room.host) throw new GameError("unauthorized");
  const game = room.game ?? 1;
  const current = phase(room, now);
  if (game > 1 && previousGame === game - 1 && current === "lobby" && (room.lastReset ?? "rematch") === action) return false;
  if (previousGame !== game) throw new GameError("wrong_question");
  const allowed = action === "empty" ? current !== "lobby"
    : action === "rematch" ? current === "finished" : current === "question" || current === "reveal";
  if (!allowed) throw new GameError("not_your_turn");
  const fresh = createRoom(room.code, host, bank, blocked, rng, now);
  fresh.game = game + 1;
  fresh.lastReset = action;
  if (room.language) fresh.language = room.language;
  fresh.players = room.players.map(({ name, ticket, language, mapSupport }) => ({ name, ticket, ...(mapSupport && { mapSupport }), ...(language && { language }), score: 0, choice: null }));
  delete room.quiz;
  Object.assign(room, fresh);
  return true;
}

function checkName(room: Room, ticket: string, name: string) {
  const key = (s: string) => s.normalize("NFC").toLowerCase();
  if (room.players.some((p) => p.ticket !== ticket && key(p.name) === key(name))) {
    throw new GameError("bad_request", "Namnet är upptaget. Välj ett annat.");
  }
}

function needsMapUpdate(room: Room, player: Participant) {
  return player.ticket !== room.host && !player.mapSupport;
}

function mapsAvailable(room: Room) {
  return !room.players.some(p => needsMapUpdate(room, p));
}

export function setRoomMaps(room: Room, host: string, enabled: boolean) {
  if (host !== room.host) throw new GameError("unauthorized");
  if (room.index !== -1 || room.quiz || !room.voting) throw new GameError("not_your_turn");
  if (enabled && !mapsAvailable(room)) throw new GameError("bad_request");
  if (enabled === !!room.maps) return false;
  room.maps = enabled;
  return true;
}

// An updated client can reclaim a pre-map seat. Older identification frames
// omit this flag even when the join request already advertised map support.
export function confirmMapSupport(player: Participant | undefined, supported?: boolean): boolean {
  if (!player || !supported || player.mapSupport) return false;
  player.mapSupport = true;
  return true;
}

export function joinRoom(room: Room, ticket: string, name: string, language?: Language, mapSupport?: boolean): boolean {
  const existing = room.players.find(p => p.ticket === ticket);
  if (existing) return confirmMapSupport(existing, mapSupport);
  if (room.index !== -1) throw new GameError("not_your_turn", "Spelet har redan börjat.");
  if (room.players.length >= 100) throw new GameError("duel_full", "Rummet är fullt.");
  if (room.maps && ticket !== room.host && !mapSupport) throw new GameError("bad_request", "Uppdatera appen för kartfrågor.");
  checkName(room, ticket, name);
  room.players.push({ ticket, name, ...(mapSupport && { mapSupport }), ...(language && { language }), score: 0, choice: null });
  return true;
}

export type RoomDeparture = { type: "kick"; name: string } | { type: "leave" };

/** Return the removed ticket privately to the transport so it can retire all its connections. */
export function removeRoomGuest(
  room: Room, actor: string, action: RoomDeparture, bank: Bank, blocked: Set<string>, rng: Rng, now: number,
): string {
  const kicking = action.type === "kick";
  if (kicking !== (actor === room.host)) throw new GameError("unauthorized");
  const index = room.players.findIndex((player) => kicking ? player.name === action.name : player.ticket === actor);
  const player = room.players[index];
  if (!player) throw new GameError(kicking ? "not_found" : "unauthorized");
  if (player.ticket === room.host) throw new GameError("bad_request", "Du kan inte ta bort dig själv.");
  if (room.players.length === 1 && room.index >= 0) {
    // Reset before removal so a failed draw never strands the host in an empty quiz.
    resetRoom("empty", room, room.host, room.game ?? 1, bank, blocked, rng, now);
  }
  room.players.splice(index, 1);
  return player.ticket;
}

export function setHostParticipation(room: Room, host: User, play: boolean, name?: string): boolean {
  if (host.id !== room.host) throw new GameError("unauthorized");
  if (room.index !== -1) throw new GameError("not_your_turn", "Spelet har redan börjat.");
  const index = room.players.findIndex((player) => player.ticket === host.id);
  if (play) {
    const alias = name ?? room.hostName ?? host.name;
    const current = room.players[index];
    if (current) {
      if (current.name === alias) return false;
      checkName(room, host.id, alias);
      current.name = alias;
    } else joinRoom(room, host.id, alias);
    room.hostName = alias;
    return true;
  }
  if (index === -1) return false;
  room.players.splice(index, 1);
  return true;
}

export type FixedQuiz = { quiz: NonNullable<Room["quiz"]>; questions: Room["questions"] };

export function selectRoomQuiz(room: Room, host: string, selection: FixedQuiz | null): boolean {
  if (host !== room.host) throw new GameError("unauthorized");
  if (room.index !== -1 || !room.voting) throw new GameError("not_your_turn");
  if (selection) {
    delete room.maps;
    room.quiz = selection.quiz;
    room.questions = selection.questions;
  } else {
    if (!room.quiz) return false;
    delete room.quiz;
    // Discard the private copy immediately. The normal draw runs on start.
    room.questions = [];
  }
  return true;
}

export function voteRoom(room: Room, ticket: string, { categories, count }: RoomVote): boolean {
  const player = room.players.find((p) => p.ticket === ticket);
  if (!player) throw new GameError("unauthorized");
  const ballot = room.voting;
  if (room.index !== -1 || !ballot || room.quiz) throw new GameError("not_your_turn");
  if (categories.length > 3 || new Set(categories).size !== categories.length ||
    (categories.length > 1 && categories.includes(MIXED_CATEGORY)) ||
    categories.some((name) => !ballot.categories.includes(name)) ||
    (count !== null && (!Number.isInteger(count) || count < 1 || count > ballot.maxCount))) throw new GameError("bad_request");
  const previous = player.vote;
  if (!categories.length && count === null) {
    if (!previous) return false;
    delete player.vote;
  } else {
    if (previous?.count === count && previous.categories.length === categories.length &&
      categories.every((name) => previous.categories.includes(name))) return false;
    player.vote = { categories: [...categories], count };
  }
  return true;
}

export const roomLanguage = (room: Room): Language => room.language ?? SOURCE_LANGUAGE;

/** Every language somebody in the room reads. A draw must exist in all of them. */
export const roomLanguages = (room: Room): Language[] =>
  [...new Set([roomLanguage(room), ...room.players.flatMap((player) => player.language ?? [])])];

/** Use the same result for the live preview and the final draw. */
function tally(room: Room): Pick<RoomView, "total" | "voting"> {
  if (room.index !== -1 || !room.voting || room.quiz) return { total: room.questions.length };
  const { categories, counts, maxCount } = room.voting;
  const byCategory = new Map<string, number>();
  const byCount = new Map<number, number>();
  let voters = 0;
  for (const { vote } of room.players) {
    if (!vote) continue;
    voters++;
    for (const name of vote.categories) byCategory.set(name, (byCategory.get(name) ?? 0) + 1);
    if (vote.count !== null) byCount.set(vote.count, (byCount.get(vote.count) ?? 0) + 1);
  }
  // Stable sort breaks category ties in the room's persisted random order.
  const ranked = categories.map((category) => ({ category, votes: byCategory.get(category) ?? 0 }))
    .filter((entry) => entry.votes > 0).sort((a, b) => b.votes - a.votes);
  const leaders = ranked[0]?.category === MIXED_CATEGORY ? ranked.slice(0, 1)
    : ranked.filter((entry) => entry.category !== MIXED_CATEGORY).slice(0, 3);
  const total = [...byCount.keys()].sort((a, b) =>
    byCount.get(b)! - byCount.get(a)! ||
    Math.abs(a - ROOM_QUESTIONS) - Math.abs(b - ROOM_QUESTIONS) || a - b,
  )[0] ?? ROOM_QUESTIONS;
  return { total, voting: { categories, counts, maxCount, leaders, voters, mine: null } };
}

export function roomAnswer(room: Room, ticket: string, index: number, choice: number, now: number, pin?: MapPoint): boolean {
  const player = room.players.find((p) => p.ticket === ticket);
  if (!player) throw new GameError("unauthorized");
  if (room.index !== index) throw new GameError("wrong_question");
  if (!!room.questions[index]?.map !== !!pin) throw new GameError("bad_request");
  if (player.choice === choice && player.pin?.x === pin?.x && player.pin?.y === pin?.y) return false;
  if (now < room.startsAt || phase(room, now) !== "question" || player.choice !== null) throw new GameError("no_open_question");
  player.choice = choice;
  if (pin) player.pin = pin;
  player.elapsedMs = now - room.startsAt;
  if (point(room, player)) {
    player.fastestMs = Math.min(player.fastestMs ?? Infinity, player.elapsedMs);
  }
  return true;
}

// Keep two numbers per player instead of a question history. Removing a player
// also removes them from contention. A rematch starts with fresh participants.
function awards(players: Participant[]): RoomAward[] {
  const result: RoomAward[] = [];
  const fastest = Math.min(...players.map(p => p.fastestMs ?? Infinity));
  if (Number.isFinite(fastest)) {
    result.push({ kind: "fastest", value: fastest, names: players.filter(p => p.fastestMs === fastest).map(p => p.name) });
  }
  const most = Math.max(...players.map(p => p.upsets ?? 0));
  if (most > 0) {
    result.push({ kind: "upset", value: most, names: players.filter(p => p.upsets === most).map(p => p.name) });
  }
  return result;
}

/** Post points only after a reveal so the public standings don't give away the answer. */
function point(room: Room, player: Participant): number {
  const q = room.questions[room.index];
  if (q?.map) return Number(!!player.pin && distanceKm(q.map, player.pin) <= mapRadius(q.map.region));
  return Number(player.choice === q?.answer);
}

export function advanceRoom(room: Room, host: string, index: number, now: number, draw?: { bank: Bank; rng: Rng; history?: string[]; maps?: (count: number) => Room["questions"] }): void {
  if (host !== room.host) throw new GameError("unauthorized");
  if (room.index !== index) throw new GameError("wrong_question");
  if (!room.players.length) throw new GameError("bad_request", "Vänta på en spelare.");
  const current = phase(room, now);
  if (current === "finished" || current === "question") throw new GameError("not_your_turn");
  if (current === "lobby" && room.voting) {
    if (!room.quiz) {
      const { total, voting } = tally(room);
      const categories = voting!.leaders.map((entry) => entry.category).filter((name) => name !== MIXED_CATEGORY);
      // The first draw was made for the host's language alone.
      const history = [...(draw?.history ?? []), ...(room.seen ?? [])];
      // Only a host opt-in affects the mix. Draw exactly the ordinary questions
      // we need so replacing a slot cannot remove a winning category.
      const maps = room.maps ? draw?.maps?.(Math.max(1, Math.round(total * .4))) ?? [] : [];
      if (maps.length || categories.length || total !== room.questions.length || roomLanguages(room).length > 1 || (history.length && draw)) {
        if (!draw) throw new Error("Starting a voted room requires a question bank");
        room.questions = pickQuestions(draw.bank, new Set(room.voting.blocked), draw.rng, total - maps.length, categories, history);
        // Space the landmarks evenly, including when a long round exhausts the map bank.
        maps.forEach((question, i) => {
          room.questions.splice(Math.floor((i + .5) * total / maps.length), 0, question);
        });
      }
    }
    delete room.voting;
    for (const player of room.players) delete player.vote;
  }
  // Only award an upset against another actual guess, not a room of timeouts.
  if (current === "reveal" && room.players.filter(p => p.choice !== null).length > 1) {
    const correct = room.players.filter(p => point(room, p));
    if (correct.length === 1) correct[0]!.upsets = (correct[0]!.upsets ?? 0) + 1;
  }
  for (const player of room.players) {
    player.score += point(room, player);
    player.choice = null;
    delete player.pin;
    delete player.elapsedMs;
  }
  room.index++;
  // Only a question shown to the players counts. Editing the lobby or cancelling
  // a long round leaves all unplayed questions available for the next draw.
  const shown = room.questions[room.index];
  if (shown?.id) (room.seen ??= []).push(shown.id);
  if (shown?.map) (room.mapSeen ??= []).push(shown.map.key);
  const yearIndex = shown?.yearIndex;
  if (yearIndex !== undefined) {
    const seen = room.yearSeen ??= [];
    if (seen.length >= YEAR_QUIZ_SIZE) seen.length = 0;
    seen.push(yearIndex);
  }
  // Broadcast the whole question once. Clients animate against this clock, including on reconnect.
  room.startsAt = now + TOPIC_INTRO_MS;
}

/** Reuse the same sorted board for all screens without copying another player's answer. */
export const yearQuizTitle = (language: Language) => language === "en" ? "2026 in review" : "Året 2026";

export function roomPersonalView(room: Room, view: RoomView, me?: Participant, bankIn?: (language: Language) => Bank, host = false): RoomView {
  let q = room.questions[room.index];
  const language = me?.language ?? roomLanguage(room);
  const title = room.quiz?.kind === "2026" ? yearQuizTitle(language) : room.quiz?.title;
  // The view carries the room's language. A guest with another one gets the same question and option order in theirs.
  const own = me?.ticket !== room.host && me?.language && me.language !== roomLanguage(room) && q?.id && q.order
    ? bankIn?.(me.language).byId.get(q.id) : undefined;
  if (q?.translation && view.question && language !== roomLanguage(room)) {
    const { question, options, explanation } = q.translation;
    q = { ...q, details: q.details && { ...q.details, explanation } };
    view = { ...view, question: { ...view.question, topic: q.map ? mapTopic(q.map.region, language) : title!, question, options: [...options] } };
  } else if (own && q && view.question) {
    const options = q.order!.map((i) => own.options[i]!);
    q = { ...q, details: q.details && { ...q.details, explanation: own.explanation ?? null } };
    view = { ...view, question: { ...view.question, topic: own.topic, question: own.question, options } };
  }
  const { details: _private, yourElapsedMs: _time, quiz: _quiz, mapUnsupported: _unsupported, voting, map, ...common } = view;
  const disclose = view.phase === "reveal" || (!map && me?.choice != null);
  return {
    ...common, language, you: me?.name ?? null, choice: me?.choice ?? null,
    ...(host && view.mapAvailable === false && {
      mapUnsupported: room.players.filter(p => needsMapUpdate(room, p)).map(p => p.name),
    }),
    ...(room.quiz && { quiz: { kind: room.quiz.kind, title: title!, ...(host && { id: room.quiz.id }) } }),
    ...(map && q?.map && { map: {
      region: map.region, radiusKm: map.radiusKm, ...(me?.pin && { pin: me.pin }),
      ...(map.target && { target: { ...map.target, name: q.map[language] }, guesses: map.guesses }),
    } }),
    yourAnswerCorrect: me?.choice == null || !disclose ? null : !!point(room, me),
    ...(me?.choice != null && me.elapsedMs != null ? { yourElapsedMs: me.elapsedMs } : {}),
    ...(voting ? { voting: { ...voting, mine: me?.vote ?? null } } : {}),
    ...(q?.details && disclose ? { details: q.details } : {}),
  };
}

export function roomView(room: Room, now: number, ticket?: string, bankIn?: (language: Language) => Bank): RoomView {
  const current = phase(room, now);
  const q = room.questions[room.index];
  const me = room.players.find((p) => p.ticket === ticket);
  const players = room.players.map((p) => ({
    name: p.name,
    score: p.score + (current === "reveal" ? point(room, p) : 0),
    ...(current === "reveal" ? { choice: p.choice } : {}),
  })).sort((a, b) => b.score - a.score);
  return roomPersonalView(room, {
    code: room.code, game: room.game ?? 1, phase: current, index: room.index, ...tally(room),
    serverNow: now, players, answered: room.players.filter((p) => p.choice !== null).length,
    ...(room.voting && !room.quiz && { mapAvailable: mapsAvailable(room) }),
    ...(room.maps && { maps: true }),
    ...(q?.map && { map: {
      region: q.map.region, radiusKm: mapRadius(q.map.region),
      ...(current === "reveal" && {
        target: { x: q.map.x, y: q.map.y, name: q.map[roomLanguage(room)] },
        guesses: room.players.flatMap(p => p.pin ? [{
          x: p.pin.x, y: p.pin.y, name: p.name, km: distanceKm(p.pin, q.map!), correct: !!point(room, p),
        }] : []).sort((a, b) => a.km - b.km),
      }),
    } }),
    ...(current === "finished" ? { awards: awards(room.players) } : {}),
    you: null, choice: null, yourAnswerCorrect: null,
    question: q ? {
      round: 0, index: room.index, total: room.questions.length, category: q.category,
      topic: q.topic, question: q.question, options: [...q.options], startsAt: room.startsAt,
      timeLimitMs: duration(room), serverNow: now,
    } : null,
    correctChoice: current === "reveal" && !q?.map ? q!.answer : null,
  }, me, bankIn, ticket === room.host);
}
