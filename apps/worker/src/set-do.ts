import { SqliteDurableObject } from "durable-db/db";
import {
  answeredCount,
  answerPoolQuestion,
  buildPoolResult,
  entryOf,
  GameError,
  isPending,
  isRunFinished,
  mustGet,
  newPoolRun,
  revealPoolQuestion,
  type AnswerRequest,
  type Language,
  type PoolEntry,
  type PoolResult,
  type PoolRun,
  type PoolSet,
  type QuestionEntry,
  type QuestionView,
} from "@whoswiser/shared";
import { bankIn, bankSv, catalogIn, lookupSet, resumable } from "./catalog";
import { canRevealDaily, drawDaily } from "./daily";
import { directoryStub, userStub, type Env } from "./env";
import { answerResponse, peekStats, recordAnswer } from "./record";
import { attempt, type Result } from "./result";

/**
 * One per pool set: every player's run plus the finished results the ranking is
 * computed from. The object is addressed by the set id, and a category set's id
 * starts with the category, so mixed and category sets can never share an object.
 */
export class SetDO extends SqliteDurableObject<Env> {
  migrations = {
    "0001_set": { chunks: [[
      "CREATE TABLE IF NOT EXISTS runs (user_id TEXT PRIMARY KEY, run TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS results (user_id TEXT PRIMARY KEY, score INTEGER NOT NULL, time_ms INTEGER NOT NULL, marks TEXT NOT NULL)",
      "CREATE INDEX IF NOT EXISTS results_rank ON results (score DESC, time_ms ASC)",
      "CREATE TABLE IF NOT EXISTS question_right (idx INTEGER PRIMARY KEY, players INTEGER NOT NULL)",
    ]] },
  };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => this.ensureMigrations());
  }

  progress(setId: string, userId: string): number {
    const run = this.run(userId);
    return run ? answeredCount(run) : 0;
  }

  erase(userId: string): void {
    this.ctx.storage.transactionSync(() => {
      const result = this.sql.exec<{ marks: string }>("SELECT marks FROM results WHERE user_id = ?", userId).toArray()[0];
      if (result) {
        [...result.marks].forEach((mark, idx) => {
          if (mark === "1") this.sql.exec("UPDATE question_right SET players = players - 1 WHERE idx = ?", idx);
        });
        this.sql.exec("DELETE FROM results WHERE user_id = ?", userId);
      }
      this.sql.exec("DELETE FROM runs WHERE user_id = ?", userId);
    });
  }

  async reveal(setId: string, userId: string, language: Language, entry?: QuestionEntry): Promise<Result<QuestionView>> {
    const daily = setId.startsWith("daily-");
    if (daily && !this.ctx.storage.kv.get("daily") && canRevealDaily(setId, false, Date.now())) {
      // Pin the draw on the first reveal. The recheck after the RPC handles concurrent starts.
      const blocked = await directoryStub(this.env).quarantined();
      if (!this.ctx.storage.kv.get("daily")) this.ctx.storage.kv.put("daily", drawDaily(setId, blocked));
    }
    return attempt(() => {
      const set = this.set(setId, language);
      let run = this.run(userId);
      if (daily && !canRevealDaily(setId, !!run, Date.now())) throw new GameError("not_found");
      // A stale ticket or a direct URL cannot start a local-only or retired set.
      if (!daily && !(run ? resumable(setId, language) : catalogIn(language).byId.has(setId))) throw new GameError("not_found");
      if (!run) {
        run = newPoolRun(set, userId);
        this.ctx.waitUntil(userStub(this.env, userId).startPoolSet(set.id).then((active) => {
          if (!active) this.erase(userId);
        }));
      }
      try {
        return revealPoolQuestion(run, set, bankIn(language), Date.now(), entry);
      } finally {
        this.save(set, run);
      }
    });
  }

  async answer(setId: string, userId: string, request: AnswerRequest, language: Language, stream = false): Promise<Result<Response>> {
    let fresh = false;
    const result = attempt(() => {
      const set = this.set(setId, language);
      const run = this.run(userId);
      if (!run) throw new GameError("no_open_question");
      fresh = isPending(run.slots[request.index]);
      const answered = answerPoolQuestion(run, set, request, bankIn(language), Date.now());
      if (fresh) this.save(set, run);
      return { answered, slot: run.slots[request.index]! };
    });
    if (!result.ok) return result;
    const { answered, slot } = result.value;
    const question = mustGet(bankSv, answered.questionId);
    const stats = fresh ? recordAnswer(this.env, userId, question, slot, "pool", { setId, answered: request.index + 1 })
      : peekStats(this.env, question.id);
    return { ok: true, value: await answerResponse(this.ctx, answered, stats, stream) };
  }

  /** Only real, finished runs count. A player who is first is simply alone until others play. */
  result(setId: string, userId: string, language: Language): Result<PoolResult> {
    return attempt(() => {
      const set = this.set(setId, language);
      // Only a finished result unlocks the review. Keep standings available even without a saved run.
      const row = this.sql.exec<{ score: number; time_ms: number; marks: string; run: string | null }>(
        "SELECT score, time_ms, marks, run FROM results LEFT JOIN runs USING (user_id) WHERE user_id = ?", userId,
      ).toArray()[0];
      if (!row) throw new GameError("set_not_finished");
      const run = row.run ? JSON.parse(row.run) as PoolRun : null;
      const mySlots = run?.userId === userId && run.setId === setId ? run.slots : undefined;
      const mine: PoolEntry = { score: row.score, timeMs: row.time_ms, marks: [...row.marks].map((c) => c === "1") };
      const distribution = Array<number>(set.questionIds.length + 1).fill(0);
      for (const r of this.sql.exec<{ score: number; n: number }>("SELECT score, COUNT(*) AS n FROM results GROUP BY score")) distribution[r.score] = r.n;
      const rightCounts = Array<number>(set.questionIds.length).fill(0);
      for (const r of this.sql.exec<{ idx: number; players: number }>("SELECT idx, players FROM question_right")) rightCounts[r.idx] = r.players;
      const ahead = this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM results WHERE score > ? OR (score = ? AND time_ms < ?)", mine.score, mine.score, mine.timeMs).one().n;
      const players = distribution.reduce((sum, n) => sum + n, 0);
      return buildPoolResult(set, mine, { players, distribution, rightCounts, ahead }, bankIn(language), false, mySlots);
    });
  }

  /** Old UserDO indexes only stored the set id. Read its score without computing a ranking. */
  score(userId: string) {
    return this.sql.exec<{ score: number; timeMs: number }>(
      "SELECT score, time_ms AS timeMs FROM results WHERE user_id = ?", userId,
    ).toArray()[0] ?? null;
  }

  private set(setId: string, language: Language): PoolSet {
    const set = setId.startsWith("daily-") ? this.ctx.storage.kv.get<PoolSet>("daily") : lookupSet(setId, language);
    if (!set || set.id !== setId) throw new GameError("not_found", "Unknown set");
    return set;
  }

  private run(userId: string): PoolRun | null {
    const row = this.sql.exec<{ run: string }>("SELECT run FROM runs WHERE user_id = ?", userId).toArray()[0];
    return row ? (JSON.parse(row.run) as PoolRun) : null;
  }

  private save(set: PoolSet, run: PoolRun): void {
    this.sql.exec("INSERT OR REPLACE INTO runs (user_id, run) VALUES (?, ?)", run.userId, JSON.stringify(run));
    if (!isRunFinished(run)) return;
    const recorded = this.sql.exec("SELECT 1 FROM results WHERE user_id = ?", run.userId).toArray().length > 0;
    if (recorded) return;
    const entry = entryOf(run);
    this.sql.exec("INSERT INTO results (user_id, score, time_ms, marks) VALUES (?, ?, ?, ?)", run.userId, entry.score, entry.timeMs, entry.marks.map((m) => (m ? "1" : "0")).join(""));
    entry.marks.forEach((right, idx) => {
      if (right) this.sql.exec("INSERT INTO question_right (idx, players) VALUES (?, 1) ON CONFLICT (idx) DO UPDATE SET players = players + 1", idx);
    });
    this.ctx.waitUntil(userStub(this.env, run.userId).finishPoolSet(set.id, set.questionIds, {
      score: entry.score, timeMs: entry.timeMs,
    }));
  }
}
