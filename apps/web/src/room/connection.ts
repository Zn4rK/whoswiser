import type { RoomCommand, RoomView } from "@whoswiser/shared";

export type Notice = "" | "reconnect" | "ballot" | "taken" | "full" | "started" | "invalidName";
interface ConnectionOptions {
  code: string;
  ticket?: string;
  show: (view: RoomView, initial: boolean) => void;
  onPending: (move?: Move) => void;
  notice: (message: Notice) => void;
  expired: () => void;
  unauthorized: () => void;
  removed: (kicked: boolean) => void;
}

export type Move = Extract<RoomCommand, { type: "answer" | "pin" | "join" | "vote" }>;

function awaitingVote(view: RoomView, move: Extract<Move, { type: "vote" }>) {
  if (!view.voting || !view.you) return false;
  const saved = view.voting.mine;
  return (saved?.count ?? null) !== move.count ||
    (saved?.categories.length ?? 0) !== move.categories.length ||
    move.categories.some((category) => !saved?.categories.includes(category));
}

function canSend(view: RoomView, move: Move) {
  if (move.type === "join") return !view.you && view.phase === "lobby";
  if (view.game !== move.game) return false;
  if (move.type === "vote") return view.phase === "lobby" && awaitingVote(view, move);
  if ((move.type === "pin") !== !!view.map || view.map?.pin) return false;
  return !!view.you && view.phase === "question" && view.index === move.index && view.choice === null;
}

function olderThan(view: RoomView, previous: RoomView) {
  if (view.game !== previous.game) return view.game < previous.game;
  if (view.index !== previous.index) return view.index < previous.index;
  return view.serverNow < previous.serverNow || (previous.phase === "reveal" && view.phase === "question");
}

/**
 * Never poll a healthy socket. After a disconnect, reconcile pending moves
 * against the next snapshot. An indexed move can never affect another question.
 */
