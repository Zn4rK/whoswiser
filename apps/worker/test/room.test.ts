import { env, exports } from "cloudflare:workers";
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { TOPIC_INTRO_MS, MIXED_CATEGORY, RoomViewSchema, type RoomView } from "@whoswiser/shared";
import { Player } from "./client";

// A real Worker clock exercises the socket and HTTP paths without changing the stored question.
const waitForIntro = () => new Promise(resolve => setTimeout(resolve, TOPIC_INTRO_MS + 5));

const guests = (path: string) => (ticket: string, action = "", body?: unknown) => exports.default.fetch("http://test/api" + path + action, {
  method: body ? "POST" : "GET",
  headers: ticket ? { "X-Room-Ticket": ticket.repeat(64) } : {},
  body: JSON.stringify(body),
});

// Check every successful response and push, including retries, reconnects and resets.
function checkVisibility(data: unknown) {
  const view = RoomViewSchema.parse(data);
  expect(data).toHaveProperty("game", view.game);
  if (view.phase !== "lobby") expect(data).not.toHaveProperty("voting");
  if (view.voting) {
    expect(data).not.toHaveProperty("voting.blocked");
    if (view.you === null) expect(view.voting.mine).toBeNull();
    for (const index of view.players.keys()) expect(data).not.toHaveProperty(`players.${index}.vote`);
  }
  if (view.choice == null || view.you == null) {
    expect(data).not.toHaveProperty("yourElapsedMs");
  } else {
    expect(view.yourElapsedMs).toEqual(expect.any(Number));
    expect(view.yourElapsedMs!).toBeLessThan(view.question!.timeLimitMs);
  }
  const revealed = view.phase === "reveal";
  if (revealed || view.choice !== null) {
    expect(view.details).toBeDefined();
  } else {
    expect(data).not.toHaveProperty("details");
    for (const key of ["answer", "details", "source", "explanation", "difficulty"]) {
      expect(data).not.toHaveProperty("question." + key);
    }
  }
  for (const [index, player] of view.players.entries()) {
    expect(data).not.toHaveProperty(`players.${index}.elapsedMs`);
    if (revealed) expect(player).toHaveProperty("choice");
    else expect(player).not.toHaveProperty("choice");
  }
  return view;
}

const read = async (res: Response) => {
  const data = await res.json();
  expect(res.status, JSON.stringify(data)).toBe(200);
  return checkVisibility(data);
};
const failed = async (res: Response, status: number) => {
  expect(res.status, await res.text()).toBe(status);
};

function sockets(code: string) {
  const url = "http://test/api/rooms/" + code + "/ws";

  const upgrade = (role: string, token?: string) => exports.default.fetch(role ? url + "?role=" + role : url, {
    headers: { Upgrade: "websocket", ...(token && { Authorization: "Bearer " + token }) },
  });
  const open = async (role: string, token?: string) => {
    const res = await upgrade(role, token);
    expect(res.status).toBe(101);
    const ws = res.webSocket!;
    const frames: unknown[] = [];
    ws.addEventListener("message", (event) => { frames.push(JSON.parse(String(event.data))); });
    let closed: number | undefined;
    ws.addEventListener("close", (event) => { closed = event.code; });
    ws.accept();
    return {
      send: (data: unknown) => ws.send(JSON.stringify(data)),
      read: async () => {
        await expect.poll(() => frames.length, { interval: 5 }).toBeGreaterThan(0);
        const frame = frames.shift();
        if (frame && typeof frame === "object" && !("error" in frame)) checkVisibility(frame);
        return frame;
      },
      closedWith: async (code: number) => {
        await expect.poll(() => closed, { interval: 5 }).toBe(code);
        expect(frames).toEqual([]);
      },
      close: () => ws.close(1000),
    };
  };

  return { open, upgrade };
}

it("requires a signed-in app for room creation and controls while web guests still play", async () => {
  const host = await Player.signUp("Alma");
  const url = "https://whoswiser.com/api/rooms";
  const auth = { Authorization: "Bearer " + host.session.token };
  const android = { ...auth, "X-WhosWiser-Client": "android" };
  const ios = { ...auth, "X-WhosWiser-Client": "ios" };
  const browser = { Origin: "https://whoswiser.com", "Sec-Fetch-Site": "same-origin" };
  const post = (path: string, headers: Record<string, string>, body: unknown = { play: true }) =>
    exports.default.fetch(url + path, { method: "POST", headers, body: JSON.stringify(body) });
  const appRequired = async (res: Response) => {
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: "app_required" } });
  };
  await failed(await post("", { "X-WhosWiser-Client": "ios" }), 401);
  await failed(await post("", { ...android, Authorization: "Bearer invalid" }), 401);
  for (const path of ["", "/"]) {
    for (const headers of [
      auth, { ...auth, "X-WhosWiser-Client": "Android" }, { ...auth, "X-WhosWiser-Client": "web" },
      { ...android, Origin: "https://whoswiser.com" }, { ...ios, Origin: "null" },
      { ...ios, "Sec-Fetch-Mode": "cors" }, { ...android, "Sec-Fetch-Dest": "empty" },
    ]) await appRequired(await post(path, headers));
  }
  const room = await read(await post("", ios));
  expect(room).toMatchObject({ phase: "lobby", you: "Alma" });
  expect(await read(await post("/", android))).toMatchObject({ phase: "lobby", you: "Alma" });
  const path = "/" + room.code;
  for (const action of ["participation", "next", "cancel", "rematch", "kick", "quiz"]) {
    await appRequired(await post(path + "/" + action, auth));
    await appRequired(await post(path + "/" + action, { ...browser, ...android }));
  }
  const guest = { ...browser, "X-Room-Ticket": "a".repeat(64) };
  expect(await read(await post(path + "/join", guest, { name: "Liv" }))).toMatchObject({ you: "Liv" });
  await read(await post(path + "/vote", guest, { categories: ["Blandat"], count: 3 }));
  expect(await read(await post(path + "/next", ios, { index: -1 }))).toMatchObject({ phase: "question", total: 3 });
  await waitForIntro();
  expect(await read(await post(path + "/answer", guest, { index: 0, choice: 1 }))).toMatchObject({ choice: 1 });
});

it("pushes the selected quiz to every seat without leaking the library or losing an open ballot", async () => {
  const host = await Player.signUp("Alma");
  const quiz = await host.call<{ id: string }>("POST", "/rooms/quizzes", {
    title: "Hos oss", questions: [{ text: "Vilken månad?", choices: ["Maj", "Juni", "Juli", "Mars"], correct: 2 }],
  });
  const { code } = await read(await host.raw("POST", "/rooms"));
  const path = "/rooms/" + code;
  const call = (action: string, body: unknown) => host.raw("POST", path + action, body).then(read);
  const join = guests(path);
  await read(await join("a", "/join", { name: "Liv" }));
  await read(await join("a", "/vote", { categories: ["Blandat"], count: 3 }));
  const { open } = sockets(code);
  const guest = await open("guest"), tv = await open("display"), control = await open("host", host.session.token);
  guest.send({ type: "guest", ticket: "a".repeat(64) });
  for (const ws of [guest, tv, control]) expect(await ws.read()).toHaveProperty("voting");
  const selected = await call("/quiz", { game: 1, quizId: quiz.id });
  expect(selected).toMatchObject({ quiz: { id: quiz.id }, total: 1, you: null });
  expect(await control.read()).toHaveProperty("quiz.id", quiz.id);
  for (const ws of [guest, tv]) {
    const view = await ws.read();
    expect(view).toMatchObject({ quiz: { title: "Hos oss", kind: "custom" }, total: 1, question: null });
    expect(view).not.toHaveProperty("voting");
    expect(JSON.stringify(view)).not.toContain(quiz.id);
    expect(JSON.stringify(view)).not.toContain("Vilken månad?");
  }
  guest.send({ type: "vote", game: 1, categories: [], count: 1 });
  expect(await guest.read()).toHaveProperty("error.code", "not_your_turn");
  await call("/quiz", { game: 1, quizId: null });
  expect(await guest.read()).toHaveProperty("voting.mine.count", 3);
  for (const ws of [tv, control]) expect(await ws.read()).toMatchObject({ total: 3, voting: { voters: 1 } });
  for (const ws of [guest, tv, control]) ws.close();
  expect(await call("/next", { game: 1, index: -1 })).toMatchObject({ total: 3, phase: "question" });
});

