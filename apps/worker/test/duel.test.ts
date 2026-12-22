import { env, exports } from "cloudflare:workers";
import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { DuelViewSchema, PickCategoryResultSchema, QuestionViewSchema, TURN_TIME_MS, type AnswerResult, type DuelView, type InviteInfo, type QuestionView } from "@whoswiser/shared";
import type { DuelDO } from "../src/duel-do";
import { Player } from "./client";

describe("accounts", () => {
  it("signs up a guest and rejects missing or forged tokens", async () => {
    const anna = await Player.guest("Anna");
    expect(await anna.call("GET", "/me")).toEqual({ id: anna.id, name: "Anna" });
    expect((await exports.default.fetch("http://test/api/me")).status).toBe(401);
    const forged = await exports.default.fetch("http://test/api/me", { headers: { Authorization: `Bearer ${anna.id}.AAAA` } });
    expect(forged.status).toBe(401);
    const extra = await exports.default.fetch("http://test/api/me", { headers: { Authorization: `Bearer ${anna.session.token}.extra` } });
    expect(extra.status).toBe(401);
    expect((await exports.default.fetch(`http://test/api/me?token=${anna.session.token}`)).status).toBe(401);
    const large = await exports.default.fetch("http://test/api/users", { method: "POST", body: JSON.stringify({ name: "Anna", extra: "x".repeat(17000) }) });
    expect(large.status).toBe(400);
    const bad = await exports.default.fetch("http://test/api/users", { method: "POST", body: JSON.stringify({ name: " " }) });
    expect(bad.status).toBe(400);
  });
});

