import type { App, Screen } from "../app";
import { avatar, button, iconButton } from "../ui/components";
import { h, icons } from "../ui/dom";

/** Landing for an invite link or a typed code. */
export async function joinScreen(app: App, [code = ""]: string[]): Promise<Screen> {
  const invite = await app.backend.peekInvite(code);
  if (invite.yours) return (app.go(`duel/${invite.duelId}`, { kind: "none" }), { el: h("section.screen") });
  const accept = button("Anta utmaningen", async () => {
    accept.disabled = true;
    const duel = await app.backend.joinDuel(invite.code);
    app.go(`duel/${duel.id}`);
  });
  accept.disabled = !invite.joinable;
  return {
    el: h(
      "section.screen.join",
      h("header.topbar", iconButton(icons.back, "Till startsidan", () => app.go("", { kind: "back" }))),
      h("div.join-body", avatar(invite.hostName, 96), h("h1.display", `${invite.hostName} utmanar dig.`), h("p.muted", invite.joinable ? "Sex ronder, tre frågor per rond. Första ronden väntar redan på dig." : "Den här duellen har redan två spelare.")),
      h("div.duel-action", accept),
    ),
  };
}