it("unlocks the host's map switch as existing seats upgrade without losing names or votes", async () => {
  const host = await Player.guest("Alma");
  const { code, mapAvailable } = await read(await host.raw("POST", "/rooms", { play: true }));
  expect(mapAvailable).toBe(true);
  const path = "/rooms/" + code;
  const request = guests(path);
  await read(await request("a", "/join", { name: "Liv" }));
  await read(await request("a", "/vote", { game: 1, categories: [], count: 6 }));
  await read(await request("b", "/join", { name: "Sam" }));
  const { open } = sockets(code);
  const control = await open("host", host.session.token);
  expect(await control.read()).toMatchObject({ mapAvailable: false, mapUnsupported: ["Liv", "Sam"] });
  const tv = await open("display");
  expect(await tv.read()).not.toHaveProperty("mapUnsupported");
  const retry = await read(await request("b", "/join", { name: "Other", mapSupport: true }));
  expect(retry.you).toBe("Sam");
  expect(retry).not.toHaveProperty("mapUnsupported");
  expect(await control.read()).toMatchObject({ mapAvailable: false, mapUnsupported: ["Liv"] });
  expect(await tv.read()).not.toHaveProperty("mapUnsupported");
  const phone = await open("guest");
  phone.send({ type: "guest", ticket: "a".repeat(64), mapSupport: true });
  expect(await phone.read()).toMatchObject({ you: "Liv", voting: { mine: { count: 6 } } });
  expect(await control.read()).toMatchObject({ mapAvailable: true });
  expect((await read(await request("b", "/join", { name: "Sam" }))).mapAvailable).toBe(true);
  await read(await host.raw("POST", path + "/maps", { enabled: true, game: 1 }));
  expect(await phone.read()).toMatchObject({ maps: true });
  tv.close();
  phone.close();
  control.close();
  await evictDurableObject(env.ROOM.get(env.ROOM.idFromName(code)));
  expect(await read(await host.raw("GET", path))).toMatchObject({ mapAvailable: true, maps: true });
});

it("keeps an iOS guest's seat and private answer across retries in an Android-hosted room", async () => {
  const host = await Player.signUp("Alma");
  const room = await read(await host.raw("POST", "/rooms", { play: true }));
  const path = "/rooms/" + room.code;
  const post = (action: string, body: unknown) => host.raw("POST", path + action, body).then(read);
  const ticket = "ab".repeat(32);
  const guest = (action = "", body?: unknown) => exports.default.fetch("http://test/api" + path + action, {
    method: body ? "POST" : "GET",
    headers: { "X-WhosWiser-Client": "ios", "X-Room-Ticket": ticket, "X-Question-Language": "en" },
    body: JSON.stringify(body),
  });
  const { open } = sockets(room.code);
  const identify = { type: "guest", ticket };
  const seat = { you: "Amy", language: "en" };
  const start = { game: 1, index: -1 };
  const hostVote = { categories: [], count: 1 };
  const guestVote = { categories: [MIXED_CATEGORY], count: null };
  expect(await read(await guest("/join", { name: "Amy" }))).toMatchObject(seat);
  await post("/vote", { game: 1, ...hostVote });
  const voted = await read(await guest("/vote", { game: 1, ...guestVote }));
  expect(voted).toMatchObject({ ...seat, total: 1, voting: { voters: 2, mine: guestVote } });
  expect(await read(await host.raw("GET", path))).toMatchObject({ you: "Alma", voting: { voters: 2, mine: hostVote } });
  await failed(await guest("/next", start), 401);

  let phone = await open("guest");
  try {
    phone.send(identify);
    expect(await phone.read()).toMatchObject({ ...seat, voting: { mine: guestVote } });
    phone.send({ type: "next", ...start });
    expect(await phone.read()).toMatchObject({ error: { code: "unauthorized" } });
    const first = await post("/next", start);
    expect(await phone.read()).toMatchObject({
      ...seat, phase: "question", index: 0, total: 1, question: { startsAt: first.question!.startsAt },
    });
    await waitForIntro();
    const answer = { game: 1, index: 0, choice: 2 };
    phone.send({ type: "answer", ...answer });
    const locked = RoomViewSchema.parse(await phone.read());
    expect(locked).toMatchObject({
      ...seat, ...answer, answered: 1, phase: "question", correctChoice: null, yourAnswerCorrect: expect.any(Boolean),
    });
    phone.close();
    expect(await read(await host.raw("GET", path))).toMatchObject({
      language: "sv", you: "Alma", answered: 1, choice: null, yourAnswerCorrect: null, correctChoice: null,
    });

    // A mobile handoff can replay a join or an unacknowledged answer over HTTP before the next socket opens.
    const resumed = {
      ...seat, ...answer, answered: 1, yourAnswerCorrect: locked.yourAnswerCorrect,
      yourElapsedMs: locked.yourElapsedMs, details: locked.details, players: locked.players,
    };
    expect(await read(await guest("/join", { name: "Amy" }))).toMatchObject(resumed);
    expect(await read(await guest("/answer", answer))).toMatchObject(resumed);
    expect(await read(await guest())).toMatchObject(resumed);
    phone = await open("guest");
    phone.send(identify);
    expect(await phone.read()).toMatchObject(resumed);
    const reveal = await post("/answer", { game: 1, index: 0, choice: 1 });
    expect(reveal).toMatchObject({ phase: "reveal", you: "Alma", choice: 1, answered: 2 });
    expect(locked.yourAnswerCorrect).toBe(reveal.correctChoice === answer.choice);
    expect(await phone.read()).toMatchObject({
      ...seat, phase: "reveal", choice: 2, yourAnswerCorrect: locked.yourAnswerCorrect, players: reveal.players,
    });
    await post("/next", { game: 1, index: 0 });
    expect(await phone.read()).toMatchObject({ ...seat, phase: "finished" });
    await post("/rematch", { game: 1 });
    expect(await phone.read()).toMatchObject({ ...seat, phase: "lobby", game: 2 });
    await failed(await guest("/leave", { game: 1 }), 409);
    expect(await read(await guest("/leave", { game: 2 }))).toMatchObject({ you: null, players: [{ name: "Alma" }] });
    await phone.closedWith(4002);
    await failed(await guest(), 401);
  } finally { phone.close(); }
});

