import { useState } from "react";
import type { DuelView, ProfileView } from "@whoswiser/shared";
import type { App, Nav, Screen } from "../app";
import { avatar, button, iconButton, mark, stage, Tally, toast, useEntrance } from "../ui/components";
import { icons } from "../ui/dom";
import { haptic } from "../ui/haptics";
import { animate, ease } from "../ui/motion";
import { categoryColor } from "../ui/theme";
import { subjectIcon } from "../ui/subjects";
import { genitive, opponentOf } from "./home";
import { playScreen } from "./play";

/** A duel round: three questions on the category's stage. */
export async function duelPlayScreen(app: App, [id = ""]: string[], _: URLSearchParams, nav: Nav): Promise<Screen> {
  const duel = nav.duel?.id === id ? nav.duel : await app.backend.getDuel(id);
  if (duel.action !== "play") return (app.go(duel.action === "pick" ? `pick/${id}` : `duel/${id}`, { kind: "none" }), <></>);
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

export async function pickScreen(app: App, [id = ""]: string[]): Promise<Screen> {
  const [duel, profile] = await Promise.all([app.backend.getDuel(id), app.backend.profile()]);
  if (duel.action !== "pick") { app.go(`duel/${id}`, { kind: "none" }); return <></>; }
  return <Pick app={app} duel={duel} profile={profile}/>;
}

function Pick({ app, duel, profile }: { app: App; duel: DuelView; profile: ProfileView }) {
  const [busy, setBusy] = useState(false);
  const el = useEntrance(root => root.querySelectorAll(".category-card").forEach((card, i) =>
    void animate(card, [{ opacity: 0, transform: `translateX(${i % 2 ? 24 : -24}px)` }, { opacity: 1, transform: "none" }],
      { duration: 230, delay: i * 35, easing: ease.spring })));
  async function pick(category: string) {
    if (busy) return;
    setBusy(true);
    haptic("tap");
    try {
      const picked = await app.backend.pickCategory(duel.id, category);
      if (el.current) app.go(`play/${duel.id}`, { flood: categoryColor(category), duel: picked });
    } catch {
      setBusy(false);
      if (el.current) toast("Det gick inte att välja kategori. Försök igen.");
    }
  }
  return <section className="screen pick" ref={el}>
    <header className="topbar">{iconButton(icons.back, "Tillbaka", () => app.go(`duel/${duel.id}`, { kind: "back" }))}</header>
    <p className="muted">Rond {duel.round + 1} av {duel.totalRounds}</p>
    <h1 className="display pick-title">Välj kategori</h1>
    <p className="muted">{opponentOf(duel)?.name ?? "Din vän"} får samma tre frågor.</p>
    <div className="category-cards">
      {duel.categoryChoices.map(category => {
        const mine = profile.categories.find(c => c.category === category);
        return <button type="button" className="category-card" key={category} style={stage(categoryColor(category))}
          disabled={busy} onClick={() => pick(category)}>
          {subjectIcon(category)}
          <b className="display">{category}</b>
          <span>{mine?.answered ? `Du har ${Math.round(100 * mine.correct / mine.answered)} % rätt på ${mine.answered} frågor` : "Nytt för dig"}</span>
        </button>;
      })}
    </div>
  </section>;
}

export async function summaryScreen(app: App, [id = "", roundArg = "0"]: string[]): Promise<Screen> {
  const duel = await app.backend.getDuel(id);
  const index = Number(roundArg);
  if (!duel.rounds[index]) { app.go(`duel/${id}`, { kind: "none" }); return <></>; }
  return <Summary app={app} duel={duel} index={index} />;
}

function Summary({ app, duel, index }: { app: App; duel: DuelView; index: number }) {
  const round = duel.rounds[index]!;
  const them = opponentOf(duel);
  const theyPlayed = round.questions.some(q => q.them !== null);
  const right = round.questions.filter(q => q.you === "right").length;
  const rows = useEntrance<HTMLOListElement>(el => el.querySelectorAll("li").forEach((row, i) =>
    void animate(row, [{ opacity: 0, transform: "translateX(-24px)" }, { opacity: 1, transform: "none" }],
      { duration: 470, delay: 120 + i * 110, easing: ease.spring })));

  const next = duel.action === "pick"
    ? button("Välj nästa kategori", () => app.go(`pick/${duel.id}`))
    : duel.action === "play"
      ? button(`Spela rond ${duel.round + 1}`, () => app.go(`play/${duel.id}`, { flood: categoryColor(duel.rounds[duel.round]!.category) }))
      : button(duel.action === "done" ? "Se resultatet" : "Till duellen", () => app.go(`duel/${duel.id}`));
  return <section className="screen summary" style={stage(categoryColor(round.category))}>
    <p className="summary-kicker"><span className="board-category">{subjectIcon(round.category)}{round.category}</span>Rond {index + 1} av {duel.totalRounds}</p>
    <h1 className="display summary-tally"><Tally value={right} duration={500 + right * 200}/><span> av {round.questions.length} rätt</span></h1>
    <ol className="summary-rows" ref={rows}>
      {round.questions.map((q, i) => <li className="summary-row" key={i}>
        {mark(q.you)}<span className="summary-topic">{q.topic ?? "Fråga"}</span>
        {theyPlayed && <span className="summary-them">{avatar(them?.name ?? null, 26)}{mark(q.them)}</span>}
      </li>)}
    </ol>
    <p className="muted summary-note">{duel.action === "wait"
      ? them ? `Nu är det ${genitive(them.name)} tur. ${theyPlayed ? "" : "Du ser svaren när ronden är spelad."}`
        : "Bjud in en vän, så spelar hen samma frågor."
      : duel.action === "done" ? "Det var sista ronden." : theyPlayed ? "Din tur att välja kategori." : ""}</p>
    <div className="duel-action">{next}</div>
  </section>;
}
