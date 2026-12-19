import { AnswerResultSchema, GameError, type AnswerRequest, type ErrorCode, type ReportRequest, type Session, type User } from "@klokduell/shared";
import type { KeyValue } from "./storage";
import type { Backend, PlayResult } from "./types";

const TOKEN_KEY = "klokduell:token";
const HOME_POLL_MS = 6_000;
const PING_MS = 30_000;
const NDJSON = "application/x-ndjson";

/** Network chunks can contain partial UTF-8 characters, several lines or no final newline. */
async function* answerLines(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      const lines = pending.split("\n");
      pending = done ? "" : lines.pop()!;
      for (const line of lines) {
        if (line.trim()) yield AnswerResultSchema.parse(JSON.parse(line));
      }
      if (done) return;
    }
  } finally {
    reader.releaseLock();
  }
}

/** Talks to the Worker. One method per endpoint in `routes` (packages/shared/src/contract.ts). */
export class RemoteBackend implements Backend {
  readonly simulated = false;

  constructor(
    private storage: KeyValue,
    private baseUrl = "",
  ) {}

  private async request(method: string, path: string, body?: unknown, accept = "application/json"): Promise<Response> {
    const token = this.storage.get(TOKEN_KEY);
    const response = await fetch(`${this.baseUrl}/api${path}`, {
      method,
      headers: { Accept: accept, ...(token && { Authorization: `Bearer ${token}` }), ...(body !== undefined && { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: { code: ErrorCode; message: string } } | null;
      throw new GameError(data?.error?.code ?? "bad_request", data?.error?.message ?? `HTTP ${response.status}`);
    }
    return response;
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    return (await this.request(method, path, body)).json();
  }

  private async answer(path: string, request: AnswerRequest): Promise<PlayResult> {
    const response = await this.request("POST", path, request, NDJSON);
    if (!response.body || !response.headers.get("content-type")?.startsWith(NDJSON)) {
      return AnswerResultSchema.parse(await response.json());
    }
    const lines = answerLines(response.body);
    const first = await lines.next();
    if (first.done) throw new GameError("bad_request", "Tomt svar från servern");
    const result = first.value;
    // A lost connection after the first line must never invalidate a scored answer.
    const statsUpdate = lines.next().then((next) =>
      !next.done && next.value.questionId === result.questionId ? next.value.stats : null,
    ).catch(() => null).finally(() => lines.return(undefined));
    return { ...result, statsUpdate };
  }

  async currentUser(): Promise<User | null> {
    if (!this.storage.get(TOKEN_KEY)) return null;
    try {
      return await this.call<User>("GET", "/me");
    } catch (error) {
      if (error instanceof GameError && error.code === "unauthorized") return null;
      throw error;
    }
  }

  async signUp(name: string): Promise<User> {
    const session = await this.call<Session>("POST", "/users", { name });
    this.storage.set(TOKEN_KEY, session.token);
    return session.user;
  }

  listDuels = () => this.call<never>("GET", "/duels");
  createDuel = () => this.call<never>("POST", "/duels");
  getDuel = (id: string) => this.call<never>("GET", `/duels/${id}`);
  peekInvite = (code: string) => this.call<never>("GET", `/invites/${encodeURIComponent(code)}`);
  joinDuel = (code: string) => this.call<never>("POST", `/invites/${encodeURIComponent(code)}/join`);
  pickCategory = (id: string, category: string) => this.call<never>("POST", `/duels/${id}/category`, { category });
  revealQuestion = (id: string) => this.call<never>("POST", `/duels/${id}/reveal`);
  answerQuestion = (id: string, answer: AnswerRequest) => this.answer(`/duels/${id}/answer`, answer);
  rematch = (id: string) => this.call<never>("POST", `/duels/${id}/rematch`);
  poolOverview = () => this.call<never>("GET", "/pool");
  poolNext = (category?: string) => this.call<never>("POST", "/pool/next", { category });
  poolReveal = (setId: string) => this.call<never>("POST", `/pool/sets/${setId}/reveal`);
  poolAnswer = (setId: string, answer: AnswerRequest) => this.answer(`/pool/sets/${setId}/answer`, answer);
  poolResult = (setId: string) => this.call<never>("GET", `/pool/sets/${setId}/result`);
  reportQuestion = (report: ReportRequest) => this.call<never>("POST", "/reports", report);
  profile = () => this.call<never>("GET", "/profile");

  /** A duel is watched over a WebSocket that reconnects; the home list is polled. */
  watch(duelId: string | null, onChange: () => void): () => void {
    if (duelId === null) {
      const timer = setInterval(onChange, HOME_POLL_MS);
      return () => clearInterval(timer);
    }
    let socket: WebSocket | null = null;
    let closed = false;
    let retry = 0;
    let ping = 0;
    const connect = () => {
      const origin = (this.baseUrl || location.origin).replace(/^http/, "ws");
      socket = new WebSocket(`${origin}/api/duels/${duelId}/ws?token=${this.storage.get(TOKEN_KEY) ?? ""}`);
      socket.onopen = () => {
        if (retry > 0) onChange();
        retry = 0;
        ping = window.setInterval(() => socket?.send('{"type":"ping"}'), PING_MS);
      };
      socket.onmessage = (event) => {
        if (String(event.data).includes('"changed"')) onChange();
      };
      socket.onclose = () => {
        clearInterval(ping);
        if (!closed) setTimeout(connect, Math.min(8_000, 500 * 2 ** retry++));
      };
    };
    connect();
    return () => {
      closed = true;
      clearInterval(ping);
      socket?.close();
    };
  }
}
