import type { RoomCommand, RoomView } from "@whoswiser/shared";

interface ConnectionOptions {
  code: string;
  ticket?: string;
  show: (view: RoomView) => void;
  onPending: (move?: Move) => void;
  notice: (message: string) => void;
  expired: () => void;
  unauthorized: () => void;
  removed: (kicked: boolean) => void;
}

export type Move = Extract<RoomCommand, { type: "answer" | "join" | "vote" }>;

function awaitingVote(view: RoomView, move: Extract<Move, { type: "vote" }>) {
  if (!view.voting || !view.you) return false;
  const saved = view.voting.mine;
  return (saved?.count ?? null) !== move.count ||
    (saved?.categories.length ?? 0) !== move.categories.length ||
    move.categories.some((category) => !saved?.categories.includes(category));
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
  let ready = false;
  let closed = false;
  let attempts = 0;
  let retry = 0;
  let watchdog = 0;
  let pongTimeout = 0;
  let reconnecting = false;

  function stop() {
    closed = true;
    clearTimeout(retry);
    clearTimeout(pongTimeout);
    clearTimeout(watchdog);
    window.removeEventListener("online", reconnect);
    window.removeEventListener("pageshow", restore);
    document.removeEventListener("visibilitychange", foreground);
    socket?.close();
    socket = undefined;
  }

  function timeout(ms: number) {
    clearTimeout(watchdog);
    watchdog = window.setTimeout(reconnect, ms);
  }

  function setPending(move?: Move) {
    pending = move;
    onPending(move);
  }

  function write(move: Move) {
    if (closed) return;
    if (!pending) setPending(move);
    if (pending !== move) return;
    if (!ready || socket?.readyState !== WebSocket.OPEN) {
      notice("Återansluter …");
      return;
    }
    socket.send(JSON.stringify(move));
    timeout(2500);
  }

  function handle(view: RoomView) {
    clearTimeout(watchdog);
    if (reconnecting || pending) notice("");
    reconnecting = false;
    attempts = 0;
    const initial = !ready;
    ready = true;
    if (pending) {
      const outstanding = pending.type === "join" ? !view.you && view.phase === "lobby"
        : pending.type === "vote" ? awaitingVote(view, pending)
        : pending.index === view.index && view.phase === "question" && view.choice === null;
      if (!outstanding || ("game" in pending && pending.game !== view.game)) setPending();
    }
    show(view);
    // Keep an idle socket at the podium. A rematch starts in this same room.
    if (ticket && !view.you && view.phase !== "lobby") return stop();
    if (pending && initial) write(pending);
    else if (pending) timeout(2500);
    else if (view.phase === "question" && view.question) {
      timeout(Math.max(0, view.question.startsAt + view.question.timeLimitMs - view.serverNow) + 4000);
    }
  }

  function reconnect() {
    if (closed) return;
    ready = false;
    clearTimeout(retry);
    clearTimeout(pongTimeout);
    socket?.close();
    const ws = new WebSocket(url);
    socket = ws;
    timeout(8000);
    ws.onopen = () => {
      if (socket !== ws) return;
      if (ticket) ws.send(JSON.stringify({ type: "guest", ticket }));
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
      else if (move?.type === "join") notice(error.message);
      else if (move?.type === "vote" && error.code === "bad_request") notice("Välj upp till tre ämnen eller Blandat och kontrollera antalet frågor.");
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
      // A browser doesn't expose an HTTP status on a failed upgrade.
      // Check just the first failure so stale QR codes don't retry forever.
      notice("Återansluter …");
      // A known room can reconnect in one round trip. Probe only a failed upgrade.
      if (wasReady) {
        retry = window.setTimeout(reconnect, 180);
        return;
      }
      if (attempts === 0) {
        const response = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(5000) }).catch(() => null);
        if (socket !== ws || closed) return;
        if (response?.status === 404) { stop(); expired(); return; }
      }
      retry = window.setTimeout(reconnect, Math.min(20_000, 700 * 2 ** attempts++));
    };
  }

  const restore = (event: PageTransitionEvent) => { if (event.persisted) reconnect(); };
  const foreground = () => {
    if (document.visibilityState !== "visible") return;
    if (socket?.readyState !== WebSocket.OPEN) reconnect();
    else if (ready) {
      socket.send("ping");
      clearTimeout(pongTimeout);
      pongTimeout = window.setTimeout(reconnect, 4000);
    }
  };
  window.addEventListener("online", reconnect);
  window.addEventListener("pageshow", restore);
  document.addEventListener("visibilitychange", foreground);
  reconnect();
  return { send: write, stop };
}
