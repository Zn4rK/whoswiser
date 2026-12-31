import { SqliteDurableObject } from "durable-db/db";
import {
  applyAnswer,
  buildProfile,
  GameError,
  MAX_SAVED_QUIZZES,
  newSkillRow,
  POOL_SET_SIZE,
  type DuelView,
  type Language,
  type ProfileView,
  type Progress,
  type ReportRequest,
  type ReportResult,
  type SaveQuiz,
  type SavedQuiz,
  type ScopeTally,
  type SkillRow,
  type User,
} from "@whoswiser/shared";
import { bankSv, lookupSet, resumable } from "./catalog";
import { stockholmDate } from "./daily";
import { directoryStub, duelStub, ladderStub, roomStub, setStub, socialStub, statsStub, type Env } from "./env";
import { attempt, type Result } from "./result";

export interface AnswerLog {
  questionId: string;
  category: string;
  scope: "se" | "nordic" | "global";
  correct: boolean;
  ms: number;
  mode: "duel" | "pool";
  pool?: { setId: string; answered: number };
  at: number;
}

type Cleanup = {
  kind: "ladder" | "duel" | "room" | "set" | "report";
  target: string;
  owner: string;
};

/** One per player: profile, an index of their duels, seen questions, finished pool sets, every answer and the skill per category. */
export class UserDO extends SqliteDurableObject<Env> {
  migrations = {
    "0001_user": { chunks: [[
      "CREATE TABLE IF NOT EXISTS profile (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL)",
      "CREATE TABLE IF NOT EXISTS duels (duel_id TEXT PRIMARY KEY, view TEXT NOT NULL, updated_at INTEGER NOT NULL)",
      "CREATE TABLE IF NOT EXISTS seen (question_id TEXT PRIMARY KEY)",
      "CREATE TABLE IF NOT EXISTS pool_played (set_id TEXT PRIMARY KEY, finished_at INTEGER NOT NULL)",
      "CREATE TABLE IF NOT EXISTS pool_started (set_id TEXT PRIMARY KEY, started_at INTEGER NOT NULL)",
      "CREATE TABLE IF NOT EXISTS answers (id INTEGER PRIMARY KEY AUTOINCREMENT, question_id TEXT NOT NULL, category TEXT NOT NULL, scope TEXT NOT NULL, correct INTEGER NOT NULL, ms INTEGER NOT NULL, mode TEXT NOT NULL, at INTEGER NOT NULL)",
      "CREATE INDEX IF NOT EXISTS answers_by_question ON answers (question_id)",
      "CREATE TABLE IF NOT EXISTS skills (category TEXT PRIMARY KEY, theta REAL NOT NULL, answers INTEGER NOT NULL, correct INTEGER NOT NULL, total_ms INTEGER NOT NULL)",
      "CREATE TABLE IF NOT EXISTS reports (question_id TEXT PRIMARY KEY, reason TEXT NOT NULL, note TEXT NOT NULL, at INTEGER NOT NULL)",
    ]] },
    "0002_duels_by_update": { chunks: [["CREATE INDEX IF NOT EXISTS duels_by_update ON duels (updated_at DESC)"]] },
    "0003_account_cleanup": { chunks: [[
      "CREATE TABLE hosted_rooms (code TEXT PRIMARY KEY)",
      "CREATE TABLE erase_queue (kind TEXT NOT NULL, target TEXT NOT NULL, owner TEXT NOT NULL, retry_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kind, target))",
      "CREATE INDEX erase_queue_by_retry ON erase_queue (retry_at)",
    ]] },
    "0004_progress": { chunks: [[
      "ALTER TABLE pool_played ADD COLUMN score INTEGER",
      "ALTER TABLE pool_played ADD COLUMN time_ms INTEGER",
      "CREATE INDEX pool_records ON pool_played (score DESC, time_ms, finished_at)",
      "DELETE FROM pool_started WHERE set_id IN (SELECT set_id FROM pool_played)",
      "ALTER TABLE pool_started ADD COLUMN answered INTEGER",
      "ALTER TABLE pool_started ADD COLUMN active_at INTEGER",
    ]] },
    "0005_display_name": { chunks: [[
      "ALTER TABLE profile ADD COLUMN name_window INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE profile ADD COLUMN name_changes INTEGER NOT NULL DEFAULT 0",
      "CREATE TABLE name_sync (target TEXT PRIMARY KEY, retry_at INTEGER NOT NULL DEFAULT 0)",
    ]] },
    "0006_saved_quizzes": { chunks: [[
      "CREATE TABLE saved_quizzes (id TEXT PRIMARY KEY, data TEXT NOT NULL)",
    ]] },
    "0007_room_history": { chunks: [[
      "CREATE TABLE room_history (kind TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY (kind, item))",
    ]] },
  };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => this.ensureMigrations());
  }

  create(user: User): User {
    this.sql.exec("INSERT OR REPLACE INTO profile (id, name, created_at) VALUES (?, ?, ?)", user.id, user.name, Date.now());
    return user;
  }

  profile(): User | null {
    const row = this.sql.exec<{ id: string; name: string }>("SELECT id, name FROM profile LIMIT 1").toArray()[0];
    return row ? { id: row.id, name: row.name } : null;
  }

  async rename(name: string, account: boolean): Promise<Result<User>> {
    const result = attempt(() => {
      const owner = this.profile();
      if (!owner) throw new GameError("unauthorized");
      if (owner.name === name) return owner;
      const now = Date.now();
      this.ctx.storage.transactionSync(() => {
        // Bound fan-out to friends and active games. Retrying the same save is free.
        const changed = this.sql.exec(`UPDATE profile SET name=?,
          name_changes=CASE WHEN name_window<=? THEN 1 ELSE name_changes+1 END,
          name_window=CASE WHEN name_window<=? THEN ? ELSE name_window END
          WHERE name_window<=? OR name_changes<5`, name, now, now, now + 60_000, now);
        if (!changed.rowsWritten) throw new GameError("social_limit");
        if (account) this.sql.exec("INSERT OR REPLACE INTO name_sync(target) VALUES('friends')");
        this.sql.exec(`INSERT OR REPLACE INTO name_sync(target)
          SELECT duel_id FROM duels WHERE json_extract(view,'$.status') IN ('open','active')
          ORDER BY updated_at DESC`);
      });
      return { id: owner.id, name };
    });
    if (result.ok && this.hasNameUpdates()) {
      await this.ctx.storage.setAlarm(Date.now() + 1000);
      await this.syncNames();
      // Avoid waking a settled profile. Erasure has its own jobs on the same alarm.
      if (this.profile() && !this.hasNameUpdates()) await this.ctx.storage.deleteAlarm();
    }
    return result;
  }

  private hasNameUpdates(): boolean {
    return this.sql.exec("SELECT 1 FROM name_sync LIMIT 1").toArray().length > 0;
  }

  // Serialize only the outgoing updates. A duel writes back to both UserDOs, so
  // blocking incoming RPCs here would deadlock. A later edit supersedes any retry.
  private syncing: Promise<void> = Promise.resolve();
  private async syncNames(): Promise<void> {
    const batch = this.syncing.then(async () => {
      const user = this.profile();
      if (!user) return;
      const jobs = this.sql.exec<{ target: string }>(
        "SELECT target FROM name_sync WHERE retry_at<=? ORDER BY rowid LIMIT 8", Date.now()).toArray();
      await Promise.all(jobs.map(async ({ target }) => {
        try {
          if (target === "friends") await socialStub(this.env).rename(user.id, user.name);
          else await duelStub(this.env, target).rename(user);
          if (this.profile()?.name === user.name) this.sql.exec("DELETE FROM name_sync WHERE target=?", target);
        } catch {
          if (this.profile()?.name === user.name) this.sql.exec("UPDATE name_sync SET retry_at=? WHERE target=?", Date.now() + 60_000, target);
        }
      }));
    });
    this.syncing = batch;
    try { await batch; }
    finally { if (this.syncing === batch) this.syncing = Promise.resolve(); }
  }

  // Only this player's Durable Object is consulted. Never resolve a supplied
  // quiz id globally or accept an owner id from a client.
  listQuizzes(): SavedQuiz[] {
    return this.sql.exec<{ data: string }>("SELECT data FROM saved_quizzes ORDER BY rowid DESC")
      .toArray().map(row => JSON.parse(row.data));
  }

  savedQuiz(id: string): Result<SavedQuiz> {
    return attempt(() => {
      const row = this.sql.exec<{ data: string }>("SELECT data FROM saved_quizzes WHERE id=?", id).toArray()[0];
      if (!row) throw new GameError("not_found");
      return JSON.parse(row.data) as SavedQuiz;
    });
  }

  saveQuiz(input: SaveQuiz): Result<SavedQuiz> {
    return attempt(() => {
      if (!this.profile()) throw new GameError("unauthorized");
      if (input.id) {
        if (!this.sql.exec("SELECT 1 FROM saved_quizzes WHERE id=?", input.id).toArray().length) throw new GameError("not_found");
      } else if (this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM saved_quizzes").one().n >= MAX_SAVED_QUIZZES) {
        throw new GameError("bad_request");
      }
      const quiz = { ...input, id: input.id ?? crypto.randomUUID() };
      this.sql.exec("INSERT OR REPLACE INTO saved_quizzes (id, data) VALUES (?, ?)", quiz.id, JSON.stringify(quiz));
      return quiz;
    });
  }

  deleteQuiz(id: string): void {
    this.sql.exec("DELETE FROM saved_quizzes WHERE id=?", id);
  }

  // Store only the ids actually shown. Replacing moves a repeated item to the
  // end of its rotation without keeping opponents, guesses or the room code.
  rememberRoomQuestion(kind: "regular" | "map" | "year", item: string): void {
    this.sql.exec("INSERT OR REPLACE INTO room_history SELECT ?, ? WHERE EXISTS (SELECT 1 FROM profile)", kind, item);
  }

  roomHistory() {
    const seen: string[] = [], mapSeen: string[] = [], yearSeen: number[] = [];
    for (const { kind, item } of this.sql.exec<{ kind: string; item: string }>("SELECT kind, item FROM room_history ORDER BY rowid")) {
      if (kind === "regular") seen.push(item);
      else if (kind === "map") mapSeen.push(item);
      else yearSeen.push(Number(item));
    }
    return { seen, mapSeen, yearSeen };
  }

  trackRoom(code: string): boolean {
    if (!this.profile()) return false;
    this.sql.exec("INSERT OR IGNORE INTO hosted_rooms VALUES (?)", code);
    return true;
  }

  forgetRoom(code: string): void {
    this.sql.exec("DELETE FROM hosted_rooms WHERE code = ?", code);
  }

  /** Remove local data atomically, retaining only the addresses needed to erase remote copies. */
  async erase(userId: string): Promise<void> {
    await this.ctx.blockConcurrencyWhile(async () => {
      if (this.profile()?.id !== userId) return;
      await this.ctx.storage.setAlarm(Date.now() + 1000);
      this.ctx.storage.transactionSync(() => {
        this.sql.exec(`INSERT OR IGNORE INTO erase_queue (kind, target, owner)
          SELECT 'ladder', '', id FROM profile
          UNION ALL SELECT 'room', code, ? FROM hosted_rooms
          UNION ALL SELECT 'duel', duel_id, ? FROM duels
          UNION ALL SELECT 'set', set_id, ? FROM pool_started
          UNION ALL SELECT 'set', set_id, ? FROM pool_played`,
          userId, userId, userId, userId);
        // A Durable Object accepts at most five terms per compound SELECT.
        this.sql.exec("INSERT OR IGNORE INTO erase_queue (kind, target, owner) SELECT 'report', question_id, ? FROM reports WHERE note != ''", userId);
        for (const table of ["profile", "name_sync", "hosted_rooms", "room_history", "saved_quizzes", "duels", "pool_started", "pool_played", "seen", "answers", "skills", "reports"]) {
          this.sql.exec(`DELETE FROM ${table}`);
        }
      });
    });
  }

  /** A long match history may exceed one invocation's RPC limit. Each operation is idempotent. */
  async alarm(): Promise<void> {
    const jobs = this.sql.exec<Cleanup>("SELECT kind, target, owner FROM erase_queue WHERE retry_at <= ? ORDER BY retry_at, rowid LIMIT 8", Date.now()).toArray();
    // Keep an alarm even if the worker shuts down partway through the batch.
    await this.ctx.storage.setAlarm(Date.now() + 60_000);
    await Promise.all(jobs.map(async ({ kind, target, owner }) => {
      try {
        switch (kind) {
          case "ladder": await ladderStub(this.env).erase(owner); break;
          case "duel": await duelStub(this.env, target).erase(owner); break;
          case "room": await roomStub(this.env, target).erase(owner); break;
          case "set": await setStub(this.env, target).erase(owner); break;
          case "report": await statsStub(this.env, target).eraseReport(owner, target); break;
        }
        this.sql.exec("DELETE FROM erase_queue WHERE kind = ? AND target = ?", kind, target);
      } catch {
        // A failing target shouldn't delay work on healthy objects.
        console.warn("Account cleanup will retry", kind);
        this.sql.exec("UPDATE erase_queue SET retry_at = ? WHERE kind = ? AND target = ?", Date.now() + 60_000, kind, target);
      }
    }));
    await this.syncNames();
    const next = this.sql.exec<{ retry_at: number }>(
      "SELECT retry_at FROM erase_queue UNION ALL SELECT retry_at FROM name_sync ORDER BY retry_at LIMIT 1").toArray()[0];
    if (next) await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, next.retry_at));
    else await this.ctx.storage.deleteAlarm();
  }

  /** DuelDO pushes the player's view here after every change, so the home screen is one read. */
  async putDuel(view: DuelView): Promise<void> {
    const owner = this.profile();
    if (!owner) {
      // Creation of a duel or rematch may have been in flight when the account was erased.
      this.sql.exec("INSERT OR IGNORE INTO erase_queue (kind, target, owner) VALUES ('duel', ?, ?)", view.id, view.players[view.you]!.id);
      await this.ctx.storage.setAlarm(Date.now() + 1000);
      return;
    }
    // Streamed answers can reach the player while a previous index update is in flight.
    const saved = this.sql.exec(`INSERT INTO duels (duel_id, view, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(duel_id) DO UPDATE SET view = excluded.view, updated_at = excluded.updated_at
      WHERE excluded.updated_at >= duels.updated_at`, view.id, JSON.stringify(view), view.updatedAt);
    // A duel created concurrently may have read the previous name before it was indexed.
    if (saved.rowsWritten && view.status !== "finished" && view.players[view.you]!.name !== owner.name) {
      this.sql.exec("INSERT OR IGNORE INTO name_sync(target) VALUES(?)", view.id);
      await this.ctx.storage.setAlarm(Date.now() + 1000);
    }
  }

  forgetDuel(duelId: string): void {
    this.sql.exec("DELETE FROM duels WHERE duel_id = ?", duelId);
  }

  listDuels(): DuelView[] {
    return this.sql
      .exec<{ view: string }>("SELECT view FROM duels ORDER BY updated_at DESC LIMIT 60")
      .toArray()
      .map((row) => {
        const view = JSON.parse(row.view) as DuelView;
        // Old home indexes may still offer solo play before a friend accepts.
        if (view.status === "open") {
          view.action = "wait";
          view.categoryChoices = [];
          view.deadline = null;
        }
        return view;
      });
  }

  seen(): string[] {
    return this.sql.exec<{ question_id: string }>("SELECT question_id FROM seen").toArray().map((row) => row.question_id);
  }

  addSeen(questionIds: string[]): void {
    if (!this.profile()) return;
    for (const id of questionIds) this.sql.exec("INSERT OR IGNORE INTO seen (question_id) VALUES (?)", id);
  }

  finishPoolSet(setId: string, questionIds: string[], entry?: { score: number; timeMs: number }): void {
    if (!this.profile()) return;
    this.sql.exec("INSERT OR IGNORE INTO pool_played (set_id, finished_at, score, time_ms) VALUES (?, ?, ?, ?)",
      setId, Date.now(), entry?.score ?? null, entry?.timeMs ?? null);
    this.sql.exec("DELETE FROM pool_started WHERE set_id = ?", setId);
    this.addSeen(questionIds);
  }

  startPoolSet(setId: string): boolean {
    if (!this.profile()) return false;
    this.sql.exec(`INSERT OR IGNORE INTO pool_started (set_id, started_at, answered)
      SELECT ?, ?, 0 WHERE NOT EXISTS (SELECT 1 FROM pool_played WHERE set_id = ?)`, setId, Date.now(), setId);
    return true;
  }

  /** The category picker needs only set ids, even after thousands of questions. */
  poolSets(): { played: string[]; started: string[] } {
    const ids = (table: "pool_played" | "pool_started") =>
      this.sql.exec<{ set_id: string }>(`SELECT set_id FROM ${table} WHERE set_id NOT LIKE 'daily-%'`).toArray().map((row) => row.set_id);
    return { played: ids("pool_played"), started: ids("pool_started") };
  }

  /** Choosing a new set also requires the player's question history. */
  poolState(): { played: string[]; started: string[]; seen: string[] } {
    return { ...this.poolSets(), seen: this.seen() };
  }

  /** Existing indexes only recorded which sets were finished. Upgrade one per visit
   * without fanning a home request out to every SetDO in a player's history. */
  private async restoreScore(userId: string, setId: string): Promise<void> {
    const record = await setStub(this.env, setId).score(userId);
    this.sql.exec("UPDATE pool_played SET score = ?, time_ms = ? WHERE set_id = ? AND score IS NULL",
      record?.score ?? -1, record?.timeMs ?? 0, setId);
  }

  private async latestRun(userId: string, language: Language): Promise<Progress["resume"]> {
    const pending = this.sql.exec<{ id: string; answered: number | null }>(`
      SELECT set_id AS id, answered FROM pool_started WHERE set_id NOT LIKE 'daily-%'
      ORDER BY COALESCE(active_at, started_at) DESC, rowid DESC`).toArray();
    if (!pending.length) return null;
    const blocked = new Set(await directoryStub(this.env).quarantined());
    for (const run of pending) {
      const set = resumable(run.id, language);
      if (!set || set.questionIds.some(id => blocked.has(id))) continue;
      const answered = run.answered ?? await setStub(this.env, run.id).progress(run.id, userId);
      if (answered >= set.questionIds.length) continue;
      return { setId: set.id, number: set.number, category: set.category, questionCount: set.questionIds.length, answered };
    }
    return null;
  }

  /** The home only needs aggregate stats, never question history, a ladder read or a room. */
  async progress(language: Language): Promise<Progress | null> {
    const user = this.profile();
    if (!user) return null;
    const missing = this.sql.exec<{ id: string }>(
      "SELECT set_id AS id FROM pool_played WHERE score IS NULL LIMIT 1",
    ).toArray()[0];
    if (missing) await this.restoreScore(user.id, missing.id);
    const resume = await this.latestRun(user.id, language);
    if (!this.profile()) return null;
    const totals = this.sql.exec<{ answered: number; correct: number }>(
      "SELECT COALESCE(SUM(answers), 0) AS answered, COALESCE(SUM(correct), 0) AS correct FROM skills",
    ).one();
    const record = this.sql.exec<{ setId: string; score: number; timeMs: number }>(`
      SELECT set_id AS setId, score, time_ms AS timeMs FROM pool_played
      WHERE score >= 0 ORDER BY score DESC, time_ms, finished_at LIMIT 1`).toArray()[0];
    const best = record ? {
      ...record, questionCount: POOL_SET_SIZE, category: lookupSet(record.setId)?.category ?? null,
    } : null;
    // Both seats and rematches count once. Deleting a duel removes its contribution
    // automatically. The 60-row limit on the visible duel list doesn't apply here.
    const rivals = this.sql.exec<Progress["rivals"][number]>(`
      WITH completed AS (
        SELECT json_extract(view, CASE json_extract(view,'$.you') WHEN 0 THEN '$.players[1].id' ELSE '$.players[0].id' END) AS id,
          json_extract(view,'$.winner') AS winner, json_extract(view,'$.you') AS seat
        FROM duels WHERE json_extract(view,'$.status') = 'finished'
      )
      SELECT id, SUM(winner = seat) AS wins, SUM(winner = 1 - seat) AS losses, SUM(winner = 'draw') AS draws
      FROM completed WHERE id IS NOT NULL AND winner IS NOT NULL GROUP BY id`).toArray();
    const date = stockholmDate(Date.now());
    const setId = "daily-" + date;
    const completed = !!this.sql.exec("SELECT 1 FROM pool_played WHERE set_id = ?", setId).toArray().length;
    const answered = completed ? POOL_SET_SIZE : this.sql.exec<{ answered: number }>(
      "SELECT answered FROM pool_started WHERE set_id = ?", setId,
    ).toArray()[0]?.answered ?? 0;
    const ticket = { setId, number: 1, category: null, questionCount: POOL_SET_SIZE, answered };
    return { ...totals, resume, best, rivals, daily: { date, ticket, completed } };
  }

  /** The player's skill θ in a category; 0 until they have played it. */
  skill(category: string): number {
    return this.skillRow(category).theta;
  }

  /** Logs an answer and moves the category skill against the question's difficulty `b`. */
  recordAnswer(log: AnswerLog, b: number): void {
    const userId = this.profile()?.id;
    if (!userId) return;
    if (log.pool) {
      // Stats for streamed answers can arrive out of order. Never rewind progress.
      this.sql.exec(`UPDATE pool_started SET active_at = ?, answered = ?
        WHERE set_id = ? AND COALESCE(answered, 0) < ?`, log.at, log.pool.answered, log.pool.setId, log.pool.answered);
    }
    this.sql.exec(
      "INSERT INTO answers (question_id, category, scope, correct, ms, mode, at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      log.questionId, log.category, log.scope, log.correct ? 1 : 0, log.ms, log.mode, log.at,
    );
    const row = this.skillRow(log.category);
    applyAnswer(row, log.correct, log.ms, b);
    this.sql.exec("INSERT OR REPLACE INTO skills (category, theta, answers, correct, total_ms) VALUES (?, ?, ?, ?, ?)", row.category, row.theta, row.answers, row.correct, row.totalMs);
    this.ctx.waitUntil(ladderStub(this.env).put(userId, { category: row.category, theta: row.theta, answers: row.answers }));
  }

  /** One report per question, and only for a question the player has actually answered. */
  report(request: ReportRequest): Result<ReportResult> {
    return attempt(() => {
      const answered = this.sql.exec("SELECT 1 FROM answers WHERE question_id = ? LIMIT 1", request.questionId).toArray().length > 0;
      if (!answered) throw new GameError("not_answered", "You can only report a question you have answered");
      const before = this.sql.exec("SELECT 1 FROM reports WHERE question_id = ?", request.questionId).toArray().length > 0;
      if (before) return { accepted: false };
      this.sql.exec("INSERT INTO reports (question_id, reason, note, at) VALUES (?, ?, ?, ?)", request.questionId, request.reason, request.note ?? "", Date.now());
      return { accepted: true };
    });
  }

  async profileView(): Promise<ProfileView> {
    const user = this.profile();
    const rows = this.sql
      .exec<{ category: string; theta: number; answers: number; correct: number; total_ms: number }>("SELECT * FROM skills")
      .toArray()
      .map((row): SkillRow => ({ category: row.category, theta: row.theta, answers: row.answers, correct: row.correct, totalMs: row.total_ms }));
    const scopes: ScopeTally = { local: { answered: 0, correct: 0 }, global: { answered: 0, correct: 0 } };
    for (const row of this.sql.exec<{ scope: string; n: number; right: number }>("SELECT scope, COUNT(*) AS n, SUM(correct) AS right FROM answers GROUP BY scope")) {
      const tally = row.scope === "global" ? scopes.global : scopes.local;
      tally.answered += row.n;
      tally.correct += row.right;
    }
    const percentiles = user ? await ladderStub(this.env).percentiles(user.id) : {};
    return buildProfile(user?.name ?? "", bankSv.categories, rows, scopes, percentiles, false);
  }

  private skillRow(category: string): SkillRow {
    const row = this.sql.exec<{ theta: number; answers: number; correct: number; total_ms: number }>("SELECT theta, answers, correct, total_ms FROM skills WHERE category = ?", category).toArray()[0];
    return row ? { category, theta: row.theta, answers: row.answers, correct: row.correct, totalMs: row.total_ms } : newSkillRow(category);
  }
}
