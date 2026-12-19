import { DurableObject } from "cloudflare:workers";
import { CODE_ALPHABET, CODE_LENGTH, randomCode } from "@klokduell/shared";
import type { Env } from "./env";

/** A single instance for global lookups: invite code → duel id, and the set of quarantined questions. */
export class DirectoryDO extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, duel_id TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS quarantine (question_id TEXT PRIMARY KEY, since INTEGER NOT NULL);
    `);
  }

  /** Reserves a fresh code for a duel. */
  claim(duelId: string): string {
    for (;;) {
      const code = randomCode(CODE_ALPHABET, CODE_LENGTH);
      const taken = this.sql.exec("SELECT 1 FROM codes WHERE code = ?", code).toArray().length > 0;
      if (taken) continue;
      this.sql.exec("INSERT INTO codes (code, duel_id, created_at) VALUES (?, ?, ?)", code, duelId, Date.now());
      return code;
    }
  }

  lookup(code: string): string | null {
    const row = this.sql.exec<{ duel_id: string }>("SELECT duel_id FROM codes WHERE code = ?", code.toUpperCase()).toArray()[0];
    return row?.duel_id ?? null;
  }

  /** Kept here so that selecting a round is one read instead of asking every stats shard. */
  setQuarantined(questionId: string, on: boolean): void {
    if (on) this.sql.exec("INSERT OR IGNORE INTO quarantine (question_id, since) VALUES (?, ?)", questionId, Date.now());
    else this.sql.exec("DELETE FROM quarantine WHERE question_id = ?", questionId);
  }

  quarantined(): string[] {
    return this.sql.exec<{ question_id: string }>("SELECT question_id FROM quarantine").toArray().map((row) => row.question_id);
  }
}
