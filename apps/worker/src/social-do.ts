import { SqliteDurableObject } from "durable-db/db";
import {
  CODE_ALPHABET, GameError, randomCode, type Language, type ChatMessage, type FriendAction, type FriendList, type FriendReport,
} from "@whoswiser/shared";
import { directoryStub, duelStub, userStub, type Env } from "./env";
import { attempt, type Result } from "./result";
import { permittedText } from "./social-content";

const DAY = 86_400_000;
const LIFETIME = 90 * DAY;
const PAGE = 40;
const MAX_MESSAGES = 200;
const ok = { ok: true } as const;

type Member = { id: string; name: string; code: string; agreed: number; suspended: number };
type Link = {
  id: string; a: string; b: string; requester: string; confirmed: number; at: number; read_a: number; read_b: number;
};
type Entry = { id: number; sender: string; text: string; at: number; duel_code: string | null };
const toMessage = (row: Entry): ChatMessage => ({
  id: row.id, sender: row.sender, text: row.text, at: row.at, ...(row.duel_code && { duelCode: row.duel_code }),
});
const pair = (a: string, b: string) => a < b ? [a, b] as const : [b, a] as const;
const changed = JSON.stringify({ type: "changed" });

/** One shared writer for this installation. A relationship exists once and both
 * directions of a block take effect in the same transaction as chat deletion.
 * No private text travels over the hibernating invalidation sockets. */
