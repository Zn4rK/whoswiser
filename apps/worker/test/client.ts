import { exports } from "cloudflare:workers";
import type { AnswerResult, DuelView, QuestionView, Session } from "@whoswiser/shared";

/** A tiny typed client for one player, talking to the Worker under test. */
export class Player {
  private constructor(readonly session: Session) {}

  static async signUp(name: string): Promise<Player> {
    const guest = await Player.guest(name);
    return new Player(await guest.call<Session>("POST", "/auth/test-account"));
  }

  static async guest(name: string): Promise<Player> {
    const response = await exports.default.fetch("http://test/api/users", { method: "POST", body: JSON.stringify({ name }) });
    return new Player(await response.json());
  }

  get id() {
    return this.session.user.id;
  }

  async raw(method: string, path: string, body?: unknown): Promise<Response> {
    return exports.default.fetch(`http://test/api${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.session.token}`, "X-WhosWiser-Client": "android" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await this.raw(method, path, body);
    if (!response.ok) throw new Error(`${method} ${path} → ${response.status} ${await response.text()}`);
    return response.json();
  }

  /** Return the host's first actionable view, after a second account accepts. */
  async startDuel(opponent: Player): Promise<DuelView> {
    const invite = await this.call<DuelView>("POST", "/duels");
    await opponent.call("POST", `/invites/${invite.code}/join`);
    return this.call("GET", `/duels/${invite.id}`);
  }

  /** Picks (when needed) and answers until the turn passes. Always chooses option 0. */
  async playTurn(duelId: string): Promise<DuelView> {
    for (;;) {
      const duel = await this.call<DuelView>("GET", `/duels/${duelId}`);
      if (duel.action === "pick") await this.call("POST", `/duels/${duelId}/category`, { category: duel.categoryChoices[0] });
      else if (duel.action === "play") {
        const q = await this.call<QuestionView>("POST", `/duels/${duelId}/reveal`);
        await this.call<AnswerResult>("POST", `/duels/${duelId}/answer`, { round: q.round, index: q.index, choice: 0 });
      } else return duel;
    }
  }
}
