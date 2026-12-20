import { SqliteDurableObject, type Kysely } from "durable-db/db";
import { CODE_ALPHABET, CODE_LENGTH, randomCode } from "@whoswiser/shared";
import type { Env } from "./env";

interface Directory {
  codes: { code: string; duelId: string; createdAt: number };
  quarantine: { questionId: string; since: number };
}

/** A single instance for global lookups: invite code → duel id, and the set of quarantined questions. */
export class DirectoryDO extends SqliteDurableObject<Env> {
  private readonly directory: Kysely<Directory> = this.db;

  migrations = {
    "0001_directory": { chunks: [[
      "CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, duel_id TEXT NOT NULL, created_at INTEGER NOT NULL)",
      "CREATE TABLE IF NOT EXISTS quarantine (question_id TEXT PRIMARY KEY, since INTEGER NOT NULL)",
    ]] },
  };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => this.ensureMigrations());
  }

  /** Let the unique key settle collisions in the same statement that claims a code. */
  async claim(duelId: string): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = randomCode(CODE_ALPHABET, CODE_LENGTH);
      const inserted = await this.directory.insertInto("codes")
        .values({ code, duelId, createdAt: Date.now() })
        .onConflict((conflict) => conflict.column("code").doNothing())
        .returning("code")
        .executeTakeFirst();
      if (inserted) return inserted.code;
    }
    throw new Error("Unable to allocate an invite code");
  }

  async release(code: string, duelId: string): Promise<void> {
    this.sql.exec("DELETE FROM codes WHERE code = ? AND duel_id = ?", code, duelId);
  }

  async lookup(code: string): Promise<string | null> {
    const row = await this.directory.selectFrom("codes")
      .select("duelId").where("code", "=", code.toUpperCase()).executeTakeFirst();
    return row?.duelId ?? null;
  }

  /** Kept here so that selecting a round is one read instead of asking every stats shard. */
  async setQuarantined(questionId: string, on: boolean): Promise<void> {
    if (on) {
      await this.directory.insertInto("quarantine")
        .values({ questionId, since: Date.now() })
        .onConflict((conflict) => conflict.column("questionId").doNothing())
        .execute();
    } else {
      await this.directory.deleteFrom("quarantine").where("questionId", "=", questionId).execute();
    }
  }

  async quarantined(): Promise<string[]> {
    const rows = await this.directory.selectFrom("quarantine").select("questionId").execute();
    return rows.map((row) => row.questionId);
  }
}