it("runs a complete room for two QR guests, keeps secrets off the display and expires it", { timeout: 20_000 }, async () => {
  const host = await Player.signUp("Hedda");
  const other = await Player.signUp("Gustav");
  let room = RoomViewSchema.parse(await host.call<RoomView>("POST", "/rooms"));
  const path = "/rooms/" + room.code;
  const guest = guests(path);
  expect(room).toMatchObject({ players: [], you: null });
  await failed(await other.raw("POST", path + "/next", { index: -1 }), 401);
  await failed(await host.raw("POST", path + "/next", { index: -1 }), 400);
  await failed(await guest("", "/join", { name: "Svea" }), 400);
  await read(await guest("a", "/join", { name: "Svea" }));
  await read(await guest("a", "/join", { name: "Svea" }));
  await failed(await guest("b", "/join", { name: "svea" }), 400);
  await read(await guest("b", "/join", { name: "Max" }));
  const tv = await guest("");
  expect(tv.headers.get("Cache-Control")).toContain("no-store");
  expect(await read(tv)).toMatchObject({ phase: "lobby", index: -1, total: 10, question: null });
  const points = [0, 0];
  for (let index = 0; index < room.total; index++) {
    room = await read(await host.raw("POST", path + "/next", { index: index - 1 }));
    expect(room).toMatchObject({ phase: "question", index, correctChoice: null, answered: 0 });
    if (index === 0) {
      await failed(await guest("c", "/join", { name: "Late" }), 409);
      await failed(await guest("c", "/answer", { index, choice: 1 }), 401);
      await failed(await guest("a", "/answer", { index, choice: 4 }), 400);
      await failed(await host.raw("POST", path + "/next", { index: -1 }), 409);
      await failed(await host.raw("POST", path + "/next", { index }), 409);
    }
    await waitForIntro();
    await read(await guest("a", "/answer", { index, choice: 0 }));
    expect(await read(await guest("a"))).toMatchObject({ you: "Svea", choice: 0 });
    const display = await guest("");
    const raw = await display.text();
    expect(raw).not.toContain("a".repeat(64));
    expect(raw).not.toContain(host.id);
    expect(checkVisibility(JSON.parse(raw))).toMatchObject({ choice: null, correctChoice: null, answered: 1 });
    expect(await read(await guest("b"))).toMatchObject({ you: "Max", choice: null });
    const revealed = await read(await guest("b", "/answer", { index, choice: 1 }));
    expect(revealed.phase).toBe("reveal");
    expect(revealed.correctChoice).not.toBeNull();
    if (revealed.correctChoice === 0) points[0]!++;
    if (revealed.correctChoice === 1) points[1]!++;
  }
  const done = await read(await host.raw("POST", path + "/next", { index: room.index }));
  expect(done).toMatchObject({ phase: "finished", question: null, correctChoice: null });
  expect(done.players).toEqual(expect.arrayContaining([{ name: "Svea", score: points[0] }, { name: "Max", score: points[1] }]));
  await failed(await host.raw("POST", path + "/next", { index: done.index }), 409);
  const stub = env.ROOM.get(env.ROOM.idFromName(done.code));
  await runInDurableObject(stub, (_instance, state) => {
    state.storage.sql.exec("UPDATE room SET state = json_set(state, '$.expiresAt', 0)");
  });
  await evictDurableObject(stub);
  await failed(await guest("a"), 404);
  expect(await runDurableObjectAlarm(stub)).toBe(true);
  await runInDurableObject(stub, (_instance, state) => {
    expect(state.storage.sql.exec("SELECT name FROM sqlite_master WHERE name='room'").toArray()).toHaveLength(0);
  });
});

it("pushes private acknowledgements and public results without granting a screen host rights", async () => {
  const host = await Player.signUp("Alva");
  const other = await Player.signUp("Adam");
  const room = await host.call<RoomView>("POST", "/rooms");
  const { open, upgrade } = sockets(room.code);
  const denied = await upgrade("host", other.session.token);
  expect(denied.status).toBe(403);
  const remote = await open("display", host.session.token);
  const tv = await open("display");
  const guest = await open("guest");
  try {
    expect(await remote.read()).toMatchObject({ phase: "lobby", you: null });
    expect(await tv.read()).toMatchObject({ phase: "lobby" });
    tv.send({ type: "next", index: -1 });
    expect(await tv.read()).toMatchObject({ error: { code: "unauthorized" } });
    guest.send({ type: "guest", ticket: "d".repeat(64) });
    expect(await guest.read()).toMatchObject({ you: null });
    guest.send({ type: "join", name: "Åsa" });
    expect(await guest.read()).toMatchObject({ you: "Åsa" });
    expect(await tv.read()).toMatchObject({ players: [{ name: "Åsa" }], you: null });
    await remote.read();
    remote.send({ type: "next", index: -1 });
    const question = RoomViewSchema.parse(await tv.read());
    expect(question).toMatchObject({ phase: "question", index: 0, correctChoice: null });
    expect(question.question!.startsAt - question.serverNow).toBe(TOPIC_INTRO_MS);
    expect(await guest.read()).toMatchObject({ question: question.question, you: "Åsa" });
    expect(await remote.read()).toMatchObject({ phase: "question" });
    await waitForIntro();
    guest.send({ type: "answer", index: 0, choice: 1 });
    expect(await guest.read()).toMatchObject({ choice: 1, phase: "reveal" });
    for (const display of [tv, remote]) {
      const shown = RoomViewSchema.parse(await display.read());
      expect(shown).toMatchObject({ you: null, choice: null, phase: "reveal", answered: 1 });
      expect(shown.correctChoice).not.toBeNull();
    }
  } finally {
    for (const client of [remote, tv, guest]) client.close();
  }
});

const spectator = { you: null, choice: null, yourAnswerCorrect: null };

it("keeps hosting optional and allows only the host to opt in or out in the lobby", async () => {
  const host = await Player.signUp("Hjördis");
  const other = await Player.signUp("Hugo");
  const room = await read(await host.raw("POST", "/rooms", {}));
  expect(room).toMatchObject({ ...spectator, players: [] });
  expect(await read(await host.raw("POST", "/rooms", { play: false }))).toMatchObject({ ...spectator, players: [] });
  await failed(await host.raw("POST", "/rooms", { play: "false" }), 400);

  const path = "/rooms/" + room.code;
  const guest = guests(path);
  const toggle = (play: boolean) => host.raw("POST", path + "/participation", { play });
  await failed(await guest("", "/participation", { play: true }), 401);
  await failed(await other.raw("POST", path + "/participation", { play: true }), 401);
  await failed(await host.raw("POST", path + "/participation", {}), 400);
  const playing = { you: "Hjördis", players: [{ name: "Hjördis", score: 0 }] };
  expect(await read(await toggle(true))).toMatchObject(playing);
  expect(await read(await toggle(true))).toMatchObject(playing);
  await failed(await guest("a", "/join", { name: "hjördis" }), 400);
  await read(await guest("b", "/join", { name: "Bob" }));
  const withdrawn = { ...spectator, players: [{ name: "Bob", score: 0 }] };
  expect(await read(await toggle(false))).toMatchObject(withdrawn);
  expect(await read(await toggle(false))).toMatchObject(withdrawn);
  expect(await read(await host.raw("POST", path + "/next", { index: -1 }))).toMatchObject(withdrawn);
  await failed(await toggle(true), 409);
  await failed(await host.raw("POST", path + "/answer", { index: 0, choice: 1 }), 401);
  await waitForIntro();
  expect(await read(await guest("b", "/answer", { index: 0, choice: 2 }))).toMatchObject({
    phase: "reveal", answered: 1, you: "Bob", choice: 2,
  });
});

it("edits a room nickname without replacing the vote, account, or host identity", async () => {
  const host = await Player.signUp("Alva");
  const room = await read(await host.raw("POST", "/rooms", { play: true }));
  const path = "/rooms/" + room.code;
  const guest = guests(path);
  const rename = (name: string) => host.raw("POST", path + "/participation", { play: true, game: 1, name });
  const vote = { categories: ["Blandat"], count: 17 };
  await read(await host.raw("POST", path + "/vote", vote));
  await read(await guest("d", "/join", { name: "Åsa" }));
  await failed(await rename("a\u030asa"), 400);
  await failed(await rename("   "), 400);
  await failed(await rename("x".repeat(17)), 400);
  const players = [{ name: "Nova", score: 0 }, { name: "Åsa", score: 0 }];
  expect(await read(await rename(" Nova "))).toMatchObject({ you: "Nova", players, voting: { mine: vote } });
  expect(await read(await guest(""))).toMatchObject({ you: null, players, voting: { mine: null } });
  expect(await host.call("GET", "/me")).toMatchObject({ name: "Alva" });
  expect(await read(await host.raw("POST", path + "/next", { index: -1 }))).toMatchObject({ you: "Nova", total: 17 });
  await failed(await rename("Ylva"), 409);
});

