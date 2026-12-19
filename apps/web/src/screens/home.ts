import { APP_NAME, CODE_LENGTH, type DuelView, type PoolNext, type ProfileView } from "@klokduell/shared";
import type { App, Screen } from "../app";
import { avatar } from "../ui/components";
import { h, icons, svg } from "../ui/dom";
import { haptic } from "../ui/haptics";
import { animate, ease } from "../ui/motion";
import { toast } from "../ui/components";
import { logo } from "./onboarding";

export const opponentOf = (duel: DuelView) => duel.players[duel.you === 0 ? 1 : 0] ?? null;
export const scoreLine = (duel: DuelView) => `${duel.scores[duel.you]}–${duel.scores[duel.you === 0 ? 1 : 0]}`;

/** Swedish genitive: "Majas", but "Elias" stays "Elias". */
export const genitive = (name: string) => (/[sxz]$/i.test(name) ? name : `${name}s`);

export function outcomeText(duel: DuelView): string {
  const them = opponentOf(duel)?.name ?? "Motståndaren";
  if (duel.winner === null) return "Ingen gick med";
  if (duel.winner === "draw") return "Oavgjort";
  if (duel.forfeited) return duel.winner === duel.you ? `${them} hann inte spela` : "Tiden gick ut";
  return duel.winner === duel.you ? "Du vann" : `${them} vann`;
}

function duelRow(app: App, duel: DuelView): HTMLElement {
  const them = opponentOf(duel);
  const detail =
    duel.status === "finished"
      ? outcomeText(duel)
      : duel.status === "open" && duel.action === "wait"
        ? "Ingen har gått med än"
        : `Rond ${duel.round + 1} av ${duel.totalRounds}`;
  const mine = duel.action === "pick" || duel.action === "play";
  return h(
    "button.duel-row",
    { type: "button", onclick: () => app.go(`duel/${duel.id}`) },
    avatar(them?.name ?? null),
    h("span.duel-row-text", h("b", them?.name ?? "Väntar på en vän"), h("span.muted", detail)),
    h("span.duel-row-score.display", scoreLine(duel)),
    mine ? h("span.pill", "Spela") : null,
  );
}

function section(app: App, title: string, duels: DuelView[]): HTMLElement | null {
  if (duels.length === 0) return null;
  return h("section.duel-group", h("h2", title), duels.map((duel) => duelRow(app, duel)));
}

export async function homeScreen(app: App): Promise<Screen> {
  const lists = h("div.duel-lists");
  const poolLine = h("span", "Blandat eller ett ämne i taget. Tio frågor per set.");
  const profileLine = h("span.muted", "");
  let creating = false;

  async function challenge(): Promise<void> {
    if (creating) return;
    creating = true;
    haptic("tap");
    const duel = await app.backend.createDuel();
    app.go(`duel/${duel.id}?invite=1`);
  }

  const code = h("input.field.field--code", { type: "text", maxlength: CODE_LENGTH, placeholder: "Kod", autocapitalize: "characters", autocomplete: "off", "aria-label": "Inbjudningskod", enterkeyhint: "go" });
  async function join(): Promise<void> {
    const value = code.value.trim();
    if (!value) return code.focus();
    try {
      await app.backend.peekInvite(value);
      app.go(`j/${value.toUpperCase()}`);
    } catch {
      toast("Den koden finns inte");
      void animate(code, { transform: ["translateX(0)", "translateX(-8px)", "translateX(7px)", "translateX(-4px)", "translateX(0)"] }, { duration: 360 });
    }
  }
  code.addEventListener("keydown", (event) => event.key === "Enter" && void join());

  const el = h(
    "section.screen.home",
    h("header.topbar", h("div.brand", logo(), h("span.display", APP_NAME))),
    h(
      "div.tiles",
      h("button.tile.tile--sun", { type: "button", onclick: () => void challenge() }, h("b.display", "Utmana en vän"), h("span", "Du får en länk att skicka. Spela första ronden direkt.")),
      h(
        "button.tile.tile--pool",
        { type: "button", onclick: () => (haptic("tap"), app.go("pool")) },
        h("b.display", "Mot alla"),
        poolLine,
        h("span.tile-bars", { "aria-hidden": "true" }, [34, 58, 86, 100, 72, 44, 22].map((height) => h("i", { style: { height: `${height}%` } }))),
      ),
      !app.backend.simulated && h("button.tile.tile--room",
        { type: "button", onclick: () => location.assign("/host") },
        h("b.display", "Soffquiz"), h("span", "Visa frågor på tv:n. Alla svarar i mobilen.")),
    ),
    h(
      "button.profile-strip",
      { type: "button", onclick: () => app.go("profile") },
      avatar(app.user.name, 46),
      h("span.duel-row-text", h("b", "Din profil"), profileLine),
      svg(icons.forward),
    ),
    h("div.code-row", h("label.muted", "Har du fått en kod?"), code, h("button.btn.btn--quiet.btn--small", { type: "button", onclick: () => void join() }, "Gå med")),
    lists,
    app.backend.simulated ? h("p.demo-note", "Demoläge: allt sparas i den här webbläsaren, och motståndarna är simulerade.") : null,
  );

  let fingerprint = "";
  function show(duels: DuelView[], pool: PoolNext, profile: ProfileView): void {
    profileLine.textContent =
      profile.answered === 0
        ? `${app.user.name}, se hur du står dig ämne för ämne`
        : `${profile.answered} svar, ${Math.round((100 * profile.correct) / profile.answered)} % rätt${profile.strongest ? `. Starkast: ${profile.strongest}` : ""}`;
    poolLine.textContent =
      pool.ticket && pool.ticket.answered > 0
        ? `Fortsätt set ${pool.ticket.number}: ${pool.ticket.answered} av ${pool.ticket.questionCount} frågor klara.`
        : "Blandat eller ett ämne i taget. Tio frågor, samma för alla som spelar.";
    const next = JSON.stringify(duels.map((d) => [d.id, d.updatedAt, d.action, d.status]));
    if (next === fingerprint) return;
    const first = fingerprint === "";
    fingerprint = next;
    const active = duels.filter((d) => d.status !== "finished");
    lists.replaceChildren(
      ...[
        section(app, "Din tur", active.filter((d) => d.action !== "wait")),
        section(app, "Deras tur", active.filter((d) => d.action === "wait")),
        section(app, "Avslutade", duels.filter((d) => d.status === "finished").slice(0, 8)),
        duels.length === 0 ? h("p.empty.muted", "Inga dueller än. Utmana en vän, så hamnar duellen här.") : null,
      ].filter((node): node is HTMLElement => node !== null),
    );
    if (!first) lists.querySelectorAll(".duel-row").forEach((row) => void animate(row, [{ opacity: 0.4 }, { opacity: 1 }], { duration: 400 }));
  }

  const load = async () => show(await app.backend.listDuels(), await app.backend.poolNext(), await app.backend.profile());
  await load();
  const unwatch = app.backend.watch(null, () => void load());

  return {
    el,
    entered() {
      el.querySelectorAll(".tile").forEach((tile, i) =>
        void animate(tile, [{ transform: "translateY(26px) scale(0.96)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 620, delay: 60 + i * 80, easing: ease.spring }),
      );
      el.querySelectorAll(".tile-bars i").forEach((bar, i) =>
        void animate(bar, [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 700, delay: 380 + i * 50, easing: ease.spring }),
      );
    },
    dispose: unwatch,
  };
}
