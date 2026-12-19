import type { CategoryProfile, ProfileView } from "@klokduell/shared";
import type { App, Screen } from "../app";
import { avatar, button, iconButton, openSheet } from "../ui/components";
import { h, icons } from "../ui/dom";
import { animate, countUp, ease } from "../ui/motion";
import { categoryColor } from "../ui/theme";
import { startPool } from "./pool";

const percentOf = (correct: number, answered: number) => (answered ? Math.round((100 * correct) / answered) : 0);

function highlight(label: string, category: string | null, profile: ProfileView): HTMLElement | null {
  const entry = profile.categories.find((c) => c.category === category);
  if (!entry) return null;
  return h(
    "div.profile-card",
    { style: { "--stage": categoryColor(entry.category) } },
    h("span", label),
    h("b.display", entry.category),
    h("span", `Nivå ${entry.level}, ${percentOf(entry.correct, entry.answered)} % rätt`),
  );
}

/** Tapping a subject offers to play it right away. */
function openCategorySheet(app: App, entry: CategoryProfile): void {
  const played = entry.answered > 0;
  const content = h(
    "div.category-sheet",
    { style: { "--stage": categoryColor(entry.category) } },
    h("span.board-category", played ? `Nivå ${entry.level}` : "Nytt för dig"),
    h("h2.display", entry.category),
    h(
      "p.muted",
      played
        ? `${entry.correct} av ${entry.answered} rätt.${entry.percentile === null ? "" : ` Bättre än ${entry.percentile} % av spelarna.`} Ett set till flyttar nivån.`
        : "Du har inte svarat på något här än. Tio frågor räcker för en första nivå.",
    ),
    button(`Spela ${entry.category}`, async () => {
      await sheet.close();
      startPool(app, entry.category);
    }),
    h("button.text-btn", { type: "button", onclick: () => void sheet.close() }, "Stäng"),
  );
  const sheet = openSheet(content);
}

function categoryRow(app: App, entry: CategoryProfile): { el: HTMLElement; fill: HTMLElement | null } {
  const open = () => openCategorySheet(app, entry);
  if (entry.answered === 0) {
    const row = h("button.skill-row.is-unplayed", { type: "button", onclick: open }, h("span.skill-head", h("b", entry.category), h("span.muted", "Inte spelat än")), h("span.skill-track"));
    return { el: h("li", row), fill: null };
  }
  const fill = h("i", { style: { width: `${Math.max(4, Math.round(entry.skill * 100))}%` } });
  const compared = entry.percentile === null ? null : h("span", `Bättre än ${entry.percentile} % av spelarna`);
  const row = h(
    "button.skill-row",
    { type: "button", style: { "--stage": categoryColor(entry.category) }, onclick: open },
    h("span.skill-head", h("b", entry.category), h("span.skill-level.display", `Nivå ${entry.level}`)),
    h("span.skill-track", { role: "img", "aria-label": `Nivå ${entry.level} av 10` }, fill),
    h("span.skill-foot.muted", h("span", `${entry.correct} av ${entry.answered} rätt (${percentOf(entry.correct, entry.answered)} %)`), compared),
  );
  return { el: h("li", row), fill };
}

/** "Din profil": how the player does subject by subject, and against everyone else. */
export async function profileScreen(app: App): Promise<Screen> {
  const profile = await app.backend.profile();
  const back = () => app.go("", { kind: "back" });
  const accuracy = h("b", "0");
  const rows = profile.categories.map((entry) => categoryRow(app, entry));
  const cards = [highlight("Starkast", profile.strongest, profile), highlight("Svagast", profile.weakest, profile)].filter((card) => card !== null);
  const { local, global } = profile.scopes;

  const body =
    profile.answered === 0
      ? [h("p.profile-empty.muted", "Här ser du hur du klarar dig ämne för ämne. Spela en rond eller ett set, så fylls profilen på."), h("div.duel-action", button("Till startsidan", back))]
      : [
          cards.length ? h("div.profile-cards", cards) : h("p.muted.profile-hint", "Svara på tre frågor i ett ämne, så rankas det här."),
          local.answered && global.answered
            ? h(
                "p.profile-scopes",
                h("span", h("b", `${percentOf(local.correct, local.answered)} %`), " rätt på svenskt och nordiskt"),
                h("span", h("b", `${percentOf(global.correct, global.answered)} %`), " rätt på resten av världen"),
              )
            : null,
          h("section.panel", h("h2", "Ämne för ämne"), h("p.muted.panel-sub", "Tryck på ett ämne för att spela det."), h("ol.skill-rows", rows.map((row) => row.el))),
          profile.simulated ? h("p.demo-note", "Demoläge: jämförelsen med andra spelare är simulerad.") : null,
        ];

  const el = h(
    "section.screen.profile",
    h("header.topbar", iconButton(icons.back, "Till startsidan", back)),
    h("div.profile-head", avatar(profile.name, 68), h("div", h("h1.display", profile.name), h("p.muted", `${profile.answered} besvarade frågor`))),
    profile.answered ? h("p.display.profile-accuracy", accuracy, h("span", " % rätt")) : null,
    body,
  );

  return {
    el,
    entered() {
      if (profile.answered) void countUp(accuracy, percentOf(profile.correct, profile.answered), { duration: 900 });
      cards.forEach((card, i) =>
        void animate(card, [{ opacity: 0, transform: `translateY(24px) rotate(${i ? 3 : -3}deg) scale(0.94)` }, { opacity: 1, transform: "none" }], { duration: 700, delay: 150 + i * 110, easing: ease.spring }),
      );
      rows.forEach((row, n) => {
        const i = Math.min(n, 10); // the rows below the fold arrive together
        void animate(row.el, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 460, delay: 260 + i * 45, easing: ease.soft });
        if (row.fill) void animate(row.fill, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 900, delay: 380 + i * 45, easing: ease.spring });
      });
    },
  };
}