it("scores a host exactly once over HTTP and keeps the early verdict private across eviction", async () => {
  const host = await Player.signUp("Märta");
  const other = await Player.signUp("Arne");
  const room = await read(await host.raw("POST", "/rooms", { play: true }));
  expect(room).toMatchObject({ you: "Märta", phase: "lobby", players: [{ name: "Märta", score: 0 }] });
  const path = "/rooms/" + room.code;
  const guest = guests(path);
  await read(await guest("e", "/join", { name: "Sam" }));
  expect(await read(await host.raw("POST", path + "/next", { index: -1 }))).toMatchObject({
    you: "Märta", phase: "question", index: 0, choice: null, yourAnswerCorrect: null, correctChoice: null,
  });
  await failed(await host.raw("POST", path + "/participation", { play: false }), 409);

  // Deliberately pick the right answer so an early point leak cannot pass by chance.
  const stub = env.ROOM.get(env.ROOM.idFromName(room.code));
  const choice = await runInDurableObject(stub, (_, state) =>
    state.storage.sql.exec<{ answer: number }>("SELECT json_extract(items, '$[0].answer') AS answer FROM room_questions").one().answer,
  );
  const answer = { index: 0, choice };
  const wrong = { index: 0, choice: (choice + 1) % 4 };
  await failed(await other.raw("POST", path + "/answer", answer), 401);
  const waiting = { phase: "question", answered: 1, correctChoice: null };
  await waitForIntro();
  const locked = await read(await host.raw("POST", path + "/answer", answer));
  expect(locked.yourElapsedMs).toEqual(expect.any(Number));
  const own = { ...waiting, you: "Märta", choice, yourAnswerCorrect: true, details: locked.details, yourElapsedMs: locked.yourElapsedMs };
  expect(locked).toMatchObject(own);
  expect(await read(await host.raw("POST", path + "/answer", answer))).toMatchObject(own);
  await failed(await host.raw("POST", path + "/answer", wrong), 409);
  await failed(await host.raw("POST", path + "/next", { index: 0 }), 409);

  await evictDurableObject(stub);
  expect(await read(await host.raw("GET", path))).toMatchObject(own);
  expect(await read(await guest("e"))).toMatchObject({ ...waiting, you: "Sam", choice: null, yourAnswerCorrect: null });
  for (const display of [await guest(""), await other.raw("GET", path)]) {
    const raw = await display.text();
    expect(raw).not.toContain(host.id);
    expect(raw).not.toContain("e".repeat(64));
    const data = checkVisibility(JSON.parse(raw));
    expect(data).toMatchObject({ ...waiting, ...spectator });
    expect(data).not.toHaveProperty("yourElapsedMs");
    expect(data.players).toEqual([{ name: "Märta", score: 0 }, { name: "Sam", score: 0 }]);
  }

  const players = [{ name: "Märta", score: 1 }, { name: "Sam", score: 0 }];
  const revealed = {
    phase: "reveal", answered: 2, correctChoice: choice, details: locked.details,
    players: [{ name: "Märta", score: 1, choice }, { name: "Sam", score: 0, choice: wrong.choice }],
  };
  expect(await read(await guest("e", "/answer", wrong))).toMatchObject({
    ...revealed, you: "Sam", choice: wrong.choice, yourAnswerCorrect: false,
  });
  expect(await read(await guest(""))).toMatchObject({ ...revealed, ...spectator });
  expect(await read(await host.raw("POST", path + "/answer", answer))).toMatchObject({
    ...revealed, you: "Märta", choice, yourAnswerCorrect: true,
  });
  expect(await read(await host.raw("POST", path + "/next", { index: 0 }))).toMatchObject({
    phase: "question", index: 1, answered: 0, players, you: "Märta", choice: null, yourAnswerCorrect: null,
  });
  await failed(await host.raw("POST", path + "/answer", answer), 409);

  // Let the next question time out without waiting on the real clock.
  await waitForIntro();
  const second = await read(await host.raw("POST", path + "/answer", { index: 1, choice: 0 }));
  await runInDurableObject(stub, (_, state) => {
    state.storage.sql.exec("UPDATE room SET state = json_set(state, '$.startsAt', 0)");
  });
  await evictDurableObject(stub);
  const timedOut = await read(await guest("e"));
  expect(timedOut).not.toHaveProperty("yourElapsedMs");
  expect(timedOut).toMatchObject({
    phase: "reveal", answered: 1, you: "Sam", choice: null, yourAnswerCorrect: null, details: second.details,
    players: [{ name: "Märta", choice: 0 }, { name: "Sam", choice: null }],
  });
  expect(await read(await guest(""))).toMatchObject({ ...spectator, players: timedOut.players, details: second.details });
});

