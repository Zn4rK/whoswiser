import type { DuelView } from "@klokduell/shared";
import type { App, Screen } from "../app";
import { avatar, button, iconButton, mark, openSheet } from "../ui/components";
import { h, icons } from "../ui/dom";
import { haptic } from "../ui/haptics";
import { animate, burst, countUp, ease } from "../ui/motion";
import { copyInvite, shareInvite } from "../ui/share";
import { categoryColor } from "../ui/theme";
import { genitive, opponentOf, outcomeText } from "./home";

function inviteSheet(app: App, duel: DuelView): void {
  const tiles = [...duel.code].map((char) => h("span.code-tile.display", char));
  const content = h(
    "div.invite",
    h("h2.display", "Bjud in en vän"),
    h("p.muted", "Skicka länken, eller låt din vän skriva in koden på startsidan."),
    h("div.code-tiles", { "aria-label": `Kod ${duel.code}` }, tiles),
    button("Dela länk", () => void shareInvite(duel.code, app.user.name), "", icons.share),
    button("Kopiera länk", () => void copyInvite(duel.code), "quiet", icons.copy),
    app.backend.simulated ? h("p.demo-note", "Demoläge: länken leder till demon. Här går en simulerad vän med när du har spelat din rond.") : null,
  );
  const sheet = openSheet(content);
  content.append(h("button.text-btn", { type: "button", onclick: () => void sheet.close() }, "Klar"));
  tiles.forEach((tile, i) =>
    void animate(tile, [{ transform: "translateY(30px) rotate(-12deg) scale(0.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 640, delay: 260 + i * 70, easing: ease.spring }),
  );
}

function finalNote(view: DuelView): string {
  if (view.forfeited) return "Duellen avslutades när tiden för turen gick ut.";
  if (view.winner === "draw") return "Lika många rätt och lika snabba.";
  if (view.scores[0] === view.scores[1]) return "Lika många rätt. Den snabbaste vinner.";
  return "Sex ronder spelade.";
}

/** The duel overview: score, the six-round board and whatever the player should do next. */
export async function duelScreen(app: App, [id = ""]: string[], query: URLSearchParams): Promise<Screen> {
  let duel = await app.backend.getDuel(id);
  let celebrated = false;
  const content = h("div.duel-content");
  const el = h("section.screen.duel", h("header.topbar", iconButton(icons.back, "Till startsidan", () => app.go("", { kind: "back" }))), content);

  function board(view: DuelView, previous: DuelView | null): HTMLElement {
    return h(
      "ol.board",
      Array.from({ length: view.totalRounds }, (_, r) => {
        const round = view.rounds[r];
        const before = previous?.rounds[r];
        const side = (key: "you" | "them") =>
          h(
            `span.board-marks.board-marks--${key}`,
            [0, 1, 2].map((i) => {
              const value = round?.questions[i]?.[key] ?? null;
              const el = mark(value);
              const fresh = previous && value && !before?.questions[i]?.[key];
              if (fresh) void animate(el, [{ transform: "scale(0)" }, { transform: "none" }], { duration: 560, delay: 150 + i * 110, easing: ease.spring });
              return el;
            }),
          );
        return h(
          `li.board-row${r === view.round && view.status !== "finished" ? ".is-current" : ""}`,
          side("you"),
          round
            ? h("span.board-category", { style: { "--stage": categoryColor(round.category) } }, round.category)
            : h("span.board-category.board-category--empty", `Rond ${r + 1}`),
          side("them"),
        );
      }),
    );
  }

  function action(view: DuelView): HTMLElement {
    const them = opponentOf(view);
    if (view.action === "pick") return button("Välj kategori", () => app.go(`pick/${view.id}`));
    if (view.action === "play") {
      const category = view.rounds[view.round]!.category;
      return button(`Spela rond ${view.round + 1}`, () => (haptic("tap"), app.go(`play/${view.id}`, { flood: categoryColor(category) })));
    }
    if (view.action === "done") {
      return h(
        "div.stack",
        them ? button("Revansch", async () => app.go(`duel/${(await app.backend.rematch(view.id)).id}`)) : null,
        button("Till startsidan", () => app.go("", { kind: "back" }), "quiet"),
      );
    }
    if (view.status === "open") {
      return h("div.stack", h("p.waiting", "Väntar på att din vän går med", h("span.dots", h("i"), h("i"), h("i"))), button("Bjud in en vän", () => inviteSheet(app, view), "", icons.share));
    }
    return h("p.waiting", `${them?.name} spelar`, h("span.dots", h("i"), h("i"), h("i")));
  }

  function headline(view: DuelView): string {
    if (view.status === "finished") return outcomeText(view);
    if (view.action === "wait") return view.status === "open" ? "Din rond är spelad" : `${genitive(opponentOf(view)?.name ?? "")} tur`;
    return "Din tur";
  }

  function show(view: DuelView, previous: DuelView | null): void {
    const them = opponentOf(view);
    const [mine, theirs] = [h("b", view.scores[view.you]), h("b", view.scores[view.you === 0 ? 1 : 0])];
    const won = view.status === "finished" && view.winner === view.you;
    const title = h(`h1.display.duel-headline${view.status === "finished" ? ".is-final" : ""}${won ? ".is-win" : ""}`, headline(view));
    content.replaceChildren(
      h(
        "div.versus",
        h("div.versus-player", avatar(app.user.name, 60), h("span", "Du")),
        h("div.versus-score.display", mine, h("i", "–"), theirs),
        h("div.versus-player", avatar(them?.name ?? null, 60), h("span", them?.name ?? "Ingen än")),
      ),
      title,
      view.status !== "finished" ? h("p.muted.duel-sub", `Rond ${view.round + 1} av ${view.totalRounds}`) : h("p.muted.duel-sub", finalNote(view)),
      board(view, previous),
      h("div.duel-action", action(view)),
    );
    if (previous && previous.scores.join() !== view.scores.join()) {
      void countUp(mine, view.scores[view.you], { from: previous.scores[previous.you], duration: 600 });
      void countUp(theirs, view.scores[view.you === 0 ? 1 : 0], { from: previous.scores[previous.you === 0 ? 1 : 0], duration: 600 });
      void animate(mine.parentElement!, [{ transform: "scale(1.18)" }, { transform: "none" }], { duration: 600, easing: ease.spring });
    }
    if (previous && headline(previous) !== headline(view)) {
      void animate(title, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 480, easing: ease.soft });
    }
    if (view.status === "finished" && view.winner === view.you && !celebrated) {
      celebrated = true;
      setTimeout(() => {
        const box = title.getBoundingClientRect();
        const host = app.root.getBoundingClientRect();
        burst(app.root, box.left - host.left + box.width / 2, box.top - host.top + box.height / 2, ["#ffc531", "#12b886", "#fff", "#f2456b"], 28);
        haptic("right");
      }, 350);
    }
  }

  show(duel, null);
  const unwatch = app.backend.watch(id, async () => {
    const next = await app.backend.getDuel(id);
    if (next.updatedAt === duel.updatedAt && next.action === duel.action) return;
    show(next, duel);
    duel = next;
  });

  return {
    el,
    entered() {
      el.querySelectorAll(".board-row").forEach((row, i) =>
        void animate(row, [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 480, delay: 120 + i * 45, easing: ease.soft }),
      );
      if (query.get("invite") && duel.status === "open") setTimeout(() => inviteSheet(app, duel), 320);
    },
    dispose: unwatch,
  };
}