export class SocialDO extends SqliteDurableObject<Env> {
  migrations = {
    "0001_friends": { chunks: [[
      "CREATE TABLE members(id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT UNIQUE NOT NULL, agreed INTEGER NOT NULL DEFAULT 0, suspended INTEGER NOT NULL DEFAULT 0)",
      "CREATE TABLE links(id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, requester TEXT NOT NULL, confirmed INTEGER NOT NULL, at INTEGER NOT NULL, read_a INTEGER NOT NULL DEFAULT 0, read_b INTEGER NOT NULL DEFAULT 0, UNIQUE(a,b), CHECK(a < b))",
      "CREATE INDEX links_reverse ON links(b,a)",
      "CREATE TABLE blocks(owner TEXT NOT NULL, target TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(owner,target))",
      "CREATE INDEX blocks_reverse ON blocks(target)",
      "CREATE TABLE cooldown(sender TEXT NOT NULL, target TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY(sender,target))",
      "CREATE INDEX cooldown_reverse ON cooldown(target)",
      "CREATE INDEX cooldown_until ON cooldown(until)",
      "CREATE TABLE messages(id INTEGER PRIMARY KEY AUTOINCREMENT, link TEXT NOT NULL, sender TEXT NOT NULL, nonce TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, duel_code TEXT, UNIQUE(link,sender,nonce))",
      "CREATE INDEX messages_page ON messages(link,id)",
      "CREATE INDEX messages_at ON messages(at)",
      "CREATE TABLE reports(id INTEGER PRIMARY KEY AUTOINCREMENT, reporter TEXT NOT NULL, target TEXT NOT NULL, message INTEGER NOT NULL, content TEXT, reason TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE(reporter,target,message))",
      "CREATE INDEX reports_target ON reports(target)",
      "CREATE INDEX reports_at ON reports(at)",
      "CREATE TABLE limits(owner TEXT NOT NULL, kind TEXT NOT NULL, until INTEGER NOT NULL, used INTEGER NOT NULL, PRIMARY KEY(owner,kind))",
      "CREATE INDEX limits_until ON limits(until)",
    ]] },
    "0002_reported_names": { chunks: [[
      "ALTER TABLE reports ADD COLUMN reported_name TEXT",
      "UPDATE reports SET reported_name=(SELECT name FROM members WHERE id=reports.target) WHERE message=0",
    ]] },
  };
  private sending = new Map<string, Promise<Result<ChatMessage>>>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => this.ensureMigrations());
  }

  private notify(...ids: string[]) {
    for (const id of ids) for (const ws of this.ctx.getWebSockets(id)) {
      // A lost socket must never turn a committed send into a failed invitation.
      try { if (ws.readyState === WebSocket.OPEN) ws.send(changed); }
      catch { /* Reconnection fetches an authoritative snapshot. */ }
    }
  }

  async fetch(request: Request) {
    const headers = request.headers;
    const owner = headers.get("X-User")!;
    const sockets = this.ctx.getWebSockets(owner);
    if (sockets.length >= 5) sockets[0]!.close(4001, "Connection replaced");
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [owner, headers.get("X-Session")!]);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket) { ws.close(1008, "Read only"); }
  async webSocketClose(ws: WebSocket, code: number) { ws.close(code === 1000 ? 1000 : 1001, "Closed"); }
  disconnect(tag: string) {
    for (const ws of this.ctx.getWebSockets(tag)) ws.close(4003, "Signed out");
  }

  private member(id: string) {
    const row = this.sql.exec<Member>("SELECT * FROM members WHERE id=?", id).toArray()[0];
    if (!row) throw new GameError("not_found");
    return row;
  }

  private active(id: string, requireAgreement = true) {
    const user = this.member(id);
    if (user.suspended) throw new GameError("social_suspended");
    if (requireAgreement && !user.agreed) throw new GameError("social_rules");
    return user;
  }

  private link(id: string, peer: string) {
    return this.sql.exec<Link>("SELECT * FROM links WHERE a=? AND b=?", ...pair(id, peer)).toArray()[0];
  }

  private friends(id: string, peer: string) {
    this.active(id);
    const link = this.link(id, peer);
    if (!link?.confirmed) throw new GameError("not_found");
    return link;
  }

  private blocked(id: string, peer: string) {
    return !!this.sql.exec("SELECT 1 FROM blocks WHERE owner=? AND target=?", id, peer).toArray().length;
  }

  /** Ordinary codes remain public. A private challenge dies with that exact friendship. */
  permitsDuel(id: string, peer: string, linkId?: string): boolean {
    if (!peer || this.blocked(id, peer) || this.blocked(peer, id)) return false;
    return !linkId || this.link(id, peer)?.id === linkId;
  }

  private limited(owner: string, kind: string, max: number, span = 60_000) {
    // Count failed attempts too, including friend code guesses. Never retain guesses.
    const now = Date.now();
    const row = this.sql.exec<{used:number;until:number}>("SELECT used,until FROM limits WHERE owner=? AND kind=?", owner, kind).toArray()[0];
    if (row && row.until > now) {
      if (row.used >= max) throw new GameError("social_limit");
      this.sql.exec("UPDATE limits SET used=used+1 WHERE owner=? AND kind=?", owner, kind);
    } else {
      this.sql.exec("INSERT OR REPLACE INTO limits VALUES(?,?,?,1)", owner, kind, now + span);
      this.ctx.waitUntil(this.schedule());
    }
  }

  private async schedule() {
    const next = await this.ctx.storage.getAlarm();
    const tomorrow = Date.now() + DAY;
    if (next === null || next > tomorrow) await this.ctx.storage.setAlarm(tomorrow);
  }

  async alarm() {
    const now = Date.now();
    // Reads always enforce the cutoff even before this physical cleanup runs.
    for (const table of ["messages", "reports", "limits", "cooldown"]) {
      const aged = table === "messages" || table === "reports";
      this.sql.exec(`DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM ${table} WHERE ${aged ? "at" : "until"}<=? LIMIT 1000)`, aged ? now - LIFETIME : now);
    }
    const rows = this.sql.exec<{expires:number|null}>(`SELECT min(v) AS expires FROM (
      SELECT min(at)+? AS v FROM messages UNION ALL SELECT min(at)+? FROM reports
      UNION ALL SELECT min(until) FROM limits UNION ALL SELECT min(until) FROM cooldown)`, LIFETIME, LIFETIME).one();
    if (rows.expires != null) await this.ctx.storage.setAlarm(Math.max(now + 60_000, rows.expires));
  }

  private snapshot(id: string): FriendList {
    const user = this.member(id);
    const result: FriendList = { code: user.code, agreed: !!user.agreed, suspended: !!user.suspended, people: [] };
    if (user.suspended) return result;
    const cutoff = Date.now() - LIFETIME;
    const rows = this.sql.exec<{id:string;name:string;relation:"friend"|"incoming"|"outgoing";at:number;unread:number;latest:string|null;invite:number}>(
      `SELECT m.id,m.name,CASE WHEN l.confirmed THEN 'friend' WHEN l.requester=? THEN 'outgoing' ELSE 'incoming' END AS relation,
        coalesce(last.at,l.at) AS at,last.text AS latest,last.duel_code IS NOT NULL AS invite,
        (SELECT count(*) FROM messages x WHERE x.link=l.id AND x.sender=m.id AND x.at>? AND x.id>CASE WHEN l.a=? THEN l.read_a ELSE l.read_b END) AS unread
       FROM links l JOIN members m ON m.id=CASE WHEN l.a=? THEN l.b ELSE l.a END
       LEFT JOIN messages last ON last.id=(SELECT id FROM messages WHERE link=l.id AND at>? ORDER BY id DESC LIMIT 1)
       WHERE l.a=? OR l.b=? ORDER BY at DESC,m.id`, id, cutoff, id, id, cutoff, id, id);
    for (const { latest, invite, ...p } of rows) result.people.push(latest == null ? p : { ...p, latest, ...(invite && { latestDuel: true }) });
    for (const p of this.sql.exec<{id:string;name:string;at:number}>(`SELECT m.id,m.name,b.at FROM blocks b
      JOIN members m ON m.id=b.target WHERE b.owner=? ORDER BY b.at DESC`, id)) {
      result.people.push({ ...p, relation: "blocked", unread: 0 });
    }
    return result;
  }

  async list(id: string, agree = false): Promise<Result<FriendList>> {
    if (!this.sql.exec("SELECT 1 FROM members WHERE id=?", id).toArray().length) {
      // Only a first visit needs the profile. Serialize enrollment with erasure.
      await this.ctx.blockConcurrencyWhile(async () => {
        const profile = await userStub(this.env, id).profile();
        if (!profile) return;
        for (let n = 0; n < 8; n++) {
          const code = randomCode(CODE_ALPHABET, 8, () => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32);
          this.sql.exec("INSERT OR IGNORE INTO members(id,name,code) VALUES(?,?,?)", id, profile.name, code);
          if (this.sql.exec("SELECT 1 FROM members WHERE id=?", id).toArray().length) return;
        }
      });
    }
    return attempt(() => {
      if (agree) {
        const user = this.active(id, false);
        if (!permittedText(user.name)) throw new GameError("social_content");
        this.sql.exec("UPDATE members SET agreed=? WHERE id=?", Date.now(), id);
      }
      return this.snapshot(id);
    });
  }

  /** Refresh an existing membership without enrolling the player or changing any relationship. */
  rename(id: string, name: string): void {
    if (!this.sql.exec("UPDATE members SET name=? WHERE id=? AND name<>?", name, id, name).rowsWritten) return;
    for (const { peer } of this.sql.exec<{peer:string}>(
      "SELECT b AS peer FROM links WHERE a=? UNION ALL SELECT a FROM links WHERE b=?", id, id)) {
      this.notify(peer);
    }
  }

  private capacity(id: string) {
    if (this.sql.exec<{n:number}>("SELECT count(*) AS n FROM links WHERE a=? OR b=?", id, id).one().n >= 100)
      throw new GameError("social_limit");
  }

  request(id: string, code: string) {
    return attempt(() => {
      this.active(id);
      this.limited(id, "request", 10);
      this.limited(id, "daily", 50, DAY);
      const peer = this.sql.exec<{id:string}>("SELECT id FROM members WHERE code=? AND suspended=0 AND agreed>0", code).toArray()[0]?.id;
      if (!peer || this.blocked(peer, id) || this.blocked(id, peer)) throw new GameError("not_found");
      if (peer === id || this.link(id, peer)) throw new GameError("social_conflict");
      if (this.sql.exec("SELECT 1 FROM cooldown WHERE sender=? AND target=? AND until>?", id, peer, Date.now()).toArray().length)
        throw new GameError("social_limit");
      this.capacity(id);
      this.capacity(peer);
      this.sql.exec("INSERT INTO links(id,a,b,requester,confirmed,at) VALUES (?,?,?,?,0,?)", crypto.randomUUID(), ...pair(id, peer), id, Date.now());
      this.notify(id, peer);
      return this.snapshot(id);
    });
  }

  private unlink(link: Link) {
    this.sql.exec("DELETE FROM messages WHERE link=?", link.id);
    this.sql.exec("DELETE FROM links WHERE id=?", link.id);
  }

  action(id: string, peer: string, action: FriendAction) {
    return attempt(() => {
      this.active(id, action === "accept");
      const link = this.link(id, peer);
      const invalid = () => { throw new GameError("social_conflict"); };
      this.ctx.storage.transactionSync(() => {
        if (action === "unblock") {
          if (!this.blocked(id, peer)) invalid();
          this.sql.exec("DELETE FROM blocks WHERE owner=? AND target=?", id, peer);
          return;
        }
        if (!link) return invalid();
        const incoming = !link.confirmed && link.requester === peer;
        if (action === "block") {
          this.sql.exec("INSERT INTO blocks VALUES(?,?,?)", id, peer, Date.now());
        } else if (action === "accept") {
          if (!incoming) invalid();
          this.sql.exec("UPDATE links SET confirmed=1,at=? WHERE id=?", Date.now(), link.id);
          return;
        } else if (action === "decline") {
          if (!incoming) invalid();
          this.sql.exec("INSERT OR REPLACE INTO cooldown VALUES(?,?,?)", peer, id, Date.now() + DAY);
        } else if (action === "cancel") {
          if (link.confirmed || incoming) invalid();
        } else if (!link.confirmed) invalid();
        this.unlink(link);
      });
      if (action === "decline") this.ctx.waitUntil(this.schedule());
      this.notify(id, ...(action === "unblock" ? [] : [peer]));
      return this.snapshot(id);
    });
  }

  history(id: string, peer: string, before: number) {
    return attempt(() => {
      const link = this.friends(id, peer);
      const rows = this.sql.exec<Entry>(
        "SELECT id,sender,text,at,duel_code FROM messages WHERE link=? AND id<? AND at>? ORDER BY id DESC LIMIT ?",
        link.id, before, Date.now() - LIFETIME, PAGE + 1).toArray();
      return { messages: rows.slice(0, PAGE).reverse().map(toMessage), more: rows.length > PAGE };
    });
  }

  read(id: string, peer: string, through: number) {
    return attempt(() => {
      const link = this.friends(id, peer);
      if (!this.sql.exec("SELECT 1 FROM messages WHERE link=? AND id=? AND at>?", link.id, through, Date.now() - LIFETIME).toArray().length)
        throw new GameError("not_found");
      const field = link.a === id ? "read_a" : "read_b";
      this.sql.exec(`UPDATE links SET ${field}=max(${field},?) WHERE id=?`, through, link.id);
      return ok;
    });
  }

  private prior(link: Link, sender: string, nonce: string, text: string | null) {
    const row = this.sql.exec<Entry>("SELECT * FROM messages WHERE link=? AND sender=? AND nonce=? AND at>?",
      link.id, sender, nonce, Date.now() - LIFETIME).toArray()[0];
    if (!row) return null;
    if (text === null ? !row.duel_code : row.duel_code || row.text !== text) throw new GameError("social_conflict");
    return toMessage(row);
  }

  private append(link: Link, sender: string, nonce: string, text: string, code?: string) {
    const message = this.ctx.storage.transactionSync(() => {
      const row = this.sql.exec<Entry>(
        "INSERT INTO messages(link,sender,nonce,text,at,duel_code) VALUES(?,?,?,?,?,?) RETURNING id,sender,text,at,duel_code",
        link.id, sender, nonce, text, Date.now(), code ?? null).one();
      this.sql.exec(`DELETE FROM messages WHERE link=? AND id<=(
        SELECT id FROM messages WHERE link=? ORDER BY id DESC LIMIT 1 OFFSET ?)`, link.id, link.id, MAX_MESSAGES);
      return toMessage(row);
    });
    this.notify(link.a, link.b);
    return message;
  }

  send(id: string, peer: string, nonce: string, text: string) {
    return attempt(() => {
      const link = this.friends(id, peer);
      const prior = this.prior(link, id, nonce, text);
      if (prior) return prior;
      this.limited(id, "message", 30);
      if (!permittedText(text)) throw new GameError("social_content");
      return this.append(link, id, nonce, text);
    });
  }

  async challenge(id: string, peer: string, nonce: string, language: Language): Promise<Result<ChatMessage>> {
    // Retries while the game is being created share the same operation. Completed
    // retries use the stored nonce, including after hibernation.
    const key = [id, peer, nonce].join(":");
    const pending = this.sending.get(key);
    if (pending) return pending;
    const job = this.invite(id, peer, nonce, language);
    this.sending.set(key, job);
    try { return await job; }
    finally { this.sending.delete(key); }
  }

  private async invite(id: string, peer: string, nonce: string, language: Language): Promise<Result<ChatMessage>> {
    const check = attempt(() => {
      const link = this.friends(id, peer);
      const prior = this.prior(link, id, nonce, null);
      if (!prior) this.limited(id, "challenge", 3);
      return { link, prior, name: this.member(id).name };
    });
    if (!check.ok) return check;
    const { link, prior, name } = check.value;
    if (prior) return { ok: true, value: prior };
    const duelId = crypto.randomUUID();
    const directory = directoryStub(this.env);
    const code = await directory.claim(duelId);
    const duel = duelStub(this.env, duelId);
    let delivered = false;
    try {
      await duel.create(duelId, code, [{ id, name }], link.id, [language]);
      const result = attempt(() => {
        if (this.friends(id, peer).id !== link.id) throw new GameError("social_conflict");
        const race = this.prior(link, id, nonce, null);
        if (race) return race;
        const message = this.append(link, id, nonce, "Duellinbjudan", code);
        delivered = true;
        return message;
      });
      return result;
    } finally {
      if (!delivered) {
        await duel.erase(id);
        await userStub(this.env, id).forgetDuel(duelId);
        await directory.release(code, duelId);
      }
    }
  }

  report(id: string, peer: string, data: FriendReport) {
    return attempt(() => {
      this.active(id, false);
      const link = this.link(id, peer);
      if (!link && !this.blocked(id, peer)) throw new GameError("not_found");
      this.limited(id, "report", 15);
      const row = data.messageId && link ? this.sql.exec<{text:string}>(
        "SELECT text FROM messages WHERE link=? AND id=? AND sender=? AND at>?",
        link.id, data.messageId, peer, Date.now() - LIFETIME).toArray()[0] : null;
      if (data.messageId && !row) throw new GameError("not_found");
      // Preserve the reported message or profile name as it appears on the server at report time.
      this.sql.exec("INSERT OR IGNORE INTO reports(reporter,target,message,content,reason,at,reported_name) VALUES(?,?,?,?,?,?,?)",
        id, peer, data.messageId ?? 0, row?.text ?? null, data.reason, Date.now(), row ? null : this.member(peer).name);
      return ok;
    });
  }

  reviews(after: number) {
    const rows = this.sql.exec<{id:number;target:string;name:string;content:string|null;reason:FriendReport["reason"];at:number;suspended:number}>(
      `SELECT r.id,r.target,coalesce(r.reported_name,m.name) AS name,r.content,r.reason,r.at,m.suspended FROM reports r JOIN members m ON m.id=r.target
       WHERE r.id>? AND r.at>? ORDER BY r.id LIMIT 50`, after, Date.now() - LIFETIME);
    return rows.toArray().map(r => ({ ...r, suspended: !!r.suspended }));
  }

  private unlinkAll(id: string) {
    const links = this.sql.exec<Link>("SELECT * FROM links WHERE a=? OR b=?", id, id).toArray();
    for (const link of links) this.unlink(link);
    return links.map(l => l.a === id ? l.b : l.a);
  }

  review(report: number, suspend: boolean) {
    return attempt(() => {
      const row = this.sql.exec<{target:string}>("SELECT target FROM reports WHERE id=? AND at>?", report, Date.now() - LIFETIME).toArray()[0];
      if (!row) throw new GameError("not_found");
      const peers = this.ctx.storage.transactionSync(() => {
        this.sql.exec("DELETE FROM reports WHERE id=?", report);
        if (!suspend) return [];
        this.sql.exec("UPDATE members SET suspended=1 WHERE id=?", row.target);
        return this.unlinkAll(row.target);
      });
      if (suspend) this.notify(row.target, ...peers);
      return ok;
    });
  }

  restore(id: string) {
    return attempt(() => {
      this.member(id);
      this.sql.exec("UPDATE members SET suspended=0 WHERE id=?", id);
      this.notify(id);
      return ok;
    });
  }

  erase(id: string) {
    const peers = this.ctx.storage.transactionSync(() => {
      const ids = this.unlinkAll(id);
      for (const row of this.sql.exec<{owner:string}>("SELECT owner FROM blocks WHERE target=?", id)) ids.push(row.owner);
      this.sql.exec("DELETE FROM reports WHERE reporter=? OR target=?", id, id);
      this.sql.exec("DELETE FROM cooldown WHERE sender=? OR target=?", id, id);
      this.sql.exec("DELETE FROM blocks WHERE owner=? OR target=?", id, id);
      this.sql.exec("DELETE FROM limits WHERE owner=?", id);
      this.sql.exec("DELETE FROM members WHERE id=?", id);
      return ids;
    });
    this.disconnect(id);
    this.notify(...peers);
  }
}
