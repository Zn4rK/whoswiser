import type { CategoryProfile, PoolResult } from "@klokduell/shared";
import type { App, Screen } from "../app";
import { button, iconButton, mark } from "../ui/components";
import { h, icons } from "../ui/dom";
import { haptic } from "../ui/haptics";
import { animate, countUp, ease } from "../ui/motion";
import { categoryColor } from "../ui/theme";
import { playScreen } from "./play";

export const MIXED_COLOR = "#342a78";
export const MIXED_NAME = "Blandat";

/** Route into a category's next set; without a category, the mixed sets. */
export const poolPlayPath = (category: string | null) => (category ? `pool/play?category=${encodeURIComponent(category)}` : "pool/play");
export const startPool = (app: App, category: string | null) => (haptic("tap"), app.go(poolPlayPath(category), { flood: category ? categoryColor(category) : MIXED_COLOR }));

/** Only the first screenful arrives one by one; with two dozen tiles the rest would keep the player waiting. */
const stagger = (i: number) => Math.min(i, 8);

const setsLeft = (left: number) => (left === 0 ? "Alla set körda" : left === 1 ? "1 set kvar" : `${left} set kvar`);

function categoryTile(app: App, shelf: { category: string; setsTotal: number; setsPlayed: number }, mine: CategoryProfile | undefined): HTMLElement {
  const left = shelf.setsTotal - shelf.setsPlayed;
  const record = mine && mine.answered > 0 ? `Nivå ${mine.level}, ${Math.round((100 * mine.correct) / mine.answered)} % rätt` : "Nytt för dig";
  return h(
    `button.pool-tile${left === 0 ? ".is-done" : ""}`,
    { type: "button", style: { "--stage": categoryColor(shelf.category) }, onclick: () => startPool(app, shelf.category) },
    h("b.display", shelf.category),
    h("span", record),
    h("span.pool-tile-left", setsLeft(left)),
    h("span.pool-tile-skill", { "aria-hidden": "true" }, h("i", { style: { width: `${mine && mine.answered > 0 ? Math.max(6, Math.round(mine.skill * 100)) : 0}%` } })),
  );
}

/** "Mot alla": choose the mixed sets or one subject. Each tile shows your own standing there. */
export async function poolPickerScreen(app: App): Promise<Screen> {
  const [overview, profile] = await Promise.all([app.backend.poolOverview(), app.backend.profile()]);
  const mixedLeft = overview.mixed.setsTotal - overview.mixed.setsPlayed;
  const mixed = h(
    `button.pool-mixed${mixedLeft === 0 ? ".is-done" : ""}`,
    { type: "button", onclick: () => startPool(app, null) },
    h("b.display", MIXED_NAME),
    h("span", mixedLeft ? `Alla ämnen om vartannat. Set ${overview.mixed.setsPlayed + 1} av ${overview.mixed.setsTotal}.` : "Du har kört alla blandade set. Fler är på väg."),
    h("span.tile-bars", { "aria-hidden": "true" }, [34, 58, 86, 100, 72, 44, 22].map((height) => h("i", { style: { height: `${height}%` } }))),
  );
  const tiles = overview.categories.map((shelf) => categoryTile(app, shelf, profile.categories.find((c) => c.category === shelf.category)));
  const el = h(
    "section.screen.pool-picker",
    h("header.topbar", iconButton(icons.back, "Till startsidan", () => app.go("", { kind: "back" }))),
    h("h1.display.pick-title", "Mot alla"),
    h("p.muted", "Tio frågor per set. Alla som kör samma set rankas mot varandra."),
    mixed,
    h("h2.pool-heading", "Eller välj ett ämne"),
    h("div.pool-tiles", tiles),
  );
  return {
    el,
    entered() {
      [mixed, ...tiles].forEach((tile, i) =>
        void animate(tile, [{ opacity: 0, transform: `translateY(28px) scale(0.92) rotate(${i % 2 ? 2 : -2}deg)` }, { opacity: 1, transform: "none" }], { duration: 640, delay: 80 + stagger(i) * 42, easing: ease.spring }),
      );
      el.querySelectorAll(".pool-tile-skill i").forEach((bar, i) => void animate(bar, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 800, delay: 420 + stagger(i) * 42, easing: ease.spring }));
    },
  };
}

/** Nothing left to play in a category (or of the mixed sets): say so and point somewhere useful. */
function finishedScreen(app: App, category: string | null): Screen {
  return {
    el: h(
      "section.screen.pool-empty",
      { style: { "--stage": category ? categoryColor(category) : MIXED_COLOR } },
      h("span.board-category", category ?? MIXED_NAME),
      h("h1.display", category ? `Du har kört alla set i ${category}.` : "Du har kört alla blandade set."),
      h("p.muted", "Fler frågor kommer. Under tiden finns det mer att spela."),
      h(
        "div.duel-action.stack",
        category ? button(`Kör ${MIXED_NAME}`, () => startPool(app, null)) : null,
        button(category ? "Välj ett annat ämne" : "Välj ett ämne", () => app.go("pool", { kind: "back" }), category ? "quiet" : ""),
      ),
    ),
  };
}