it("grants host rights only on an authenticated native upgrade and restores them on reconnect", async () => {
  const host = await Player.signUp("Alma");
  const room = await read(await host.raw("POST", "/rooms", { play: true }));
  const { open, upgrade } = sockets(room.code);
  expect((await upgrade("guest", host.session.token)).status).toBe(403);
  expect((await upgrade("host")).status).toBe(403);
  const mobile = await open("", host.session.token);
  const tv = await open("display");
  const guest = await open("guest");
  const clients = [mobile, tv, guest];
  try {
    expect(await mobile.read()).toMatchObject({ phase: "lobby", you: "Alma" });
    expect(await tv.read()).toMatchObject({ ...spectator, phase: "lobby" });
    tv.send({ type: "host", token: host.session.token });
    expect(await tv.read()).toMatchObject({ error: { code: "bad_request" } });
    tv.send({ type: "next", index: -1 });
    expect(await tv.read()).toMatchObject({ error: { code: "unauthorized" } });
    guest.send({ type: "guest", ticket: host.id });
    expect(await guest.read()).toMatchObject({ error: { code: "bad_request" } });
    guest.send({ type: "guest", ticket: "c".repeat(64) });
    expect(await guest.read()).toMatchObject(spectator);
    guest.send({ type: "join", name: "Liv" });
    expect(await guest.read()).toMatchObject({ you: "Liv" });
    const joined = { players: [{ name: "Alma", score: 0 }, { name: "Liv", score: 0 }] };
    expect(await mobile.read()).toMatchObject({ ...joined, you: "Alma" });
    expect(await tv.read()).toMatchObject({ ...joined, ...spectator });

    mobile.send({ type: "next", index: -1 });
    for (const client of clients) expect(await client.read()).toMatchObject({ phase: "question", index: 0, answered: 0 });
    await waitForIntro();
    const command = { type: "answer", index: 0, choice: 1 };
    tv.send(command);
    expect(await tv.read()).toMatchObject({ error: { code: "unauthorized" } });
    mobile.send(command);
    const locked = RoomViewSchema.parse(await mobile.read());
    expect(locked).toMatchObject({ phase: "question", you: "Alma", choice: 1, answered: 1, correctChoice: null });
    expect(typeof locked.yourAnswerCorrect).toBe("boolean");
    expect(locked.yourElapsedMs).toEqual(expect.any(Number));
    const display = await tv.read();
    expect(display).toMatchObject({ ...joined, ...spectator, answered: 1, correctChoice: null });
    expect(display).not.toHaveProperty("yourElapsedMs");
    // These different replies act as barriers. A duplicate acknowledgement would come first.
    mobile.send({ ...command, choice: 3 });
    expect(await mobile.read()).toMatchObject({ error: { code: "no_open_question" } });
    mobile.send(command);
    expect(await mobile.read()).toMatchObject({ you: "Alma", choice: 1, answered: 1, yourAnswerCorrect: locked.yourAnswerCorrect });

    // A native reconnect recovers the locked answer without a guest ticket.
    const reconnected = await open("", host.session.token);
    clients.push(reconnected);
    expect(await reconnected.read()).toMatchObject({
      you: "Alma", choice: 1, yourAnswerCorrect: locked.yourAnswerCorrect, correctChoice: null, details: locked.details,
      yourElapsedMs: locked.yourElapsedMs,
    });
    guest.send({ ...command, choice: 2 });
    const reveal = RoomViewSchema.parse(await tv.read());
    expect(reveal).toMatchObject({ ...spectator, phase: "reveal", answered: 2, details: locked.details });
    expect(reveal).not.toHaveProperty("yourElapsedMs");
    expect(reveal.players).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "Alma", choice: 1 }), expect.objectContaining({ name: "Liv", choice: 2 }),
    ]));
    expect(reveal.correctChoice).not.toBeNull();
    expect(locked.yourAnswerCorrect).toBe(reveal.correctChoice === 1);
    const publicResult = { phase: "reveal", players: reveal.players, details: locked.details };
    expect(await guest.read()).toMatchObject({ ...publicResult, you: "Liv", choice: 2, yourAnswerCorrect: reveal.correctChoice === 2 });
    for (const client of [mobile, reconnected]) {
      expect(await client.read()).toMatchObject({ ...publicResult, you: "Alma", choice: 1, yourAnswerCorrect: locked.yourAnswerCorrect });
    }

    // Reverse the order. The guest sees their own verdict, then the host triggers reveal.
    reconnected.send({ type: "next", index: 0 });
    for (const client of clients) {
      expect(await client.read()).toMatchObject({ phase: "question", index: 1, choice: null, yourAnswerCorrect: null });
    }
    await waitForIntro();
    guest.send({ type: "answer", index: 1, choice: 0 });
    const first = RoomViewSchema.parse(await guest.read());
    expect(first).toMatchObject({ phase: "question", you: "Liv", choice: 0, correctChoice: null });
    expect(typeof first.yourAnswerCorrect).toBe("boolean");
    for (const client of [mobile, reconnected]) {
      expect(await client.read()).toMatchObject({ you: "Alma", choice: null, yourAnswerCorrect: null, answered: 1, correctChoice: null });
    }
    expect(await tv.read()).toMatchObject({ ...spectator, answered: 1, correctChoice: null });
    reconnected.send({ type: "answer", index: 1, choice: 3 });
    const last = RoomViewSchema.parse(await tv.read());
    expect(last).toMatchObject({ ...spectator, phase: "reveal", answered: 2, details: first.details });
    expect(last.players).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "Alma", choice: 3 }), expect.objectContaining({ name: "Liv", choice: 0 }),
    ]));
    expect(last.correctChoice).not.toBeNull();
    expect(first.yourAnswerCorrect).toBe(last.correctChoice === 0);
    expect(await guest.read()).toMatchObject({ phase: "reveal", you: "Liv", choice: 0, yourAnswerCorrect: first.yourAnswerCorrect });
    for (const client of [mobile, reconnected]) {
      expect(await client.read()).toMatchObject({ phase: "reveal", you: "Alma", choice: 3, yourAnswerCorrect: last.correctChoice === 3 });
    }
    reconnected.send({ type: "next", index: 1 });
    expect(await reconnected.read()).toMatchObject({ phase: "question", index: 2, you: "Alma" });
  } finally {
    for (const client of clients) client.close();
  }
});

it("binds HTTP votes to the authenticated seat and persists a custom draw across evictions", async () => {
  const host = await Player.signUp("Albin");
  const other = await Player.signUp("Lisa");
  const room = await read(await host.raw("POST", "/rooms", { play: true }));
  const path = "/rooms/" + room.code;
  const guest = guests(path);
  const stub = env.ROOM.get(env.ROOM.idFromName(room.code));
  const { categories, maxCount } = room.voting!;
  expect(categories[0]).toBe(MIXED_CATEGORY);
  expect(room.voting).toMatchObject({ counts: [5, 10, 15, 20], voters: 0, leaders: [], mine: null });
  const category = categories[1]!;
  const hostVote = { categories: [category], count: null };
  const guestVote = { categories: [], count: 3 };
  await failed(await guest("", "/vote", guestVote), 401);
  await failed(await guest("a", "/vote", guestVote), 401);
  await failed(await other.raw("POST", path + "/vote", hostVote), 401);
  await read(await guest("a", "/join", { name: "Lo" }));
  for (const invalid of [
    { categories: ["Okänd"] }, { categories: [category, category] }, { categories: categories.slice(1, 5) },
    { categories: [MIXED_CATEGORY, category] }, { categories: [], count: 0 }, { categories: [], count: maxCount + 1 },
  ]) await failed(await host.raw("POST", path + "/vote", invalid), 400);

  const leaders = [{ category, votes: 1 }];
  expect(await read(await host.raw("POST", path + "/vote", { categories: [category] }))).toMatchObject({
    you: "Albin", total: 10, voting: { voters: 1, mine: hostVote, leaders },
  });
  // A body field cannot override the ticket supplied by the guest's header.
  const cast = await read(await guest("a", "/vote", { ...guestVote, ticket: host.id }));
  expect(cast).toMatchObject({ you: "Lo", total: 3, voting: { voters: 2, leaders, mine: guestVote } });
  await evictDurableObject(stub);
  const publicVote = { ...cast.voting, mine: null };
  expect(await read(await host.raw("GET", path))).toMatchObject({ you: "Albin", voting: { ...publicVote, mine: hostVote } });
  expect(await read(await guest("a"))).toMatchObject({ you: "Lo", voting: cast.voting });
  for (const res of [await guest(""), await other.raw("GET", path)]) {
    expect(await read(res)).toMatchObject({ ...spectator, total: 3, voting: publicVote });
  }

  const started = await read(await host.raw("POST", path + "/next", { index: -1 }));
  expect(started).toMatchObject({ phase: "question", total: 3, question: { category, total: 3 } });
  await failed(await host.raw("POST", path + "/vote", hostVote), 409);
  await failed(await guest("a", "/vote", guestVote), 409);
  await evictDurableObject(stub);
  const resumed = await read(await guest("a"));
  expect(resumed).toMatchObject({
    phase: "question", total: 3, you: "Lo",
    question: { question: started.question!.question, options: started.question!.options, startsAt: started.question!.startsAt },
  });
  await runInDurableObject(stub, (_, state) => {
    const row = state.storage.sql.exec<{ state: string; items: string }>("SELECT state, items FROM room JOIN room_questions USING (id)").one();
    expect(JSON.parse(row.state)).not.toHaveProperty("questions");
    expect(JSON.parse(row.state)).not.toHaveProperty("voting");
    expect(JSON.parse(row.items)).toMatchObject([{ category }, { category }, { category }]);
  });
});

