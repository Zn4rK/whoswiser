import { useState } from "react";
import type { InviteInfo } from "@whoswiser/shared";
import type { App, Screen } from "../app";
import { avatar, iconButton, toast } from "../ui/components";
import { icons } from "../ui/dom";

function Join({ app, invite }: { app: App; invite: InviteInfo }) {
  const [busy, setBusy] = useState(false);
  async function join() {
    setBusy(true);
    try {
      const duel = await app.backend.joinDuel(invite.code);
      app.go(`duel/${duel.id}`);
    } catch {
      toast("Det gick inte att gå med. Försök igen.");
      setBusy(false);
    }
  }
  return <section className="screen join">
    <header className="topbar">{iconButton(icons.back, "Till startsidan", () => app.go("", { kind: "back" }))}</header>
    <div className="join-body">
      {avatar(invite.hostName, 96)}
      <h1 className="display">{invite.hostName} utmanar dig.</h1>
      <p className="muted">{invite.joinable ? "Sex ronder, tre frågor per rond. Första ronden väntar redan på dig." : "Den här duellen har redan två spelare."}</p>
    </div>
    <div className="duel-action"><button type="button" className="btn" disabled={!invite.joinable || busy} onClick={join}>Anta utmaningen</button></div>
  </section>;
}

export async function joinScreen(app: App, [code = ""]: string[]): Promise<Screen> {
  const invite = await app.backend.peekInvite(code);
  if (invite.yours) { app.go(`duel/${invite.duelId}`, { kind: "none" }); return <></>; }
  return <Join app={app} invite={invite} />;
}
