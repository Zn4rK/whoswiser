import { APP_NAME, RoomCodeSchema, type RoomView } from "@klokduell/shared";
import { safeStorage } from "../backend/storage";
import { h } from "../ui/dom";
import { connectRoom } from "./connection";
import { tvWakeLock } from "./awake";
import { castSounds } from "./sound";
import { ballot } from "./ballot";
import { listenForRoom, prepareSender, type CastControls } from "./cast";
import { back, board, button, form, intro, lobby, stage, statusText, tag } from "./views";
import "./room.css";

const storage = safeStorage();
const tv = location.pathname === "/tv";
const host = location.pathname === "/host";
const guest = !tv && !host;
const query = new URLSearchParams(location.search);
const token = storage.get("klokduell:token");

function ticketFor(code: string) {
  const key = "soffquiz:" + code;
  const existing = storage.get(key);
  if (existing) return existing;
  const ticket = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, "0")).join("");
  storage.set(key, ticket);
  return ticket;
}

export function startRoom(root: HTMLElement) {
  document.title = "Soffquiz · " + APP_NAME;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#4120a4");
  root.className = "sofa " + (guest ? "phone" : host ? "host" : "tv");
  const content = h("main");
  const notice = h("div.sofa-notice", { role: "alert" });
  const controls = h("footer");
  const awake = tv ? tvWakeLock() : undefined;
  const receiver = tv && (query.has("cast") || /CrKey/i.test(navigator.userAgent));
  const sounds = receiver ? castSounds() : undefined;
  // TVs cannot scroll. Start with large type and shrink only the specific
  // question or leaderboard that needs more room at the actual screen size.
  function fitTV() {
    const section = content.querySelector("section");
    if (!tv || !section) return;
    section.style.removeProperty("font-size");
    const safeHeight = root.clientHeight * .915;
    if (section.offsetHeight <= safeHeight) return;
    let low = .4, high = 1;
    for (let step = 0; step < 6; step++) {
      const mid = (low + high) / 2;
      section.style.fontSize = mid + "em";
      if (section.offsetHeight > safeHeight) high = mid;
      else low = mid;
    }
    section.style.fontSize = low + "em";
  }
  if (tv) {
    window.addEventListener("resize", fitTV);
    document.fonts?.addEventListener("loadingdone", fitTV);
  }
  root.replaceChildren(content, controls, notice);

  let room: RoomView | undefined;
  let code = "";
  let fingerprint = "";
  let connection: ReturnType<typeof connectRoom> | undefined;
  let remainingAt = 0;
  let sending = false;
  const castButtons = h("span", { style: { display: "contents" } });
  let cast: CastControls | undefined;

  const say = (text: string) => { notice.textContent = text; };

  function showCastButtons() {
    castButtons.replaceChildren();
    if (!cast) return;
    const { start, stop, shown } = cast;
    if (shown !== code) castButtons.append(h("button.sofa-link", {
      type: "button", onclick: () => start(code).catch(() => say("Kunde inte casta. Öppna tv-vyn i stället.")),
    }, stop ? "Visa rummet på tv" : "Casta till tv"));
    if (stop) castButtons.append(h("button.sofa-link", { type: "button", onclick: stop }, "Stoppa cast"));
  }

  function voteButton(view: RoomView) {
    const voting = view.voting;
    if (!voting || !view.you) return null;
    return button(voting.mine ? "Ändra min röst" : "Rösta på quizet", () => {
      ballot(root, voting, (vote) => connection?.send({ type: "vote", game: view.game, ...vote }));
    });
  }

  async function participate(view: RoomView, play: boolean, name?: string) {
    say("");
    const currentCode = code;
    try {
      const response = await fetch("/api/rooms/" + currentCode + "/participation", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ play, game: view.game, name }), signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error();
      const updated: RoomView = await response.json();
      if (code === currentCode && room?.phase === "lobby" && room.game === view.game && room.serverNow <= updated.serverNow) show(updated);
      return true;
    } catch {
      if (!name && room?.phase === "lobby") say("Kunde inte ändra ditt deltagande. Kontrollera att ditt namn är ledigt.");
      return false;
    }
  }

  function rename(view: RoomView) {
    const sheet = h("dialog.sofa-name");
    const issue = h("p", { role: "alert" });
    const field = form("Ditt namn i rummet", 16, "Spara namn", async (name) => {
      if (await participate(view, true, name)) sheet.close();
      else issue.textContent = "Kontrollera att namnet är ledigt och försök igen.";
    });
    const input = field.querySelector("input")!;
    input.value = view.you ?? "";
    sheet.append(field, issue, h("button.sofa-link", { type: "button", onclick: () => sheet.close() }, "Avbryt"));
    sheet.addEventListener("close", () => sheet.remove(), { once: true });
    root.append(sheet);
    sheet.showModal();
    input.select();
  }

  async function rematch(view: RoomView) {
    if (sending) return;
    sending = true;
    say("");
    try {
      const response = await fetch("/api/rooms/" + view.code + "/rematch", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ game: view.game }), signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error();
      const lobby: RoomView = await response.json();
      if (code === view.code && room?.game === view.game) show(lobby);
    } catch {
      if (room?.game === view.game) say("Kunde inte starta en ny omgång. Försök igen.");
    } finally { sending = false; }
  }

  function showControls(view: RoomView) {
    controls.replaceChildren();
    if (!host) return;
    showCastButtons();
    if (view.phase === "finished") {
      controls.append(button("Spela igen", () => rematch(view)),
        h("button.sofa-link", { type: "button", onclick: create }, "Skapa nytt rum"), castButtons, back());
      return;
    }
    if (view.phase === "lobby") {
      const input = h("input", { type: "checkbox", checked: !!view.you });
      input.addEventListener("change", async () => {
        input.disabled = true;
        if (!await participate(view, input.checked)) input.checked = !!room?.you;
        input.disabled = false;
      });
      controls.append(h("label.sofa-join", input, "Jag spelar också"));
      if (view.you) controls.append(h("button.sofa-link", { type: "button", onclick: () => rename(view) }, "Byt namn"));
      const vote = voteButton(view);
      if (vote) controls.append(vote);
    }
    const display = h("a.sofa-link", { href: "/tv?room=" + code, target: "_blank", rel: "noopener" }, "Öppna tv-vyn ↗");
    controls.append(display, castButtons);
    if (view.phase !== "question") {
      const text = view.phase === "lobby" ? "Starta quizet" : view.index === view.total - 1 ? "Visa resultat" : "Nästa fråga";
      const next = button(text, () => connection?.send({ type: "next", game: view.game, index: view.index }), !view.players.length);
      controls.append(next);
      // Give everyone time to read the answer.
      if (view.phase === "reveal") {
        next.disabled = true;
        window.setTimeout(() => { next.disabled = false; }, 1500);
      }
    }
  }

  function tick() {
    if (room?.phase !== "question") return;
    const ms = Math.max(0, remainingAt - performance.now());
    sounds?.tick(Math.ceil(ms / 1000));
    const clock = content.querySelector(".sofa-seconds");
    if (clock) clock.textContent = Math.ceil(ms / 1000) + " s";
    const bar = content.querySelector<HTMLElement>(".sofa-track i");
    if (bar) bar.style.transform = "scaleX(" + Math.min(1, ms / room.question!.timeLimitMs) + ")";
    if (ms === 0) content.querySelectorAll<HTMLButtonElement>(".sofa-option").forEach((el) => { el.disabled = true; });
  }
  let ticker = 0;
  function rotateNames() {
    for (const names of content.querySelectorAll(".sofa-picks")) {
      const current = names.querySelector<HTMLElement>("span:not([hidden])");
      if (!current) continue;
      current.hidden = true;
      (current.nextElementSibling ?? names.firstElementChild)?.removeAttribute("hidden");
    }
    fitTV();
  }

  function show(view: RoomView) {
    const previous = room;
    room = view;
    sounds?.update(view, previous);
    if (view.phase === "finished") awake?.stop();
    else awake?.activity();
    if (view.phase !== "lobby" || !view.you) root.querySelector<HTMLDialogElement>("dialog[open]")?.close();
    if (previous?.index !== view.index || previous.game !== view.game) root.scrollTop = 0;
    const q = view.question;
    if (q && view.phase === "question") {
      const candidate = performance.now() + q.startsAt + q.timeLimitMs - view.serverNow;
      remainingAt = previous?.index === view.index && previous.game === view.game ? Math.min(candidate, remainingAt) : candidate;
    }
    const joining = guest && !view.you && view.phase === "lobby";
    const key = joining ? "join" : JSON.stringify([view.game, view.phase, view.index, view.players, view.choice, view.you, view.voting, view.total]);
    if (key === fingerprint) {
      // Keep focus and in-flight taps intact while the other guests answer.
      const status = content.querySelector(".sofa-status");
      if (status && previous?.answered !== view.answered && !view.you) status.textContent = statusText(view, false);
      return;
    }
    window.clearInterval(ticker);
    fingerprint = key;
    showControls(view);
    if (joining) {
      content.replaceChildren(intro(tag("Rum " + code), form("Vad heter du?", 16, "Hoppa in", (name) => connection?.send({ type: "join", name }))));
    } else if (view.phase === "finished") {
      content.replaceChildren(board(view));
      if (guest) controls.append(h("p", "Stanna kvar så är du med när värden startar nästa omgång."));
    } else if (guest && !view.you) {
      content.replaceChildren(intro(h("p", "Spelet har redan börjat."), h("a.sofa-link", { href: "/play" }, "Välj ett annat rum")));
    } else if (view.phase === "lobby") {
      if (guest) {
        const vote = voteButton(view);
        const mine = view.voting?.mine;
        const description = mine ? [mine.categories.join(" · "), mine.count ? mine.count + (mine.count === 1 ? " fråga" : " frågor") : ""].filter(Boolean).join(" · ") : "";
        const welcome = intro(tag("Rum " + code), h("h2", "Välkommen, " + view.you + "!"),
          h("p", "Du är med. Frågorna kommer hit när värden startar."));
        if (vote) welcome.append(mine ? h("p.sofa-voted", "✓ Din röst · " + description)
          : h("p", "Välj ämnen och antal frågor medan du väntar."), vote);
        content.replaceChildren(welcome);
      } else content.replaceChildren(lobby(view));
    } else {
      content.replaceChildren(stage(view, tv, view.you ? (choice) => connection?.send({ type: "answer", game: view.game, index: view.index, choice }) : undefined));
      if (view.phase === "question") {
        tick();
        ticker = window.setInterval(tick, 100);
      } else if (tv && content.querySelector(".sofa-picks [hidden]")) {
        ticker = window.setInterval(rotateNames, 2600);
      }
    }
    if (tv) fitTV();
  }

  function open(raw: string) {
    const parsed = RoomCodeSchema.safeParse(raw);
    if (!parsed.success) return say("Ange de sex tecknen som visas på tv:n.");
    if (parsed.data === code && room) return;
    connection?.stop();
    awake?.stop();
    window.clearInterval(ticker);
    code = parsed.data;
    const ticket = guest ? ticketFor(code) : undefined;
    sending = false;
    fingerprint = "";
    room = undefined;
    say("");
    if (!receiver) history.replaceState(null, "", location.pathname + "?room=" + code);
    content.replaceChildren(intro(h("p", "Ansluter …")));
    connection = connectRoom({
      code, ticket, token: host && token ? token : undefined, show, notice: say,
      expired() {
        awake?.stop();
        root.querySelector<HTMLDialogElement>("dialog[open]")?.close();
        window.clearInterval(ticker);
        content.replaceChildren(intro(h("p", "Rummet finns inte längre."),
          h("a.sofa-link", { href: location.pathname }, host ? "Skapa ett nytt rum" : "Byt rum")));
        controls.replaceChildren();
        say("");
      },
    });
  }

  async function create() {
    if (sending) return;
    sending = true;
    try {
      const response = await fetch("/api/rooms", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ play: true }), signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error();
      open((await response.json()).code);
    } catch {
      say("Kunde inte skapa rummet. Försök igen.");
      sending = false;
    }
  }

  if (receiver) {
    content.replaceChildren(intro(h("p", "Välj ett rum på mobilen.")));
    listenForRoom((roomCode, sound) => {
      sounds?.setEnabled(sound);
      open(roomCode);
    }, () => {
      connection?.stop();
      window.clearInterval(ticker);
      sounds?.setEnabled(false);
      awake?.stop();
      room = undefined;
      root.replaceChildren();
    }, () => say("Det gick inte att starta Google Cast."));
  } else if (host && !token) {
    content.replaceChildren(intro(h("p", "Välj ditt namn i " + APP_NAME + " för att bli värd."), back()));
  } else if (host && !query.has("room")) {
    content.replaceChildren(intro(h("p", "Rösta på ämnen, välj antal frågor och spela tillsammans på tv:n."), button("Skapa rum", create), back()));
  } else {
    content.replaceChildren(intro(form("Rumskod", 6, tv ? "Visa på skärmen" : "Gå vidare", open)));
    const fromURL = query.get("room");
    if (fromURL) open(fromURL);
  }
  const castID = import.meta.env.VITE_CAST_APP_ID ??
    (location.origin === "https://klokduell.eagerpatch.workers.dev" ? "DF92C4B2" : "");
  if (host && castID) {
    prepareSender(castID, (sender) => {
      cast = sender;
      showCastButtons();
    });
  }
}