it("sends a guest's private vote once, broadcasts leaders and starts the winning mixed quiz", async () => {
  const host = await Player.signUp("Frida");
  const room = await read(await host.raw("POST", "/rooms", { play: true }));
  const guest = guests("/rooms/" + room.code);
  await read(await guest("c", "/join", { name: "Leo" }));
  const { open } = sockets(room.code);
  const remote = await open("host", host.session.token);
  const tv = await open("display");
  const phone = await open("guest");
  try {
    const category = room.voting!.categories[1]!;
    const hostVote = { categories: [category], count: 19 };
    const mixed = { categories: [MIXED_CATEGORY], count: 8 };
    const command = { type: "vote", ...mixed };
    expect(await remote.read()).toMatchObject({ you: "Frida", voting: { mine: null } });
    expect(await tv.read()).toMatchObject({ ...spectator, voting: { voters: 0 } });
    for (const client of [phone, tv]) {
      client.send(command);
      expect(await client.read()).toMatchObject({ error: { code: "unauthorized" } });
    }
    phone.send({ type: "guest", ticket: "c".repeat(64) });
    expect(await phone.read()).toMatchObject({ you: "Leo", voting: { mine: null } });
    remote.send({ type: "vote", ...hostVote });
    const single = { voters: 1, leaders: [{ category, votes: 1 }] };
    expect(await remote.read()).toMatchObject({ total: 19, voting: { ...single, mine: hostVote } });
    expect(await tv.read()).toMatchObject({ total: 19, voting: { ...single, mine: null } });

    // Mixed wins the tie. Only the authenticated seats get their own ballot.
    const tied = { voters: 2, leaders: [{ category: MIXED_CATEGORY, votes: 1 }] };
    const receipt = { you: "Leo", total: 8, voting: { ...tied, mine: mixed } };
    phone.send(command);
    expect(await phone.read()).toMatchObject(receipt);
    expect(await remote.read()).toMatchObject({ you: "Frida", total: 8, voting: { ...tied, mine: hostVote } });
    expect(await tv.read()).toMatchObject({ ...spectator, total: 8, voting: { ...tied, mine: null } });
    // A replay must not queue another frame on the other screens.
    phone.send(command);
    expect(await phone.read()).toMatchObject(receipt);
    phone.send({ type: "vote", categories: [], count: null });
    expect(await phone.read()).toMatchObject({ total: 19, voting: { ...single, mine: null } });
    expect(await remote.read()).toMatchObject({ total: 19, voting: { ...single, mine: hostVote } });
    expect(await tv.read()).toMatchObject({ total: 19, voting: { ...single, mine: null } });
    phone.send(command);
    expect(await phone.read()).toMatchObject(receipt);
    expect(await remote.read()).toMatchObject({ total: 8, voting: { ...tied, mine: hostVote } });
    expect(await tv.read()).toMatchObject({ total: 8, voting: { ...tied, mine: null } });

    remote.send({ type: "next", index: -1 });
    for (const client of [remote, tv, phone]) {
      expect(await client.read()).toMatchObject({ phase: "question", total: 8, index: 0, question: { total: 8 } });
    }
    for (const client of [phone, remote]) {
      client.send(command);
      expect(await client.read()).toMatchObject({ error: { code: "not_your_turn" } });
    }
  } finally {
    for (const client of [remote, tv, phone]) client.close();
  }
});

it("migrates a legacy room's inline questions on its next move without reshuffling", async () => {
  const host = await Player.signUp("Pia");
  const room = await read(await host.raw("POST", "/rooms", { play: true }));
  const path = "/rooms/" + room.code;
  const stub = env.ROOM.get(env.ROOM.idFromName(room.code));
  const original = await runInDurableObject(stub, async (_, state) => {
    // Reconstruct the 0001 layout in this isolated test room and restart its real constructor.
    const { items } = state.storage.sql.exec<{ items: string }>("SELECT items FROM room_questions").one();
    state.storage.sql.exec("UPDATE room SET state = json_set(json_remove(state, '$.voting', '$.game'), '$.questions', json(?))", items);
    state.storage.sql.exec("DROP TABLE room_questions; DROP TABLE room_departures; DELETE FROM __migrations WHERE name!='0001_room'");
    await state.storage.sync();
    return items;
  });
  await evictDurableObject(stub);
  const lobby = await read(await host.raw("GET", path));
  expect(lobby).toMatchObject({ phase: "lobby", total: 10, you: "Pia" });
  expect(lobby.game).toBe(1);
  expect(lobby).not.toHaveProperty("voting");
  expect(await stub.getMigrationStatus()).toMatchObject({ applied: ["0001_room", "0002_questions", "0003_departures"], pending: [] });
  await failed(await host.raw("POST", path + "/vote", { categories: [], count: 3 }), 409);
  const start = await read(await host.raw("POST", path + "/next", { index: -1 }));
  const [first] = JSON.parse(original);
  expect(start.question).toMatchObject({ question: first.question, options: first.options });
  await evictDurableObject(stub);
  await waitForIntro();
  const reveal = await read(await host.raw("POST", path + "/answer", { index: 0, choice: first.answer }));
  expect(reveal).toMatchObject({ phase: "reveal", yourAnswerCorrect: true, players: [{ name: "Pia", score: 1 }] });
  await runInDurableObject(stub, (_, state) => {
    const row = state.storage.sql.exec<{ state: string; items: string }>("SELECT state, items FROM room JOIN room_questions USING (id)").one();
    expect(JSON.parse(row.state)).not.toHaveProperty("questions");
    expect(JSON.parse(row.items)).toEqual(JSON.parse(original));
  });
});

async function finishedParty() {
  const host = await Player.signUp("Mira");
  const room = await read(await host.raw("POST", "/rooms", { play: true }));
  const path = "/rooms/" + room.code;
  const post = (action: string, body: unknown) => host.raw("POST", path + action, body);
  const guest = guests(path);
  const stub = env.ROOM.get(env.ROOM.idFromName(room.code));
  await read(await guest("a", "/join", { name: "Maj" }));
  await read(await guest("b", "/join", { name: "Ted" }));
  await read(await post("/vote", { categories: [], count: 1 }));
  await read(await post("/next", { index: -1 }));
  await failed(await post("/rematch", { game: 1 }), 409);
  const choice = await runInDurableObject(stub, (_, state) =>
    state.storage.sql.exec<{ answer: number }>("SELECT json_extract(items, '$[0].answer') AS answer FROM room_questions").one().answer,
  );
  await waitForIntro();
  await read(await post("/answer", { index: 0, choice }));
  await read(await guest("a", "/answer", { index: 0, choice }));
  await read(await guest("b", "/answer", { index: 0, choice }));
  const done = await read(await post("/next", { index: 0 }));
  expect(done).toMatchObject({ phase: "finished", game: 1, players: [{ score: 1 }, { score: 1 }, { score: 1 }] });
  return { room, path, post, guest, stub };
}

it("reopens the same room on every connected screen and keeps guest sockets playable without another join", async () => {
  const { room, path, post, guest } = await finishedParty();
  const other = await Player.signUp("Alex");
  await failed(await guest("a", "/rematch", { game: 1 }), 401);
  await failed(await other.raw("POST", path + "/rematch", { game: 1 }), 401);
  await failed(await post("/rematch", {}), 400);
  const { open } = sockets(room.code);
  const tv = await open("display");
  const maj = await open("guest");
  const ted = await open("guest");
  const clients = [tv, maj, ted];
  try {
    maj.send({ type: "guest", ticket: "a".repeat(64) });
    ted.send({ type: "guest", ticket: "b".repeat(64) });
    for (const client of clients) expect(await client.read()).toMatchObject({ phase: "finished", game: 1 });
    const lobby = {
      code: room.code, game: 2, phase: "lobby", index: -1, total: 10, answered: 0,
      players: [{ name: "Mira", score: 0 }, { name: "Maj", score: 0 }, { name: "Ted", score: 0 }],
      choice: null, yourAnswerCorrect: null, question: null, voting: { voters: 0, leaders: [], mine: null },
    };
    expect(await read(await post("/rematch", { game: 1 }))).toMatchObject({ ...lobby, you: "Mira" });
    expect(await tv.read()).toMatchObject({ ...lobby, you: null });
    expect(await maj.read()).toMatchObject({ ...lobby, you: "Maj" });
    expect(await ted.read()).toMatchObject({ ...lobby, you: "Ted" });

    const vote = { categories: [], count: 1 };
    maj.send({ type: "vote", ...vote });
    expect(await maj.read()).toMatchObject({ error: { code: "wrong_question" } });
    maj.send({ type: "vote", game: 2, ...vote });
    expect(await maj.read()).toMatchObject({ game: 2, you: "Maj", total: 1, voting: { mine: vote } });
    expect(await tv.read()).toMatchObject({ game: 2, total: 1, voting: { voters: 1, mine: null } });
    // A replay of the host's HTTP request must not erase the vote or broadcast a second reset.
    expect(await read(await post("/rematch", { game: 1 }))).toMatchObject({ game: 2, total: 1, voting: { voters: 1 } });
    await read(await post("/next", { game: 2, index: -1 }));
    for (const client of clients) expect(await client.read()).toMatchObject({ phase: "question", game: 2, index: 0, total: 1 });
    maj.send({ type: "answer", game: 1, index: 0, choice: 1 });
    expect(await maj.read()).toMatchObject({ error: { code: "wrong_question" } });
    await waitForIntro();
    maj.send({ type: "answer", game: 2, index: 0, choice: 2 });
    expect(await maj.read()).toMatchObject({ game: 2, you: "Maj", choice: 2, answered: 1 });
    expect(await tv.read()).toMatchObject({ game: 2, ...spectator, answered: 1 });
  } finally {
    for (const client of clients) client.close();
  }
});