describe("duel over HTTP", () => {
  it("runs invite → join → seven turns → result → rematch", async () => {
    const anna = await Player.signUp("Anna");
    const bo = await Player.signUp("Bo");

    const created = DuelViewSchema.parse(await anna.call("POST", "/duels"));
    expect(created).toMatchObject({ status: "open", action: "pick", you: 0 });
    expect(created.code).toMatch(/^[A-Z2-9]{5}$/);

    // The host can play round 1 before anyone has joined.
    expect(await anna.playTurn(created.id)).toMatchObject({ status: "open", action: "wait" });

    const invite = await bo.call<InviteInfo>("GET", `/invites/${created.code.toLowerCase()}`);
    expect(invite).toMatchObject({ duelId: created.id, hostName: "Anna", joinable: true, yours: false });
    const joined = await bo.call<DuelView>("POST", `/invites/${created.code}/join`);
    expect(joined).toMatchObject({ status: "active", action: "play", you: 1 });
    expect(JSON.stringify(joined)).not.toMatch(/"(right|wrong)"/);

    // The invite itself is readable without an account.
    const anonymous = await exports.default.fetch(`http://test/api/invites/${created.code}`);
    expect(await anonymous.json()).toMatchObject({ hostName: "Anna", joinable: false, yours: false });

    const cy = await Player.signUp("Cy");
    expect((await cy.raw("POST", `/invites/${created.code}/join`)).status).toBe(409);
    expect((await cy.raw("GET", `/duels/${created.id}`)).status).toBe(404);
    expect((await cy.raw("GET", "/invites/ZZZZZ")).status).toBe(404);

    let view = joined;
    for (const player of [bo, anna, bo, anna, bo, anna]) view = await player.playTurn(created.id);
    expect(view).toMatchObject({ status: "finished", action: "done" });
    expect(view.rounds).toHaveLength(6);
    expect(view.winner).not.toBeNull();

    // Both home lists were kept up to date by the DuelDO.
    for (const player of [anna, bo]) {
      const list = await player.call<DuelView[]>("GET", "/duels");
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ id: created.id, status: "finished" });
    }

    await anna.call("POST", "/profile", { name: "Ann" });
    const finished = await bo.call<DuelView>("GET", `/duels/${created.id}`);
    expect(finished.players[0]!.name).toBe("Anna");
    const rematch = await bo.call<DuelView>("POST", `/duels/${created.id}/rematch`);
    expect(rematch).toMatchObject({ status: "active", action: "pick", you: 0 });
    expect(rematch.players[1]).toEqual({ id: anna.id, name: "Ann" });
    const same = await anna.call<DuelView>("POST", `/duels/${created.id}/rematch`);
    expect(same).toMatchObject({ id: rematch.id, you: 1, action: "wait" });
    expect(await anna.call<DuelView[]>("GET", "/duels")).toHaveLength(2);
  });

  it("keeps the answer away from the client until it has answered", async () => {
    const anna = await Player.signUp("Anna");
    const duel = await anna.call<DuelView>("POST", "/duels");
    expect((await anna.raw("POST", `/duels/${duel.id}/reveal`)).status).toBe(409);
    expect((await anna.raw("POST", `/duels/${duel.id}/category`, { category: "Finns inte" })).status).toBe(400);
    const picked = PickCategoryResultSchema.parse(await anna.call("POST", `/duels/${duel.id}/category`, { category: duel.categoryChoices[0], open: true }));
    expect(picked.question).toMatchObject({ index: 0, round: 0, category: duel.categoryChoices[0], timeLimitMs: 20_000 });
    // Measure the intro at the pick. The following three requests may outlast it.
    expect(picked.question!.startsAt - picked.question!.serverNow).toBeLessThanOrEqual(420);
    expect(await anna.call("GET", `/duels/${duel.id}`)).not.toHaveProperty("question");
    expect(await anna.call("GET", "/duels")).not.toHaveProperty("0.question");

    const first = await anna.raw("POST", `/duels/${duel.id}/reveal`);
    const text = await first.text();
    expect(text).not.toContain('"answer"');
    expect(text).not.toContain("explanation");
    const q = QuestionViewSchema.parse(JSON.parse(text));
    expect(q.serverNow).toBeGreaterThanOrEqual(picked.question!.serverNow);
    expect(picked.question).toMatchObject({ startsAt: q.startsAt, options: q.options });

    // Revealing again does not restart the clock or reshuffle.
    const again = await anna.call<QuestionView>("POST", `/duels/${duel.id}/reveal`);
    expect(again).toMatchObject({ startsAt: q.startsAt, options: q.options });

    expect((await anna.raw("POST", `/duels/${duel.id}/answer`, { round: 0, index: 2, choice: 0 })).status).toBe(409);
    expect((await anna.raw("POST", `/duels/${duel.id}/answer`, { round: 0, index: 0, choice: 9 })).status).toBe(400);
    const result = await anna.call<AnswerResult>("POST", `/duels/${duel.id}/answer`, { round: 0, index: 0, choice: 1 });
    expect(result.correctChoice).toBeGreaterThanOrEqual(0);
    expect(result.opponent).toBeNull();
    // A retry with a different choice returns the stored result.
    expect(await anna.call("POST", `/duels/${duel.id}/answer`, { round: 0, index: 0, choice: 2 })).toEqual(result);
  });

  it("uses a single rematch when both players ask at the same time", async () => {
    const anna = await Player.signUp("Anna");
    const bo = await Player.signUp("Bo");
    const duel = await anna.call<DuelView>("POST", "/duels");
    await bo.call("POST", `/invites/${duel.code}/join`);
    const path = `/duels/${duel.id}/rematch`;
    const [a, b] = await Promise.all([anna.call<DuelView>("POST", path), bo.call<DuelView>("POST", path)]);
    expect(a.id).toBe(b.id);
    expect(a.you).not.toBe(b.you);
    expect(await anna.call<DuelView[]>("GET", "/duels")).toHaveLength(2);
  });

  it("forfeits a turn when the alarm fires after the deadline", async () => {
    const anna = await Player.signUp("Anna");
    const bo = await Player.signUp("Bo");
    const duel = await anna.call<DuelView>("POST", "/duels");
    await anna.playTurn(duel.id);
    await bo.call("POST", `/invites/${duel.code}/join`);

    const stub = env.DUEL.get(env.DUEL.idFromName(duel.id));
    await runInDurableObject(stub, async (instance: DuelDO, state) => {
      expect(await state.storage.getAlarm()).toBeGreaterThan(Date.now() + TURN_TIME_MS - 60_000);
      const stored = (instance as unknown as { state: { deadline: number } }).state;
      stored.deadline = Date.now() - 1;
    });
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    const view = await anna.call<DuelView>("GET", `/duels/${duel.id}`);
    expect(view).toMatchObject({ status: "finished", forfeited: true, winner: 0 });
  });

  it("tells the open duel screen about changes over a WebSocket", async () => {
    const anna = await Player.signUp("Anna");
    const bo = await Player.signUp("Bo");
    const duel = await anna.call<DuelView>("POST", "/duels");

    const denied = await exports.default.fetch(`http://test/api/duels/${duel.id}/ws?token=${bo.session.token}`, { headers: { Upgrade: "websocket" } });
    expect(denied.status).toBe(403);

    const response = await exports.default.fetch(`http://test/api/duels/${duel.id}/ws?token=${anna.session.token}`, { headers: { Upgrade: "websocket" } });
    expect(response.status).toBe(101);
    const ws = response.webSocket!;
    ws.accept();
    const messages: string[] = [];
    ws.addEventListener("message", (event) => {
      messages.push(String(event.data));
    });

    await bo.call("POST", `/invites/${duel.code}/join`);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(messages.map((m) => JSON.parse(m))).toContainEqual({ type: "changed", duelId: duel.id });
    ws.close(1000);
  });
});