/** Plays the player's next set in the chosen category, then shows how they did against everyone. */
export async function poolPlayScreen(app: App, _: string[], query: URLSearchParams): Promise<Screen> {
  const category = query.get("category");
  const { ticket } = await app.backend.poolNext(category ?? undefined);
  if (!ticket) return finishedScreen(app, category);
  return playScreen(app, {
    total: ticket.questionCount,
    marks: Array.from({ length: ticket.questionCount }, (_, i) => (i < ticket.answered ? "done" : null)),
    score: 0,
    color: category ? categoryColor(category) : MIXED_COLOR,
    reveal: () => app.backend.poolReveal(ticket.setId),
    answer: (request) => app.backend.poolAnswer(ticket.setId, request),
    report: (request) => app.backend.reportQuestion(request),
    finishLabel: "Se resultatet",
    onFinish: () => app.go(`pool/result/${ticket.setId}`),
    onQuit: () => app.go("pool", { kind: "back" }),
  });
}

const percent = (share: number) => `${Math.round(share * 100)} %`;

function standing(result: PoolResult): string {
  if (result.percentile === null) return "Du är först på det här setet. Jämförelsen fylls på när fler har spelat.";
  const others = (result.players - 1).toLocaleString("sv-SE");
  return `Plats ${result.rank} av ${result.players.toLocaleString("sv-SE")}. Du slog ${result.percentile} % av ${others} andra spelare.`;
}

function histogram(result: PoolResult): { el: HTMLElement; bars: HTMLElement[] } {
  const peak = Math.max(...result.distribution, 1);
  const bars: HTMLElement[] = [];
  const columns = result.distribution.map((players, score) => {
    const mine = score === result.score;
    const bar = h("i");
    bars.push(bar);
    const stack = h("span.histo-stack", { style: { height: `${Math.max(2, (players / peak) * 100)}%` } }, mine ? h("b.histo-flag", "Du") : null, bar);
    return h(
      `div.histo-col${mine ? ".is-mine" : ""}`,
      { role: "img", "aria-label": `${score} rätt: ${players} spelare${mine ? ", här är du" : ""}` },
      h("span.histo-track", stack),
      h("span.histo-label", score),
    );
  });
  return { el: h("div.histo", columns), bars };
}

export async function poolResultScreen(app: App, [setId = ""]: string[]): Promise<Screen> {
  const result = await app.backend.poolResult(setId);
  const next = await app.backend.poolNext(result.category ?? undefined);
  const name = result.category ?? MIXED_NAME;
  const total = result.questions.length;
  const score = h("b", "0");
  const chart = histogram(result);
  const shares: HTMLElement[] = [];

  const questions = result.questions.map((q) => {
    const fill = h("i", { style: { width: percent(q.correctShare).replace(" ", "") } });
    shares.push(fill);
    return h("li.share-row", mark(q.you), h("span.share-text", h("b", q.topic), h("span.muted", q.correctAnswer)), h("span.share-value", percent(q.correctShare)), h("span.share-bar", fill));
  });

  const el = h(
    "section.screen.pool-result",
    { style: { "--stage": result.category ? categoryColor(result.category) : MIXED_COLOR } },
    h("p.summary-kicker", h("span.board-category", name), `Mot alla, set ${result.number} av ${next.setsTotal}`),
    h("h1.display.pool-score", score, h("span", ` av ${total}`)),
    h("p.pool-standing", standing(result)),
    h("section.panel", h("h2", "Så gick det för alla"), chart.el, h("p.histo-axis.muted", "Antal rätt")),
    h("section.panel", h("h2", "Fråga för fråga"), h("p.muted.panel-sub", "Andel av setets spelare som svarade rätt."), h("ol.share-rows", questions)),
    result.simulated ? h("p.demo-note", "Demoläge: de andra spelarna är simulerade. På riktigt räknas bara riktiga resultat.") : null,
    h(
      "div.pool-actions",
      next.ticket
        ? button(result.category ? `Nästa set i ${result.category}` : "Nästa set", () => startPool(app, result.category))
        : h("p.pool-done", result.category ? `Du har kört alla set i ${result.category} – fler frågor kommer.` : "Du har kört alla blandade set – fler frågor kommer."),
      button("Byt ämne", () => app.go("pool", { kind: "back" }), next.ticket ? "quiet" : ""),
      h("button.text-btn", { type: "button", onclick: () => app.go("", { kind: "back" }) }, "Till startsidan"),
    ),
  );

  return {
    el,
    entered() {
      void countUp(score, result.score, { duration: 500 + result.score * 110 });
      chart.bars.forEach((bar, i) =>
        void animate(bar, [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 820, delay: 350 + i * 55, easing: ease.spring }),
      );
      const flag = el.querySelector(".histo-flag");
      if (flag) void animate(flag, [{ opacity: 0, transform: "translate(-50%, 14px) scale(0.5)" }, { opacity: 1, transform: "translate(-50%, 0) scale(1)" }], { duration: 560, delay: 1150, easing: ease.spring });
      shares.forEach((fill, i) => void animate(fill, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 700, delay: 500 + i * 60, easing: ease.glide }));
    },
  };
}
