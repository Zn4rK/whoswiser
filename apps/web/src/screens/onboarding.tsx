import { useState } from "react";
import { NameSchema, type InviteInfo, type User } from "@whoswiser/shared";
import type { App, Screen } from "../app";
import { toast } from "../ui/components";
import { mascot, wordmark } from "../ui/brand";
import { subjectIcon } from "../ui/subjects";

type Props = { app: Omit<App, "user">; invite: InviteInfo | null; done: (user: User) => void };

function Onboarding({ app, invite, done }: Props) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = NameSchema.safeParse(name);
  async function submit() {
    if (!parsed.success || busy) return;
    setBusy(true);
    try {
      await done(await app.backend.signUp(parsed.data));
    } catch {
      toast("Kunde inte ansluta. Försök igen.");
      setBusy(false);
    }
  }
  return <section className="screen onboarding">
    <div className="welcome">{mascot()}{subjectIcon("Rymden")}{subjectIcon("Musik")}{subjectIcon("Spel")}</div>
    {wordmark()}
    <h1 className="display onboarding-title">{invite ? `${invite.hostName} utmanar dig.` : "Vem vet mest?"}</h1>
    <p className="muted">{invite ? "Ni får samma frågor i sex ronder. Flest rätt vinner."
      : app.backend.simulated ? "Utmana en vän eller tävla mot alla."
      : "Utmana en vän eller samla hela soffan framför tv:n."}</p>
    <form className="onboarding-form" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <label htmlFor="name">Vad ska vi kalla dig?</label>
      <input id="name" className="field" maxLength={16} autoComplete="nickname" placeholder="Ditt namn"
        enterKeyHint="go" value={name} onChange={e => setName(e.target.value)} />
      <button className="btn" type="submit" disabled={!parsed.success || busy}>{invite ? "Anta utmaningen" : "Börja spela"}</button>
    </form>
    {!invite && !app.backend.simulated && <a className="join-sofa" href="/play">{subjectIcon("Tv-serier")}Jag har en kod till Soffquiz</a>}
  </section>;
}

export function onboardingScreen(app: Props["app"], invite: Props["invite"], done: Props["done"]): Screen {
  return <Onboarding app={app} invite={invite} done={done} />;
}
