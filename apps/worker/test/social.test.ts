import { env, exports } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ChatHistory, ChatMessage, FriendList, SocialReview, type DuelView } from "@whoswiser/shared";
import { accountStub, socialStub } from "../src/env";
import { Player } from "./client";
import app from "../src/index";

const path = (p: Player, action: string) => "/friends/" + p.id + "/" + action;
const list = async (p: Player) => FriendList.parse(await p.call("GET", "/friends"));
const agree = async (p: Player) => FriendList.parse(await p.call("POST", "/friends/agree", { accept: true }));
const act = async (p: Player, other: Player, action: string) =>
  FriendList.parse(await p.call("POST", path(other, "action"), { action }));
const send = async (p: Player, other: Player, text: string, nonce = crypto.randomUUID()) =>
  ChatMessage.parse(await p.call("POST", path(other, "messages"), { text, nonce }));
const messages = async (p: Player, other: Player, before?: number) =>
  ChatHistory.parse(await p.call("GET", path(other, "messages") + (before ? "?before=" + before : "")));
const admin = (suffix = "", body?: unknown) => exports.default.fetch("http://test/api/admin/social" + suffix, {
  method: body ? "POST" : "GET", headers: { Authorization: "Bearer " + env.ADMIN_TOKEN },
  body: body ? JSON.stringify(body) : undefined,
});
const reviews = async () => SocialReview.array().parse(await (await admin()).json());
const request = async (p: Player, to: Player) =>
  FriendList.parse(await p.call("POST", "/friends/request", { code: (await list(to)).code }));
async function two() {
  const a = await Player.signUp("Alva"), b = await Player.signUp("Bo");
  await agree(a);
  await agree(b);
  await request(a, b);
  await act(b, a, "accept");
  return { a, b };
}

