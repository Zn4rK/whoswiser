import { env } from "cloudflare:workers";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";

it("adopts a pre-durable-db player's storage and applies the new index once", async () => {
  const id = env.USER.idFromName(crypto.randomUUID());
  const first = env.USER.get(id);
  await runInDurableObject(first, async (_user, state) => {
    // Reproduce an existing player's pre-migration SQLite tables in this isolated object.
    await state.storage.deleteAll();
    state.storage.sql.exec(`
      CREATE TABLE profile (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL);
      INSERT INTO profile VALUES ('player', 'Åsa', 1);
      CREATE TABLE seen (question_id TEXT PRIMARY KEY);
      INSERT INTO seen VALUES ('q1');
      CREATE TABLE duels (duel_id TEXT PRIMARY KEY, view TEXT NOT NULL, updated_at INTEGER NOT NULL);
    `);
    await state.storage.sync();
  });

  // Evict the object so its real constructor sees the old schema on the next call.
  await evictDurableObject(first);
  const user = env.USER.get(id);
  expect(await user.profile()).toEqual({ id: "player", name: "Åsa" });
  expect(await user.poolState()).toEqual({ played: [], started: [], seen: ["q1"] });
  expect(await user.getMigrationStatus()).toMatchObject({
    applied: ["0001_user", "0002_duels_by_update", "0003_account_cleanup", "0004_progress", "0005_display_name", "0006_saved_quizzes", "0007_room_history"],
    pending: [],
  });
  await runInDurableObject(user, (_user, state) => {
    expect(state.storage.sql.exec("SELECT name FROM sqlite_master WHERE type='index' AND name='duels_by_update'").one())
      .toEqual({ name: "duels_by_update" });
  });
});
