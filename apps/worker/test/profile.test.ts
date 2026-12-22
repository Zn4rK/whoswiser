import { env, exports } from "cloudflare:workers";
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { PrivateUserSchema, type DuelView, type RoomView } from "@whoswiser/shared";
import { userStub } from "../src/env";
import { Player } from "./client";

const rename = async (player: Player, name: string) =>
  PrivateUserSchema.parse(await player.call("POST", "/profile", { name }));

it("keeps a guest's identity, progress and current room alias when changing display name", async () => {
  const guest = await Player.guest("Emma");
  const room = await guest.call<RoomView>("POST", "/rooms", { play: true });
  const path = "/rooms/" + room.code;
  await guest.call("POST", path + "/participation", { play: true, game: room.game, name: "Team A" });
  const user = userStub(env, guest.id);
  await user.recordAnswer({ questionId: "q", category: "Sport", scope: "global", correct: true, ms: 752, mode: "pool", at: Date.now() }, 0);
  const before = await guest.call("GET", "/progress");
  expect(before).toMatchObject({ answered: 1, correct: 1 });
  const changed = await rename(guest, "  Åsa Li  ");
  expect(changed).toEqual({ id: guest.id, name: "Åsa Li" });
  await evictDurableObject(user);
  expect(await guest.call("GET", "/me")).toEqual(changed);
  expect(await guest.call("GET", "/profile")).toMatchObject({ name: changed.name, answered: 1, correct: 1 });
  expect(await guest.call("GET", "/progress")).toEqual(before);
  expect(await guest.call("GET", path)).toMatchObject({ you: "Team A" });
  expect(await guest.call("POST", "/rooms", { play: true })).toMatchObject({ you: changed.name });
  expect((await guest.raw("POST", "/duels")).status).toBe(403);
  expect(await guest.call("POST", "/auth/test-account")).toMatchObject({ user: { ...changed, provider: "google" } });
  expect((await guest.raw("POST", "/profile", { name: "Stale" })).status).toBe(401);
});

it("accepts only a valid display name for the current player", async () => {
  const player = await Player.signUp("Alva");
  const other = await Player.signUp("Bo");
  expect((await exports.default.fetch("http://test/api/profile", { method: "POST", body: '{"name":"Sam"}' })).status).toBe(401);
  for (const body of [{}, { name: " " }, { name: "x".repeat(17) }, { name: "a\nb" },
    { name: "Sam", id: other.id }, { name: "Sam", provider: "apple" }, { name: "Sam", correct: 10 }]) {
    expect((await player.raw("POST", "/profile", body)).status).toBe(400);
  }
  for (const name of ["x@y.test", "\u200b", "A\u0000B", "abc.com"]) {
    expect((await player.raw("POST", "/profile", { name })).status).toBe(422);
  }
  expect(await player.call("GET", "/me")).toEqual(player.session.user);
  expect(await other.call("GET", "/me")).toEqual(other.session.user);
  const name = "Å".repeat(16);
  expect(await rename(player, name)).toEqual({ id: player.id, name, provider: "google" });
});

it("updates both duel lists, invites and rematches without moving the turn clock", async () => {
  const a = await Player.signUp("Alice");
  const b = await Player.signUp("Bo");
  const duel = await a.call<DuelView>("POST", "/duels");
  const path = "/invites/" + duel.code;
  await rename(a, "Kim");
  expect(await b.call("GET", path)).toMatchObject({ hostName: "Kim" });
  const joined = await b.call<DuelView>("POST", path + "/join");
  await rename(a, "Lou");
  await rename(b, "Ben");
  const players = [{ id: a.id, name: "Lou" }, { id: b.id, name: "Ben" }];
  for (const player of [a, b]) {
    const list = await player.call<DuelView[]>("GET", "/duels");
    expect(list[0]!.players).toEqual(players);
    expect(list[0]!.updatedAt).toBe(joined.updatedAt);
  }
  expect(await b.call("GET", "/duels/" + duel.id)).toEqual({ ...joined, players });
  expect(await a.call("POST", "/duels/" + duel.id + "/rematch")).toMatchObject({ players });
});

it("propagates the latest name to remaining games after eviction, then stops on deletion", async () => {
  const a = await Player.signUp("Alex");
  for (let i = 0; i < 10; i++) await a.call("POST", "/duels");
  await rename(a, "Kim");
  await rename(a, "Liv");
  const user = userStub(env, a.id);
  await evictDurableObject(user);
  expect(await runDurableObjectAlarm(userStub(env, a.id))).toBe(true);
  const list = await a.call<DuelView[]>("GET", "/duels");
  expect(list.map(d => d.players[0]!.name)).toEqual(Array(10).fill("Liv"));
  await rename(a, "June");
  await a.call("POST", "/auth/delete");
  await runInDurableObject(userStub(env, a.id), (_, ctx) => {
    expect(ctx.storage.sql.exec("SELECT * FROM name_sync").toArray()).toEqual([]);
  });
  expect((await a.raw("POST", "/profile", { name: "Alex" })).status).toBe(401);
});

it("keeps the active duel in sync if two devices save at once", async () => {
  const player = await Player.signUp("Alva");
  const duel = await player.call<DuelView>("POST", "/duels");
  await Promise.all([rename(player, "Ali"), rename(player, "Sam")]);
  const user = PrivateUserSchema.parse(await player.call("GET", "/me"));
  expect(["Ali", "Sam"]).toContain(user.name);
  expect(await player.call("GET", "/invites/" + duel.code)).toMatchObject({ hostName: user.name });
  const [game] = await player.call<DuelView[]>("GET", "/duels");
  expect(game!.players[0]!.name).toBe(user.name);
});

it("limits rapid changes but allows retries and leaves the saved profile intact", async () => {
  const player = await Player.guest("Alex");
  for (const name of ["A", "B", "C", "D", "E"]) await rename(player, name);
  expect((await player.raw("POST", "/profile", { name: "F" })).status).toBe(429);
  expect(await rename(player, "E")).toEqual({ id: player.id, name: "E" });
  await runInDurableObject(userStub(env, player.id), (_, ctx) => {
    ctx.storage.sql.exec("UPDATE profile SET name_window=0");
  });
  expect((await rename(player, "F")).name).toBe("F");
});
