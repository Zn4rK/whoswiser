import { AccountDO } from "./account-do";
import { digest, randomKey } from "./auth";
import { socialStub, userStub } from "./env";
import { unwrap } from "./result";

// Only the separate review Worker binds this class. Never import it in index.ts.
type Login = "vera" | "leo";
const profiles = { vera: "Vera", leo: "Leo" };
const lifetime = 8 * 60 * 60 * 1000;

export class ReviewAccountDO extends AccountDO {
  private async profileFor(login: Login) {
    const row = this.sql.exec<{ id: string }>(
      "SELECT id FROM accounts WHERE provider='review' AND subject=?", login
    ).toArray()[0];
    const user = { id: row?.id ?? crypto.randomUUID(), name: profiles[login] };
    if (!row) {
      await userStub(this.env, user.id).create(user);
      this.sql.exec("INSERT INTO accounts(id,provider,subject) VALUES(?,'review',?)", user.id, login);
    }
    return user;
  }

  private async preparePair() {
    const vera = await this.profileFor("vera");
    const leo = await this.profileFor("leo");
    const pair = vera.id + "/" + leo.id;
    // Seed fictional players just once. Reopening the app must respect blocks,
    // unfriending and deleted messages. Deleting a profile creates a new pair.
    if (await this.ctx.storage.get("seeded") !== pair) {
      const social = socialStub(this.env);
      const friends = await unwrap(social.list(vera.id, true));
      const other = await unwrap(social.list(leo.id, true));
      const relation = friends.people.find(p => p.id === leo.id)?.relation;
      if (!relation) await unwrap(social.request(leo.id, friends.code));
      if (!relation || relation === "incoming") await unwrap(social.action(vera.id, leo.id, "accept"));
      if (!other.suspended && !friends.suspended && relation !== "blocked") {
        await unwrap(social.send(leo.id, vera.id, "review-greeting", "Hej Vera! Ska vi spela en duell?"));
        await unwrap(social.challenge(leo.id, vera.id, "review-invitation", "sv"));
      }
      await this.ctx.storage.put("seeded", pair);
    }
    return { vera, leo };
  }

  async reviewSession(login: Login) {
    if (login !== "vera" && login !== "leo") throw new Error("Unknown review account");
    return this.ctx.blockConcurrencyWhile(async () => {
      const players = await this.preparePair();
      const user = players[login];
      const token = "ww." + randomKey();
      const expires = Date.now() + lifetime;
      this.sql.exec("INSERT INTO sessions VALUES (?,?,?)", await digest(token), user.id, expires);
      const alarm = await this.ctx.storage.getAlarm();
      if (alarm === null || alarm > expires) await this.ctx.storage.setAlarm(expires);
      return { user: { ...user, provider: "review" as const }, token };
    });
  }
}
