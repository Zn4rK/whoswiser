import { SqliteDurableObject } from "durable-db/db";
import {
  clearQuarantine,
  GameError,
  newQuestionStats,
  recordAnswer,
  recordReport,
  toStatsView,
  type AdminQuestion,
  type AnswerSample,
  type Language,
  type Question,
  type QuestionStats,
  type QuestionStatsView,
  type ReportReason,
} from "@whoswiser/shared";
import { bankSv } from "./catalog";
import { needsReview, toAdminQuestion, type ReportNote } from "./admin";
import { directoryStub, userStub, type Env } from "./env";
import { attempt, type Result } from "./result";

/**
 * One shard of the global question statistics (see STATS_SHARDS in env.ts).
 * Each question is one JSON document; the math is in @whoswiser/shared.
 */
export class StatsDO extends SqliteDurableObject<Env> {
  migrations = {
    "0001_stats": { chunks: [[
      "CREATE TABLE IF NOT EXISTS question_stats (question_id TEXT PRIMARY KEY, stats TEXT NOT NULL)",
      "CREATE TABLE IF NOT EXISTS report_notes (question_id TEXT NOT NULL, reason TEXT NOT NULL, note TEXT NOT NULL, at INTEGER NOT NULL)",
    ]] },
    "0002_notes_by_question": { chunks: [["CREATE INDEX IF NOT EXISTS notes_by_question ON report_notes (question_id, at DESC)"]] },
    "0003_note_author": { chunks: [["ALTER TABLE report_notes ADD COLUMN user_id TEXT"]] },
    "0004_note_language": { chunks: [["ALTER TABLE report_notes ADD COLUMN language TEXT"]] },
  };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => this.ensureMigrations());
  }

  /** Records an answer and returns the difficulty the player was measured against. */
  record(questionId: string, sample: AnswerSample): { b: number; view: QuestionStatsView } {
    const stats = this.load(questionId);
    const b = recordAnswer(stats, sample);
    this.save(questionId, stats);
    return { b, view: toStatsView(stats, false) };
  }

  peek(questionId: string): QuestionStatsView {
    return toStatsView(this.load(questionId), false);
  }

  async report(questionId: string, reason: ReportReason, note: string, userId: string, language: Language): Promise<void> {
    if (note && !await userStub(this.env, userId).profile()) return;
    const stats = this.load(questionId);
    const was = stats.quarantined;
    recordReport(stats, reason);
    this.save(questionId, stats);
    if (note) this.sql.exec("INSERT INTO report_notes (question_id, reason, note, at, user_id, language) VALUES (?, ?, ?, ?, ?, ?)", questionId, reason, note, Date.now(), userId, language);
    if (stats.quarantined && !was) await directoryStub(this.env).setQuarantined(questionId, true);
  }

  /** Difficulty and review totals are anonymous. Free text is specific to its author. */
  eraseReport(userId: string, questionId: string): void {
    this.sql.exec("DELETE FROM report_notes WHERE user_id = ? AND question_id = ?", userId, questionId);
  }

  /** Everything in this shard a reviewer should look at. */
  review(): AdminQuestion[] {
    return this.sql
      .exec<{ question_id: string; stats: string }>("SELECT question_id, stats FROM question_stats")
      .toArray()
      .flatMap((row) => {
        const question = bankSv.byId.get(row.question_id);
        return question ? [toAdminQuestion(question, JSON.parse(row.stats) as QuestionStats, this.notes(row.question_id))] : [];
      })
      .filter(needsReview);
  }

  async clear(questionId: string): Promise<Result<AdminQuestion>> {
    const loaded = attempt(() => [this.question(questionId), this.load(questionId)] as const);
    if (!loaded.ok) return loaded;
    const [question, stats] = loaded.value;
    clearQuarantine(stats);
    this.save(questionId, stats);
    await directoryStub(this.env).setQuarantined(questionId, false);
    return { ok: true, value: toAdminQuestion(question, stats, this.notes(questionId)) };
  }

  private question(questionId: string): Question {
    const question = bankSv.byId.get(questionId);
    if (!question) throw new GameError("not_found", "Unknown question");
    return question;
  }

  private load(questionId: string): QuestionStats {
    const row = this.sql.exec<{ stats: string }>("SELECT stats FROM question_stats WHERE question_id = ?", questionId).toArray()[0];
    return row ? (JSON.parse(row.stats) as QuestionStats) : newQuestionStats(this.question(questionId));
  }

  private save(questionId: string, stats: QuestionStats): void {
    this.sql.exec("INSERT OR REPLACE INTO question_stats (question_id, stats) VALUES (?, ?)", questionId, JSON.stringify(stats));
  }

  private notes(questionId: string): ReportNote[] {
    return this.sql
      .exec<{ reason: ReportReason; note: string; at: number; language: string | null }>("SELECT reason, note, at, language FROM report_notes WHERE question_id = ? ORDER BY at DESC LIMIT 50", questionId)
      .toArray()
      .map(({ language, ...row }) => ({ ...row, ...(language && { language }) }));
  }
}