export function connectRoom({ code, ticket, show, onPending, notice, expired, unauthorized, removed }: ConnectionOptions) {
  const role = ticket ? "guest" : "display";
  const path = "/api/rooms/" + code;
  const url = location.origin.replace(/^http/, "ws") + path + "/ws?role=" + role;
  let socket: WebSocket | undefined;
  let pending: Move | undefined;
  let latest: RoomView | undefined;
  let ready = false;
  let closed = false;
  let attempts = 0;
  let retry = 0;
  let watchdog = 0;
  let pongTimeout = 0;
  let reconnecting = false;
  let offline = false;
  let pageVisible = true;
  let castVisible = true;
  let hiddenAt: number | undefined;

  function retire() {
    clearTimeout(retry);
    clearTimeout(pongTimeout);
    clearTimeout(watchdog);
    ready = false;
    const old = socket;
    socket = undefined;
    old?.close();
  }

  function stop() {
    closed = true;
    retire();
    window.removeEventListener("offline", lostNetwork);
    window.removeEventListener("online", online);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", restore);
    document.removeEventListener("visibilitychange", visibility);
  }

  function timeout(ms: number) {
    clearTimeout(watchdog);
    watchdog = window.setTimeout(reconnect, ms);
  }

  function setPending(move?: Move) {
    pending = move;
    onPending(move);
  }

  function flush() {
    if (!pending || !ready || socket?.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(pending));
    timeout(2500);
  }

  function write(move: Move) {
    // Keep only the first tap while recovering. A new socket must receive
    // its seat-specific snapshot before deciding whether to resend it.
    if (closed || pending || !latest || !canSend(latest, move)) return;
    setPending(move);
    if (ready && socket?.readyState === WebSocket.OPEN) return flush();
    notice("reconnect");
    if (!socket || socket.readyState >= WebSocket.CLOSING) reconnect();
  }

  function handle(view: RoomView) {
    if (view.code !== code || (latest && olderThan(view, latest))) return;
    clearTimeout(watchdog);
    if (reconnecting || pending) notice("");
    reconnecting = false;
    attempts = 0;
    const initial = !ready;
    ready = true;
    if (pending && (latest?.game !== view.game || !canSend(view, pending))) setPending();
    latest = view;
    show(view, initial);
    // Keep an idle socket at the podium. A rematch starts in this same room.
    if (ticket && !view.you && view.phase !== "lobby") return stop();
    if (pending && initial) flush();
    else if (pending) timeout(2500);
    else if (view.phase === "question" && view.question) {
      timeout(Math.max(0, view.question.startsAt + view.question.timeLimitMs - view.serverNow) + 4000);
    }
  }

  function reconnect() {
    if (closed) return;
    retire();
    if (offline || hiddenAt !== undefined) return;
    const ws = new WebSocket(url);
    socket = ws;
    timeout(8000);
    ws.onopen = () => {
      if (socket !== ws) return;
      if (ticket) ws.send(JSON.stringify({ type: "guest", ticket, mapSupport: true }));
    };
    ws.onmessage = ({ data }) => {
      if (socket !== ws) return;
      clearTimeout(pongTimeout);
      if (data === "pong") return;
      const frame = JSON.parse(data) as RoomView | { error: { code: string; message: string } };
      if (!("error" in frame)) return handle(frame);
      const { error } = frame;
      const move = pending;
      setPending();
      clearTimeout(watchdog);
      if (error.code === "not_found") { stop(); expired(); }
      else if (error.code === "unauthorized") { stop(); unauthorized(); }
      else if (move?.type === "join") notice(
        error.code === "duel_full" ? "full" : error.code === "not_your_turn" ? "started"
          : error.code === "bad_request" && error.message !== error.code ? "taken" : "invalidName",
      );
      else if (move?.type === "vote" && error.code === "bad_request") notice("ballot");
      else reconnect();
    };
    ws.onclose = async (event) => {
      if (socket !== ws || closed) return;
      clearTimeout(watchdog);
      clearTimeout(pongTimeout);
      const wasReady = ready;
      ready = false;
      reconnecting = true;
      if (ticket && (event.code === 4002 || event.code === 4003)) {
        stop();
        removed(event.code === 4003);
        return;
      }
      if (event.code === 4004) { stop(); expired(); return; }
      if (hiddenAt !== undefined) return;
      notice("reconnect");
      if (wasReady) {
        retry = window.setTimeout(reconnect, 180);
        return;
      }
      // Browsers hide the HTTP status on a failed upgrade. Probe just the
      // first failure so expired QR codes don't retry forever.
      if (attempts === 0) {
        const probe = new AbortController();
        const cancel = window.setTimeout(() => probe.abort(), 5000);
        const response = await fetch(path, { cache: "no-store", signal: probe.signal }).catch(() => null);
        clearTimeout(cancel);
        if (socket !== ws || closed) return;
        if (response?.status === 404) { stop(); expired(); return; }
      }
      retry = window.setTimeout(reconnect, Math.min(20_000, 700 * 2 ** attempts++));
    };
  }

  function lostNetwork() {
    offline = true;
    retire();
    reconnecting = true;
    notice("reconnect");
  }
  function online() {
    offline = false;
    attempts = 0;
    reconnect();
  }
  function visibility() {
    if (!pageVisible || !castVisible || document.visibilityState !== "visible") {
      hiddenAt ??= Date.now();
      return;
    }
    if (closed || hiddenAt === undefined) return;
    // A suspended browser can retain OPEN on a socket that no longer exists.
    // Use wall time because performance.now() can stop while a phone sleeps.
    const stale = Date.now() - hiddenAt >= 5000;
    hiddenAt = undefined;
    // The online event may have fired while this page was frozen.
    if (offline && window.navigator.onLine) offline = false;
    if (stale || pending || !ready || socket?.readyState !== WebSocket.OPEN) return reconnect();
    // On a brief switch the Worker's built-in pong avoids a second handshake.
    socket.send("ping");
    clearTimeout(pongTimeout);
    pongTimeout = window.setTimeout(reconnect, 1500);
  }
  function hide() {
    pageVisible = false;
    visibility();
    retire(); // Give up the socket before entering the back/forward cache.
  }
  function restore(event: PageTransitionEvent) {
    pageVisible = true;
    if (event.persisted) {
      retire();
      hiddenAt ??= Date.now();
    }
    visibility();
  }
  function castVisibility(visible: boolean) {
    castVisible = visible;
    visibility();
  }
  window.addEventListener("offline", lostNetwork);
  window.addEventListener("online", online);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", restore);
  document.addEventListener("visibilitychange", visibility);
  reconnect();
  return { send: write, stop, castVisibility };
}
