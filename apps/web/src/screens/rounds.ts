import type { App, Nav, Screen } from "../app";
import { avatar, button, iconButton, mark, toast } from "../ui/components";
import { h, icons } from "../ui/dom";
import { haptic } from "../ui/haptics";
import { animate, countUp, ease } from "../ui/motion";
import { categoryColor } from "../ui/theme";
import { genitive, opponentOf } from "./home";
import { playScreen } from "./play";

/** The picker chooses one of three categories; the tapped colour floods into the first question. */
export async function pickScreen(app: App, [id = ""]: string[]): Promise<Screen> {
  const [duel, profile] = await Promise.all([app.backend.getDuel(id), app.backend.profile()]);
  if (duel.action !== "pick") return (app.go(`duel/${id}`, { kind: "none" }), { el: h("section.screen") });
  // Your own record per category makes the pick tactical.
  const record = (category: string) => {
    const mine = profile.categories.find((c) => c.category === category);
    if (!mine || mine.answered === 0) return "Nytt för dig";
    return `Du har ${Math.round((100 * mine.correct) / mine.answered)} % rätt på ${mine.answered} frågor`;
  };
  let busy = false;
  const cards = duel.categoryChoices.map((category) =>
    h(
      "button.category-card",
      {
        type: "button",
        style: { "--stage": categoryColor(category) },
        onclick: async () => {
          if (busy) return;
          busy = true;
          haptic("tap");
          try {
            const picked = await app.backend.pickCategory(id, category);
            if (el.isConnected) app.go(`play/${id}`, { flood: categoryColor(category), duel: picked });
          } catch {
            busy = false;
            if (el.isConnected) toast("Det gick inte att välja kategori. Försök igen.");
          }
        },
      },
      h("b.display", category),
      h("span", record(category)),
    ),
  );
  const el = h(
    "section.screen.pick",
    h("header.topbar", iconButton(icons.back, "Tillbaka", () => app.go(`duel/${id}`, { kind: "back" }))),
    h("p.muted", `Rond ${duel.round + 1} av ${duel.totalRounds}`),
    h("h1.display.pick-title", "Välj kategori"),
    h("p.muted", opponentOf(duel) ? `${opponentOf(duel)!.name} får samma tre frågor.` : "Din vän får samma tre frågor."),
    h("div.category-cards", cards),
  );
  return {
    el,
    entered() {
      cards.forEach((card, i) =>
        void animate(card, [{ opacity: 0, transform: `translateX(${i % 2 ? 24 : -24}px)` }, { opacity: 1, transform: "none" }], { duration: 230, delay: i * 35, easing: ease.spring }),
      );
    },
  };
}

/** A duel round: three questions on the category's stage. */
export async function duelPlayScreen(app: App, [id = ""]: string[], _: URLSearchParams, nav: Nav): Promise<Screen> {
  const duel = nav.duel?.id === id ? nav.duel : await app.backend.getDuel(id);
  if (duel.action !== "play") return (app.go(duel.action === "pick" ? `pick/${id}` : `duel/${id}`, { kind: "none" }), { el: h("section.screen") });
  const round = duel.rounds[duel.round]!;
  return playScreen(app, {
    total: round.questions.length,
    marks: round.questions.map((q) => q.you),
    score: duel.scores[duel.you],
    color: categoryColor(round.category),
    opponentName: opponentOf(duel)?.name,
    reveal: () => app.backend.revealQuestion(id),
    answer: (request) => app.backend.answerQuestion(id, request),
    report: (request) => app.backend.reportQuestion(request),
    finishLabel: "Se ronden",
    onFinish: () => app.go(`summary/${id}/${duel.round}`),
    onQuit: () => app.go(`duel/${id}`, { kind: "back" }),
  });
}

/** After a round: question by question, you against them, and what happens next. */
export async function summaryScreen(app: App, [id = "", roundArg = "0"]: string[]): Promise<Screen> {
  const duel = await app.backend.getDuel(id);
  const index = Number(roundArg);
  const round = duel.rounds[index];
  if (!round) return (app.go(`duel/${id}`, { kind: "none" }), { el: h("section.screen") });
  const them = opponentOf(duel);
  const theyPlayed = round.questions.some((q) => q.them !== null);
  const right = round.questions.filter((q) => q.you === "right").length;
  const tally = h("b", "0");

  const next =
    duel.action === "pick"
      ? button("Välj nästa kategori", () => app.go(`pick/${id}`))
      : duel.action === "play"
        ? button(`Spela rond ${duel.round + 1}`, () => app.go(`play/${id}`, { flood: categoryColor(duel.rounds[duel.round]!.category) }))
        : button(duel.action === "done" ? "Se resultatet" : "Till duellen", () => app.go(`duel/${id}`));
  const rows = round.questions.map((q) =>
    h("li.summary-row", mark(q.you), h("span.summary-topic", q.topic ?? "Fråga"), theyPlayed ? h("span.summary-them", avatar(them?.name ?? null, 26), mark(q.them)) : null),
  );
  const el = h(
    "section.screen.summary",
    { style: { "--stage": categoryColor(round.category) } },
    h("p.summary-kicker", h("span.board-category", round.category), `Rond ${index + 1} av ${duel.totalRounds}`),
    h("h1.display.summary-tally", tally, h("span", ` av ${round.questions.length} rätt`)),
    h("ol.summary-rows", rows),
    h(
      "p.muted.summary-note",
      duel.action === "wait"
        ? them
          ? `Nu är det ${genitive(them.name)} tur. ${theyPlayed ? "" : "Du ser svaren när ronden är spelad."}`
          : "Bjud in en vän, så spelar hen samma frågor."
        : duel.action === "done"
          ? "Det var sista ronden."
          : theyPlayed
            ? "Din tur att välja kategori."
            : "",
    ),
    h("div.duel-action", next),
  );
  return {
    el,
    entered() {
      void countUp(tally, right, { duration: 500 + right * 200 });
      rows.forEach((row, i) =>
        void animate(row, [{ opacity: 0, transform: "translateX(-24px)" }, { opacity: 1, transform: "none" }], { duration: 560, delay: 200 + i * 130, easing: ease.spring }),
      );
    },
  };
}