describe("friends and chat", () => {
  it("requires a real account, consent and the recipient's explicit acceptance", async () => {
    const guest = await Player.guest("Sam");
    for (const [method, endpoint] of [["GET", "/friends"], ["GET", "/friends/ws"], ["POST", "/friends/agree"], ["POST", path(guest, "messages")]] as const) {
      expect((await guest.raw(method, endpoint, method === "POST" ? {} : undefined)).status).toBe(403);
    }
    const a = await Player.signUp("Ada"), b = await Player.signUp("Ada");
    const mine = await list(a);
    expect(mine.agreed).toBe(false);
    expect((await list(a)).code).toBe(mine.code);
    const code = (await agree(b)).code;
    expect((await a.raw("POST", "/friends/request", {code})).status).toBe(403);
    await agree(a);
    expect((await a.raw("POST", "/friends/request", {code:mine.code})).status).toBe(409);
    const pretty = code.slice(0,4).toLowerCase() + "- " + code.slice(4);
    await a.call("POST", "/friends/request", { code: pretty });
    expect((await list(a)).people[0]).toMatchObject({ relation: "outgoing", id:b.id });
    expect((await list(b)).people[0]).toMatchObject({ relation: "incoming", id:a.id });
    expect((await a.raw("POST", path(b,"action"), { action:"accept" })).status).toBe(409);
    expect((await b.raw("POST", "/friends/request", {code:mine.code})).status).toBe(409);
    expect((await b.raw("GET",path(a,"messages"))).status).toBe(404);
    expect((await a.raw("POST",path(b,"messages"),{text:"hej",nonce:crypto.randomUUID()})).status).toBe(404);
    await act(a,b,"cancel");
    expect((await list(b)).people).toEqual([]);
    await request(a,b);
    await act(b,a,"decline");
    expect((await a.raw("POST", "/friends/request", {code})).status).toBe(429);
    expect((await list(a)).people).toEqual([]);
  });

  it("updates friends, pending requests and new challenges without changing identity or chat history", async () => {
    const {a,b} = await two();
    const c = await Player.signUp("Clara");
    await agree(c);
    await request(a,c);
    const message = await send(a,b,"Hej!");
    const before = await list(a);
    const changes = await Promise.all([b,c].map(async player => {
      const res = await exports.default.fetch("http://test/api/friends/ws", {
        headers: { Authorization:"Bearer "+player.session.token, Upgrade:"websocket" },
      });
      const socket = res.webSocket!;
      socket.accept();
      const event = new Promise<string>(resolve => socket.addEventListener("message", e=>resolve(String(e.data)), {once:true}));
      return {socket,event};
    }));
    const name = "Åsa";
    expect(await a.call("POST","/profile",{name})).toEqual({...a.session.user,name});
    for (const {socket,event} of changes) {
      expect(JSON.parse(await event)).toEqual({type:"changed"});
      socket.close();
    }
    expect(await list(a)).toEqual(before);
    expect((await list(b)).people[0]).toMatchObject({id:a.id,name,relation:"friend",unread:1,latest:message.text});
    expect((await list(c)).people[0]).toMatchObject({id:a.id,name,relation:"incoming"});
    expect((await messages(b,a)).messages).toEqual([message]);
    const invitation = ChatMessage.parse(await a.call("POST",path(b,"challenge"),{nonce:crypto.randomUUID()}));
    const invite = "/invites/"+invitation.duelCode;
    expect(await b.call("GET",invite)).toMatchObject({hostName:name});
    const duel = await b.call<DuelView>("POST",invite+"/join");
    expect(duel.players[0]).toEqual({id:a.id,name});
  });

  it("filters renames and retains the reported profile name for moderation", async () => {
    const {a,b} = await two();
    const denied = await a.raw("POST","/profile",{name:"Jag ska döda dig"});
    expect(denied.status).toBe(422);
    expect(await denied.json()).toMatchObject({error:{code:"social_content"}});
    expect(await a.call("GET","/me")).toEqual(a.session.user);
    expect((await list(b)).people[0]?.name).toBe(a.session.user.name);
    await b.call("POST",path(a,"report"),{reason:"inappropriate"});
    await a.call("POST","/profile",{name:"Liv"});
    expect((await reviews()).find(r=>r.target===a.id)).toMatchObject({name:a.session.user.name,content:null});
  });

  it("does not enroll a renamed account in friends", async () => {
    const a = await Player.signUp("Alva");
    await a.call("POST","/profile",{name:"Liv"});
    await runInDurableObject(socialStub(env), async (_,state) => {
      expect(state.storage.sql.exec("SELECT id FROM members WHERE id=?", a.id).toArray()).toEqual([]);
    });
    expect((await list(a)).agreed).toBe(false);
  });

  it("deduplicates sends and acknowledges only visible messages in that conversation", async () => {
    const {a,b} = await two();
    const c = await Player.signUp("Clara");
    await agree(c);
    const nonce = crypto.randomUUID();
    const [one,retry] = await Promise.all([send(a,b,"Hej!",nonce), send(a,b,"Hej!",nonce)]);
    expect(retry).toEqual(one);
    expect((await a.raw("POST",path(b,"messages"),{text:"Oops!",nonce})).status).toBe(409);
    const last = await send(a,b,"Revansch?");
    expect((await list(b)).people[0]).toMatchObject({ relation:"friend", unread:2, latest:last.text });
    expect((await list(a)).people[0]!.unread).toBe(0);
    expect((await c.raw("GET",path(a,"messages"))).status).toBe(404);
    expect((await c.raw("POST",path(a,"action"),{action:"block"})).status).toBe(409);
    expect((await b.raw("POST",path(a,"read"),{through:last.id+999})).status).toBe(404);
    await b.call("POST",path(a,"read"),{through:one.id});
    expect((await list(b)).people[0]!.unread).toBe(1);
    await b.call("POST",path(a,"read"),{through:last.id});
    await b.call("POST",path(a,"read"),{through:one.id});
    expect((await list(b)).people[0]!.unread).toBe(0);
    expect((await messages(b,a)).messages).toEqual([one,last]);
    expect((await b.raw("GET",path(a,"messages"))).headers.get("Cache-Control")).toContain("no-store");
    await act(a,b,"remove");
    expect((await b.raw("GET",path(a,"messages"))).status).toBe(404);
    await request(a,b);
    await act(b,a,"accept");
    expect((await messages(a,b)).messages).toEqual([]);
  });

  it("rejects malformed, abusive and contact-sharing messages and bounds sending", async () => {
    const {a,b} = await two();
    for (const text of ["", "  ", "x".repeat(501)]) {
      expect((await a.raw("POST",path(b,"messages"),{text,nonce:crypto.randomUUID()})).status).toBe(400);
    }
    for (const text of ["https://example.com", "x@y.test", "Ring 070 123 45 67", "a\nb\nc\nd\ne\nf", "Jag ska döda dig", "\u200b"]) {
      expect((await a.raw("POST",path(b,"messages"),{text,nonce:crypto.randomUUID()})).status).toBe(422);
    }
    expect((await messages(a,b)).messages).toEqual([]);
    await send(a,b,"Tack. Nu är det din tur!");
    for (let i=0; i<23; i++) await send(a,b,"Väl spelat!");
    expect((await a.raw("POST",path(b,"messages"),{text:"Mer",nonce:crypto.randomUUID()})).status).toBe(429);
  });

  it("paginates without overlap, truncates long chats and hides expired messages before cleanup", async () => {
    const {a,b} = await two();
    const last = await send(a,b,"Senaste");
    await runInDurableObject(socialStub(env), async (_,state) => {
      const sql = state.storage.sql;
      const link = sql.exec<{link:string}>("SELECT link FROM messages WHERE id=?", last.id).one().link;
      for (let i=0; i<203; i++) sql.exec("INSERT INTO messages(link,sender,nonce,text,at) VALUES (?,?,?,?,?)",
        link, b.id, String(i), "Hej " + i, Date.now());
    });
    const final = await send(a,b,"Klar!");
    let page = await messages(b,a);
    expect(page.messages).toHaveLength(40);
    expect(page.messages.at(-1)).toEqual(final);
    const seen = new Set(page.messages.map(m => m.id));
    for (let n=0; n<4; n++) {
      expect(page.more).toBe(true);
      page = await messages(b,a,page.messages[0]!.id);
      for (const m of page.messages) seen.add(m.id);
    }
    expect(page.more).toBe(false);
    expect(seen.size).toBe(200);
    expect(seen.has(last.id)).toBe(false);
    await runInDurableObject(socialStub(env), async (_,state) => {
      state.storage.sql.exec("UPDATE messages SET at=0 WHERE sender IN (?,?)", a.id, b.id);
    });
    expect((await messages(b,a)).messages).toEqual([]);
    expect((await list(b)).people[0]?.unread).toBe(0);
    expect((await list(b)).people[0]?.latest).toBeUndefined();
    expect((await b.raw("POST",path(a,"read"),{through:final.id})).status).toBe(404);
  });

  it("isolates moderation from other administrator endpoints", async () => {
    const bindings = { ...env, SOCIAL_MODERATOR_TOKEN: "review-in-test-only" };
    const get = (path: string, token: string) => app.fetch(new Request("http://test/api/admin/" + path,
      { headers: { Authorization: "Bearer " + token } }), bindings);
    expect((await get("social", bindings.SOCIAL_MODERATOR_TOKEN)).status).toBe(200);
    expect((await get("social", env.ADMIN_TOKEN!)).status).toBe(401);
    expect((await get("questions", bindings.SOCIAL_MODERATOR_TOKEN)).status).toBe(401);
  });

  it("allows evidence from the recipient only, keeps it after blocking and supports moderator action", async () => {
    const {a,b} = await two();
    const one = await send(a,b,"Ge upp!");
    const report = {messageId:one.id,reason:"harassment"};
    expect((await a.raw("POST",path(b,"report"),report)).status).toBe(404);
    expect((await b.raw("POST",path(a,"report"),{...report,text:"fake"})).status).toBe(400);
    await b.call("POST",path(a,"report"),report);
    await b.call("POST",path(a,"report"),report);
    await act(b,a,"block");
    expect((await list(a)).people).toEqual([]);
    expect((await list(b)).people[0]).toMatchObject({relation:"blocked", unread:0});
    expect((await a.raw("POST","/friends/request",{code:(await list(b)).code})).status).toBe(404);
    expect((await a.raw("POST",path(b,"messages"),{nonce:crypto.randomUUID(),text:"Hej"})).status).toBe(404);
    expect((await a.raw("GET","/admin/social")).status).toBe(401);
    const rows = (await reviews()).filter(r=>r.target===a.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.content).toBe(one.text);
    expect((await admin("/"+rows[0]!.id,{action:"suspend"})).status).toBe(200);
    expect((await list(a)).suspended).toBe(true);
    await act(b,a,"unblock");
    expect((await list(a)).people).toEqual([]);
    expect((await a.raw("POST","/friends/request",{code:(await list(b)).code})).status).toBe(403);
    expect((await admin("/users/"+a.id+"/restore",{})).status).toBe(200);
    await request(a,b);
    await act(b,a,"accept");
    expect((await messages(a,b)).messages).toEqual([]);
  });

  it("restricts chat invitations to the recipient and current friendship and respects blocks on rematches", async () => {
    const {a,b} = await two();
    const other = await Player.signUp("Otto");
    const challenge = path(b,"challenge");
    const nonce = crypto.randomUUID();
    const m = ChatMessage.parse(await a.call("POST",challenge,{nonce}));
    expect(m.duelCode).toBeTruthy();
    expect((await list(b)).people[0]?.latestDuel).toBe(true);
    await send(a, b, m.text);
    expect((await list(b)).people[0]?.latestDuel).toBeUndefined();
    expect(await a.call("POST",challenge,{nonce})).toEqual(m);
    const waiting = await a.call<DuelView[]>("GET","/duels");
    expect(waiting).toMatchObject([{ status: "open", action: "wait", deadline: null }]);
    expect((await a.raw("POST","/duels/"+waiting[0]!.id+"/category", { category: "Blandat" })).status).toBe(409);
    const invite = "/invites/"+m.duelCode;
    expect((await other.raw("GET",invite)).status).toBe(404);
    expect((await other.raw("POST",invite+"/join")).status).toBe(404);
    const duel = await b.call<DuelView>("POST",invite+"/join");
    const next = ChatMessage.parse(await a.call("POST",challenge,{nonce:crypto.randomUUID()}));
    await act(b,a,"block");
    expect((await a.raw("POST","/duels/"+duel.id+"/rematch")).status).toBe(404);
    await act(b,a,"unblock");
    await request(a,b);
    await act(b,a,"accept");
    expect((await a.raw("POST","/duels/"+duel.id+"/rematch")).status).toBe(404);
    expect((await b.raw("POST","/invites/"+next.duelCode+"/join")).status).toBe(404);
  });

  it("does not send a challenge to a stale friendship after the recipient deletes their account", async () => {
    const { a, b } = await two();
    await runInDurableObject(accountStub(env), (_, state) => {
      state.storage.sql.exec("DELETE FROM accounts WHERE id=?", b.id);
    });
    expect((await a.raw("POST", path(b, "challenge"), { nonce: crypto.randomUUID() })).status).toBe(404);
    expect(await a.call("GET", "/duels")).toEqual([]);
    expect((await messages(a, b)).messages).toEqual([]);
  });

  it("notifies only the account socket, excludes message content and closes on logout", async () => {
    const {a,b} = await two();
    const res = await exports.default.fetch("http://test/api/friends/ws", {
      headers: {Authorization:"Bearer "+b.session.token,Upgrade:"websocket","X-User":a.id},
    });
    expect(res.status).toBe(101);
    const socket = res.webSocket!;
    socket.accept();
    const event = new Promise<string>(resolve => socket.addEventListener("message", e=>resolve(String(e.data)), {once:true}));
    await send(a,b,"Privat");
    expect(JSON.parse(await event)).toEqual({type:"changed"});
    const closed = new Promise<number>(resolve=>socket.addEventListener("close",e=>resolve(e.code)));
    await b.call("POST","/auth/logout");
    expect(await closed).toBe(4003);
    expect((await b.raw("GET","/friends")).status).toBe(401);
  });

  it("erases memberships, blocks, chats and reports on deletion", async () => {
    const {a,b} = await two();
    const c = await Player.signUp("Ida");
    await agree(c);
    await request(c,b);
    await act(b,c,"block");
    const message = await send(b,a,"Hej!");
    await a.call("POST",path(b,"report"),{reason:"other",messageId:message.id});
    await b.call("POST","/auth/delete");
    expect((await list(a)).people).toEqual([]);
    expect((await reviews()).some(row=>row.target===b.id)).toBe(false);
    await runInDurableObject(socialStub(env), async (_,state) => {
      for (const table of ["members","links","messages","reports","blocks","limits"]) {
        expect(JSON.stringify(state.storage.sql.exec("SELECT * FROM "+table).toArray())).not.toContain(b.id);
      }
    });
  });
});