it("rejects stale first-game commands after eviction, even when the new question has the same index", async () => {
  const { post, guest, stub } = await finishedParty();
  const stale = async (res: Response) => {
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { code: "wrong_question" } });
  };
  await read(await post("/rematch", { game: 1 }));
  await evictDurableObject(stub);
  expect(await read(await guest("b"))).toMatchObject({ you: "Ted", phase: "lobby", game: 2 });
  for (const old of [{}, { game: 1 }]) {
    await stale(await post("/participation", { ...old, play: false }));
    await stale(await guest("a", "/vote", { ...old, categories: [], count: 3 }));
    await stale(await post("/next", { ...old, index: -1 }));
  }
  expect(await read(await post("/participation", { game: 2, play: true }))).toMatchObject({ game: 2, you: "Mira" });
  await read(await post("/vote", { game: 2, categories: [], count: 1 }));
  expect(await read(await post("/next", { game: 2, index: -1 }))).toMatchObject({ game: 2, phase: "question", total: 1 });
  await stale(await post("/rematch", { game: 1 }));
  for (const old of [{}, { game: 1 }]) {
    await stale(await post("/answer", { ...old, index: 0, choice: 1 }));
    await stale(await guest("a", "/answer", { ...old, index: 0, choice: 1 }));
  }
  await waitForIntro();
  const answer = { game: 2, index: 0, choice: 0 };
  expect(await read(await post("/answer", answer))).toMatchObject({ game: 2, answered: 1, choice: 0 });
  await read(await guest("a", "/answer", answer));
  expect(await read(await guest("b", "/answer", answer))).toMatchObject({ game: 2, phase: "reveal", answered: 3 });
  expect(await read(await post("/next", { game: 2, index: 0 }))).toMatchObject({ game: 2, phase: "finished" });
  await stale(await post("/rematch", { game: 1 }));
  expect(await read(await post("/rematch", { game: 2 }))).toMatchObject({ game: 3, phase: "lobby" });
});

it("cancels an active quiz for every screen and replaces the question alarm with lobby expiry", async () => {
  const host = await Player.signUp("Alva");
  const other = await Player.signUp("Max");
  const room = await read(await host.raw("POST", "/rooms"));
  const path = "/rooms/" + room.code;
  const post = (action: string, body: unknown) => host.raw("POST", path + action, body);
  const guest = guests(path);
  const stub = env.ROOM.get(env.ROOM.idFromName(room.code));
  const alarm = () => runInDurableObject(stub, (_, state) => state.storage.getAlarm());
  await read(await guest("a", "/join", { name: "Maj" }));
  await failed(await post("/cancel", { game: 1 }), 409);
  await read(await post("/next", { index: -1 }));
  const deadline = await alarm();
  await failed(await post("/cancel", {}), 400);
  await failed(await other.raw("POST", path + "/cancel", { game: 1 }), 401);
  await failed(await guest("a", "/cancel", { game: 1 }), 401);
  const { open } = sockets(room.code);
  const screen = await open("display");
  const phone = await open("host", host.session.token);
  const maj = await open("guest");
  const clients = [screen, phone, maj];
  try {
    maj.send({ type: "guest", ticket: "a".repeat(64) });
    for (const client of clients) expect(await client.read()).toMatchObject({ game: 1, phase: "question" });
    const lobby = {
      game: 2, phase: "lobby", code: room.code, question: null, answered: 0,
      voting: { voters: 0, mine: null }, players: [{ name: "Maj", score: 0 }],
    };
    expect(await read(await post("/cancel", { game: 1 }))).toMatchObject({ ...lobby, you: null });
    expect(await screen.read()).toMatchObject({ ...lobby, you: null });
    expect(await phone.read()).toMatchObject({ ...lobby, you: null });
    expect(await maj.read()).toMatchObject({ ...lobby, you: "Maj" });
    expect(await alarm()).toBeGreaterThan(deadline!);
    expect(await read(await post("/cancel", { game: 1 }))).toMatchObject(lobby);
    phone.send({ type: "next", game: 2, index: -1 });
    for (const client of clients) expect(await client.read()).toMatchObject({ game: 2, phase: "question" });
    await failed(await post("/cancel", { game: 1 }), 409);
    maj.send({ type: "answer", game: 1, index: 0, choice: 1 });
    expect(await maj.read()).toMatchObject({ error: { code: "wrong_question" } });
    await waitForIntro();
    maj.send({ type: "answer", game: 2, index: 0, choice: 1 });
    for (const client of clients) expect(await client.read()).toMatchObject({ phase: "reveal", answered: 1 });
    expect(await read(await post("/cancel", { game: 2 }))).toMatchObject({ ...lobby, game: 3 });
    for (const client of clients) expect(await client.read()).toMatchObject({ ...lobby, game: 3 });
  } finally {
    for (const client of clients) client.close();
  }
});

it("retires every guest connection before broadcasting a kick, persists the ban and drops the private ballot", async () => {
  const host = await Player.signUp("Alva");
  const other = await Player.signUp("Max");
  const room = await read(await host.raw("POST", "/rooms", { play: true }));
  const path = "/rooms/" + room.code;
  const guest = guests(path);
  const kick = (name: string, game = 1) => host.raw("POST", path + "/kick", { game, name });
  const action = { name: "Maj", game: 1 };
  await read(await guest("a", "/join", { name: "Maj" }));
  await read(await guest("b", "/join", { name: "Kim" }));
  await read(await guest("a", "/vote", { categories: [], count: 1 }));
  await failed(await guest("b", "/kick", action), 401);
  await failed(await other.raw("POST", path + "/kick", action), 401);
  await failed(await host.raw("POST", path + "/kick", { name: "Maj" }), 400);
  await failed(await host.raw("POST", path + "/leave", { game: 1 }), 401);
  await failed(await kick("Alva"), 400);
  await failed(await kick("maj"), 404);
  await failed(await kick("Maj", 2), 409);
  const { open } = sockets(room.code);
  const tv = await open("display");
  const kim = await open("guest");
  const tabs = [await open("guest"), await open("guest")];
  try {
    kim.send({ type: "guest", ticket: "b".repeat(64) });
    for (const tab of tabs) tab.send({ type: "guest", ticket: "a".repeat(64) });
    for (const client of [kim, tv, ...tabs]) expect(await client.read()).toMatchObject({ total: 1, voting: { voters: 1 } });
    const lobby = {
      game: 1, phase: "lobby", total: 10, players: [{ name: "Alva" }, { name: "Kim" }],
      voting: { voters: 0, leaders: [], mine: null },
    };
    expect(await read(await kick("Maj"))).toMatchObject({ ...lobby, you: "Alva" });
    for (const tab of tabs) await tab.closedWith(4003);
    expect(await tv.read()).toMatchObject({ ...lobby, you: null });
    expect(await kim.read()).toMatchObject({ ...lobby, you: "Kim" });
  } finally {
    for (const client of [tv, kim, ...tabs]) client.close();
  }
  await evictDurableObject(env.ROOM.get(env.ROOM.idFromName(room.code)));
  await failed(await guest("a"), 401);
  await failed(await guest("a", "/join", { name: "Annan" }), 401);
  await failed(await guest("a", "/vote", { categories: [], count: 5 }), 401);
  const retry = await open("guest");
  try {
    retry.send({ type: "guest", ticket: "a".repeat(64) });
    await retry.closedWith(4003);
  } finally { retry.close(); }
  expect(await read(await guest("b"))).toMatchObject({ you: "Kim", players: [{ name: "Alva" }, { name: "Kim" }] });
});

