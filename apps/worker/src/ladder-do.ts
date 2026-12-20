import { SqliteDurableObject } from "durable-db/db";
import { MIN_ANSWERS_TO_RANK, percentileAmong } from "@whoswiser/shared";
import type { Env } from "./env";

export interface LadderEntry {
  category: string;
  theta: number;
  answers: number;
}

/**
 * A single instance with every player's skill per category, so a profile can say
 * how the player compares with everyone else. Only real players are in it.
 */
export class LadderDO extends SqliteDurableObject<Env> {
  migrations = {
    "0001_ladder": { chunks: [[
      "CREATE TABLE IF NOT EXISTS skills (user_id TEXT NOT NULL, category TEXT NOT NULL, theta REAL NOT NULL, answers INTEGER NOT NULL, PRIMARY KEY (user_id, category))",
      "CREATE INDEX IF NOT EXISTS skills_by_category ON skills (category, answers)",
    ]] },
  };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => this.ensureMigrations());
  }

  put(userId: string, entry: LadderEntry): void {
    this.sql.exec("INSERT OR REPLACE INTO skills (user_id, category, theta, answers) VALUES (?, ?, ?, ?)", userId, entry.category, entry.theta, entry.answers);
  }

  erase(userId: string): void {
    this.sql.exec("DELETE FROM skills WHERE user_id = ?", userId);
  }

  /** Per category: percent of the other rated players below this player. Categories without enough players are left out. */
  percentiles(userId: string): Record<string, number> {
    const result: Record<string, number> = {};
    const mine = this.sql.exec<{ category: string; theta: number }>("SELECT category, theta FROM skills WHERE user_id = ? AND answers >= ?", userId, MIN_ANSWERS_TO_RANK);
    for (const row of mine.toArray()) {
      const others = this.sql
        .exec<{ theta: number }>("SELECT theta FROM skills WHERE category = ? AND answers >= ? AND user_id != ?", row.category, MIN_ANSWERS_TO_RANK, userId)
        .toArray()
        .map((other) => other.theta);
      const percentile = percentileAmong(row.theta, others);
      if (percentile !== null) result[row.category] = percentile;
    }
    return result;
  }
}
