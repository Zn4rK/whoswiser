import { SqliteDurableObject } from "durable-db/db";
import type { Provider } from "@whoswiser/shared";
import { digest, randomKey, type Viewer } from "./auth";
import { socialStub, userStub, type Env } from "./env";
import { revokeApple } from "./oidc";

export type Login = {
  provider: Provider;
  intent: "link" | "signIn" | "delete";
  guest?: string;
  challenge: string;
  nonce: string;
  pkce: string;
};
type Pending = Login & { launch?: string; browser?: string; grant?: Grant; handoff?: string };
export type Grant = { subject: string; revocation?: string };
const DAY = 86_400_000;

/**
 * The unique subject and user indexes must be updated atomically. Only this object
 * knows the association. Room attendees, opponents and game objects never see it.
 */
export class AccountDO extends SqliteDurableObject<Env> {
  migrations = {
    "0001_accounts": { chunks: [[
      "CREATE TABLE accounts (id TEXT PRIMARY KEY, provider TEXT NOT NULL, subject TEXT NOT NULL, revocation TEXT, UNIQUE(provider, subject))",
      "CREATE TABLE sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL)",
      "CREATE INDEX sessions_by_user ON sessions(user_id)",
      "CREATE INDEX sessions_by_expiry ON sessions(expires)",
      "CREATE TABLE retired_guests (id TEXT PRIMARY KEY)",
      "CREATE TABLE flows (state TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL)",
      "CREATE INDEX flows_by_expiry ON flows(expires)",
      "CREATE TABLE removals (id TEXT PRIMARY KEY, revocation TEXT)",
    ]] },
    "0002_removal_schedule": { chunks: [[
      "ALTER TABLE removals ADD COLUMN retry_at INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE removals ADD COLUMN failures INTEGER NOT NULL DEFAULT 0",
      "CREATE INDEX removals_by_time ON removals(retry_at)",
    ]] },
  };
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => this.ensureMigrations());
  }

  canUseGuest(id: string) {
    return !this.sql.exec("SELECT 1 FROM retired_guests WHERE id=?", id).toArray().length;
  }

  /** A profile alone can be a guest, or still be awaiting deletion. No session is needed for an offline opponent. */
  hasAccounts(first: string, second?: string) {
    const { n } = this.sql.exec<{ n: number }>(
      "SELECT count(*) AS n FROM accounts WHERE id IN (?, ?)", first, second ?? null
    ).one();
    return n === (second === undefined ? 1 : 2);
  }

  session(hash: string): Viewer | null {
    return this.sql.exec<Required<Viewer>>(
      "SELECT id, provider FROM sessions JOIN accounts ON accounts.id=sessions.user_id WHERE hash=? AND expires>?", hash, Date.now()
    ).toArray()[0] ?? null;
  }

  async logout(viewer: Viewer, hash: string) {
    this.sql.exec("DELETE FROM sessions WHERE hash=? AND user_id=?", hash, viewer.id);
    await socialStub(this.env).disconnect(hash);
  }

  private flow(state: string): Pending | null {
    const row = this.sql.exec<{data:string}>("SELECT data FROM flows WHERE state=? AND expires>?", state, Date.now()).toArray()[0];
    return row ? JSON.parse(row.data) : null;
  }

  private async schedule(at: number) {
    const current = await this.ctx.storage.getAlarm();
    if (current === null || at < current) await this.ctx.storage.setAlarm(at);
  }

  async begin(input: Login) {
    const state = randomKey(), launch = randomKey(), expires = Date.now() + 600_000;
    this.sql.exec("INSERT INTO flows VALUES (?, ?, ?)", state, JSON.stringify({ ...input, launch }), expires);
    await this.schedule(expires);
    return { state, launch };
  }

  open(state: string, launch: string, browser: string) {
    const flow = this.flow(state);
    if (!flow?.launch || flow.launch !== launch) return null;
    delete flow.launch;
    this.sql.exec("UPDATE flows SET data=? WHERE state=?", JSON.stringify({ ...flow, browser }), state);
    return flow;
  }

  take(state: string, browser: string, provider: string) {
    const flow = this.flow(state);
    if (!flow?.browser || flow.browser !== browser || flow.provider !== provider) return null;
    this.sql.exec("DELETE FROM flows WHERE state=?", state);
    delete flow.browser;
    return flow;
  }

  async ready(state: string, flow: Login, grant: Grant) {
    const code = randomKey(), expires = Date.now() + 180_000;
    const pending = { ...flow, grant, handoff: await digest(code) };
    this.sql.exec("INSERT INTO flows VALUES (?, ?, ?)", state, JSON.stringify(pending), expires);
    await this.schedule(expires);
    return code;
  }

  async finish(state: string, handoff: string, challenge: string, guest: string | null, name?: string) {
    const token = "ww." + randomKey();
    const hash = await digest(token);
    // Serialize the short profile creation with the identity claim, including concurrent first logins.
    return this.ctx.blockConcurrencyWhile(async () => {
      const flow = this.flow(state);
      if (!flow?.grant || flow.handoff !== handoff || flow.challenge !== challenge || (flow.guest ?? null) !== guest)
        return { error: "auth_failed" } as const;
      const { provider, intent, grant } = flow;
      const linked = this.sql.exec<{ id: string }>("SELECT id FROM accounts WHERE provider=? AND subject=?", provider, grant.subject).toArray()[0];
      if (intent === "signIn" && !linked && !name) return { nameRequired: true } as const;
      this.sql.exec("DELETE FROM flows WHERE state=?", state);
      if (intent === "delete") {
        if (linked) await this.remove({ id: linked.id, provider }, grant.revocation);
        return { ok: true } as const;
      }
      if (intent === "link" && (!guest || linked || !this.canUseGuest(guest))) return { error: "account_exists" } as const;
      const id = linked?.id ?? guest ?? crypto.randomUUID();
      const user = linked || guest ? await userStub(this.env, id).profile() :
        await userStub(this.env, id).create({ id, name: name! });
      if (!user) return { error: "auth_failed" } as const;
      this.ctx.storage.transactionSync(() => {
        if (!linked) {
          this.sql.exec("INSERT INTO accounts VALUES (?,?,?,?)", id, provider, grant.subject, grant.revocation ?? null);
          if (guest) this.sql.exec("INSERT INTO retired_guests VALUES (?)", guest);
        } else if (grant.revocation) {
          this.sql.exec("UPDATE accounts SET revocation=? WHERE id=?", grant.revocation, id);
        }
        // Only a digest of a random per-device credential is ever written to disk.
        this.sql.exec("INSERT INTO sessions VALUES (?,?,?)", hash, id, Date.now() + 90 * DAY);
      });
      return { user: { ...user, provider }, token };
    });
  }

  async remove(viewer: Viewer, freshRevocation?: string) {
    const id = viewer.id;
    const row = this.sql.exec<{revocation:string|null; subject:string}>("SELECT revocation,subject FROM accounts WHERE id=?", id).toArray()[0];
    if (viewer.provider ? !row : !this.canUseGuest(id)) return;
    this.ctx.storage.transactionSync(() => {
      this.sql.exec("INSERT OR IGNORE INTO retired_guests VALUES (?)", id);
      this.sql.exec("DELETE FROM accounts WHERE id=?", id);
      this.sql.exec("DELETE FROM sessions WHERE user_id=?", id);
      this.sql.exec("DELETE FROM flows WHERE json_extract(data, '$.guest')=? OR json_extract(data, '$.grant.subject')=?", id, row?.subject ?? null);
      this.sql.exec("INSERT OR IGNORE INTO removals (id, revocation) VALUES (?,?)", id, freshRevocation ?? row?.revocation ?? null);
    });
    await this.schedule(Date.now() + 1000);
    await this.erasePlayer(id);
  }

  private async erasePlayer(id: string) {
    await userStub(this.env, id).erase(id);
    // Remove the profile first so a delayed first visit cannot recreate membership.
    await socialStub(this.env).erase(id);
  }

  async alarm() {
    const now = Date.now();
    this.sql.exec("DELETE FROM flows WHERE expires<=?", now);
    this.sql.exec("DELETE FROM sessions WHERE expires<=?", now);
    const jobs = this.sql.exec<{id:string;revocation:string|null;failures:number}>(
      "SELECT id,revocation,failures FROM removals WHERE retry_at<=? ORDER BY retry_at LIMIT 8", now
    ).toArray();
    for (const { id, revocation, failures } of jobs) {
      try {
        await this.erasePlayer(id);
        if (revocation) await revokeApple(this.env, revocation);
        this.sql.exec("DELETE FROM removals WHERE id=?", id);
      } catch {
        // Back off without holding up later requests. Never log the provider credential.
        const delay = Math.min(60_000 * 2 ** failures, 6 * 60 * 60_000);
        this.sql.exec("UPDATE removals SET retry_at=?,failures=failures+1 WHERE id=?", Date.now() + delay, id);
        console.warn("Account cleanup will retry");
      }
    }
    const next = this.sql.exec<{at:number|null}>(`
      SELECT min(expires) AS at FROM (
        SELECT min(expires) AS expires FROM flows
        UNION ALL SELECT min(expires) FROM sessions
        UNION ALL SELECT min(retry_at) FROM removals
      )`).one().at;
    if (next !== null) await this.schedule(Math.max(next, Date.now() + 1000));
  }
}
