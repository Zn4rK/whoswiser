import { SqliteDurableObject } from "durable-db/db";
import {
  applyAnswer,
  buildProfile,
  GameError,
  newSkillRow,
  type DuelView,
  type ProfileView,
  type ReportRequest,
  type ReportResult,
  type ScopeTally,
  type SkillRow,
  type User,
} from "@whoswiser/shared";
import { bankSv } from "@whoswiser/shared/bank";
import { ladderStub, type Env } from "./env";
import { attempt, type Result } from "./result";

export interface AnswerLog {
  questionId: string;
  category: string;
  scope: "se" | "nordic" | "global";
  correct: boolean;
  ms: number;
  mode: "duel" | "pool";
  at: number;
}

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

  /** DuelDO pushes the player's view here after every change, so the home screen is one read. */
  putDuel(view: DuelView): void {
    this.sql.exec("INSERT OR REPLACE INTO duels (duel_id, view, updated_at) VALUES (?, ?, ?)", view.id, JSON.stringify(view), view.updatedAt);
  }

  listDuels(): DuelView[] {
    return this.sql
      .exec<{ view: string }>("SELECT view FROM duels ORDER BY updated_at DESC LIMIT 60")
      .toArray()
      .map((row) => JSON.parse(row.view) as DuelView);
  }

  seen(): string[] {
    return this.sql.exec<{ question_id: string }>("SELECT question_id FROM seen").toArray().map((row) => row.question_id);
  }

  addSeen(questionIds: string[]): void {
    for (const id of questionIds) this.sql.exec("INSERT OR IGNORE INTO seen (question_id) VALUES (?)", id);
  }

  finishPoolSet(setId: string, questionIds: string[]): void {
    this.sql.exec("INSERT OR IGNORE INTO pool_played (set_id, finished_at) VALUES (?, ?)", setId, Date.now());
    this.addSeen(questionIds);
  }

  startPoolSet(setId: string): void {
    this.sql.exec("INSERT OR IGNORE INTO pool_started (set_id, started_at) VALUES (?, ?)", setId, Date.now());
  }

  /** Everything needed to choose the player's next set, in one read. */
  poolState(): { played: string[]; started: string[]; seen: string[] } {
    const ids = (table: string) => this.sql.exec<{ set_id: string }>(`SELECT set_id FROM ${table}`).toArray().map((row) => row.set_id);
    return { played: ids("pool_played"), started: ids("pool_started"), seen: this.seen() };
  }

  /** The player's skill θ in a category; 0 until they have played it. */
  skill(category: string): number {
    return this.skillRow(category).theta;
  }

  /** Logs an answer and moves the category skill against the question's difficulty `b`. */
  recordAnswer(log: AnswerLog, b: number): void {
    this.sql.exec(
      "INSERT INTO answers (question_id, category, scope, correct, ms, mode, at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      log.questionId, log.category, log.scope, log.correct ? 1 : 0, log.ms, log.mode, log.at,
    );
    const row = this.skillRow(log.category);
    applyAnswer(row, log.correct, log.ms, b);
    this.sql.exec("INSERT OR REPLACE INTO skills (category, theta, answers, correct, total_ms) VALUES (?, ?, ?, ?, ?)", row.category, row.theta, row.answers, row.correct, row.totalMs);
    const userId = this.profile()?.id;
    if (userId) this.ctx.waitUntil(ladderStub(this.env).put(userId, { category: row.category, theta: row.theta, answers: row.answers }));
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