it("refreshes all remaining devices privately after departure, reveals when ready, and unlocks an empty room", async () => {
  const host = await Player.signUp("Alva");
  const room = await read(await host.raw("POST", "/rooms"));
  const path = "/rooms/" + room.code;
  const guest = guests(path);
  const post = (action: string, body: unknown) => host.raw("POST", path + action, body);
  const leave = (ticket: string, game = 1) => guest(ticket, "/leave", { game });
  for (const [ticket, name] of [["a", "Maj"], ["b", "Kim"], ["c", "Liv"]] as const) {
    await read(await guest(ticket, "/join", { name }));
  }
  await read(await post("/next", { index: -1 }));
  await waitForIntro();
  await read(await guest("a", "/answer", { index: 0, choice: 1 }));
  await failed(await leave(""), 401);
  await failed(await leave("d"), 401);
  await failed(await guest("b", "/leave", {}), 400);
  await failed(await leave("b", 2), 409);
  const { open } = sockets(room.code);
  const tv = await open("display");
  const maj = await open("guest");
  const kim = await open("guest");
  const liv = await open("guest");
  try {
    for (const [client, ticket] of [[maj, "a"], [kim, "b"], [liv, "c"]] as const) {
      client.send({ type: "guest", ticket: ticket.repeat(64) });
    }
    for (const client of [tv, maj, kim, liv]) expect(await client.read()).toMatchObject({ phase: "question", answered: 1 });
    const waiting = { phase: "question", answered: 1, correctChoice: null, players: [{ name: "Maj" }, { name: "Liv" }] };
    expect(await read(await leave("b"))).toMatchObject({ ...waiting, you: null, choice: null });
    await kim.closedWith(4002);
    expect(await tv.read()).toMatchObject({ ...waiting, you: null, choice: null });
    expect(await maj.read()).toMatchObject({ ...waiting, you: "Maj", choice: 1 });
    expect(await liv.read()).toMatchObject({ ...waiting, you: "Liv", choice: null });
    await failed(await guest("b", "/answer", { index: 0, choice: 2 }), 401);
    const reveal = { phase: "reveal", answered: 1, players: [{ name: "Maj", choice: 1 }] };
    expect(await read(await post("/kick", { game: 1, name: "Liv" }))).toMatchObject(reveal);
    await liv.closedWith(4003);
    expect(await tv.read()).toMatchObject(reveal);
    expect(await maj.read()).toMatchObject(reveal);
    const lobby = { game: 2, phase: "lobby", players: [], question: null, correctChoice: null, voting: { voters: 0 } };
    expect(await read(await leave("a"))).toMatchObject(lobby);
    await maj.closedWith(4002);
    expect(await tv.read()).toMatchObject(lobby);
    await failed(await guest("b", "/join", { name: "Kim" }), 401);
    const retry = await open("guest");
    try {
      retry.send({ type: "guest", ticket: "b".repeat(64) });
      await retry.closedWith(4002);
    } finally { retry.close(); }
    expect(await read(await guest("d", "/join", { name: "Kim" }))).toMatchObject({ game: 2, you: "Kim" });
    await failed(await post("/kick", { game: 1, name: "Kim" }), 409);
    expect(await read(await post("/next", { game: 2, index: -1 }))).toMatchObject({ phase: "question", players: [{ name: "Kim" }] });
  } finally {
    for (const client of [tv, maj, kim, liv]) client.close();
  }
});

it("accepts departures from a finished game without carrying removed seats into the rematch", async () => {
  const { guest, post } = await finishedParty();
  await failed(await post("/cancel", { game: 1 }), 409);
  expect(await read(await guest("a", "/leave", { game: 1 }))).toMatchObject({
    phase: "finished", players: [{ name: "Mira", score: 1 }, { name: "Ted", score: 1 }],
  });
  expect(await read(await post("/kick", { game: 1, name: "Ted" }))).toMatchObject({
    phase: "finished", players: [{ name: "Mira", score: 1 }],
  });
  expect(await read(await post("/rematch", { game: 1 }))).toMatchObject({ game: 2, players: [{ name: "Mira", score: 0 }] });
  await failed(await guest("a", "/join", { name: "Maj" }), 401);
  await failed(await guest("b", "/join", { name: "Ted" }), 401);
});

it("reopens the lobby when the final guest leaves a podium with a non-playing host", async () => {
  const host = await Player.signUp("Alva");
  const room = await read(await host.raw("POST", "/rooms"));
  const path = "/rooms/" + room.code;
  const guest = guests(path);
  const post = (action: string, body: unknown) => host.raw("POST", path + action, body);
  await read(await guest("a", "/join", { name: "Maj" }));
  await read(await guest("a", "/vote", { categories: [], count: 1 }));
  await read(await post("/next", { index: -1 }));
  await waitForIntro();
  await read(await guest("a", "/answer", { index: 0, choice: 1 }));
  expect(await read(await post("/next", { index: 0 }))).toMatchObject({ phase: "finished" });
  const lobby = { phase: "lobby", game: 2, total: 10, players: [], voting: { voters: 0 } };
  expect(await read(await post("/kick", { game: 1, name: "Maj" }))).toMatchObject(lobby);
  expect(await read(await host.raw("GET", path))).toMatchObject(lobby);
  await failed(await post("/rematch", { game: 1 }), 409);
});

it("keeps the TV and host in Swedish when the last answer is sent by an English guest", async () => {
  const host = await Player.signUp("Alva");
  const room = await host.call<RoomView>("POST", "/rooms");
  const { open } = sockets(room.code);
  const remote = await open("display", host.session.token);
  const tv = await open("display");
  const guest = await open("guest");
  try {
    await Promise.all([tv.read(), remote.read()]);
    guest.send({ type: "guest", ticket: "b".repeat(64) });
    await guest.read();
    guest.send({ type: "join", name: "Amy", language: "en" });
    expect(await guest.read()).toMatchObject({ language: "en", you: "Amy" });
    await Promise.all([tv.read(), remote.read()]);
    remote.send({ type: "next", index: -1 });
    const first = RoomViewSchema.parse(await tv.read());
    await remote.read();
    const translated = RoomViewSchema.parse(await guest.read());
    expect(first.language).toBe("sv");
    expect(translated.language).toBe("en");
    await waitForIntro();
    guest.send({ type: "answer", index: 0, choice: 1 });
    const personal = RoomViewSchema.parse(await guest.read());
    expect(personal).toMatchObject({ language: "en", phase: "reveal", choice: 1 });
    expect(personal.question!.question).toBe(translated.question!.question);
    for (const display of [tv, remote]) {
      const current = checkVisibility(await display.read());
      expect(current).toMatchObject({ language: "sv", phase: "reveal", you: null, choice: null });
      expect(current.question!.question).toBe(first.question!.question);
      expect(current.question!.options).toEqual(first.question!.options);
    }
  } finally {
    for (const client of [remote, tv, guest]) client.close();
  }
});
