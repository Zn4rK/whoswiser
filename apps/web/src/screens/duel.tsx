import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DuelView } from "@whoswiser/shared";
import type { App, Screen } from "../app";
import { avatar, button, iconButton, mark, stage, Sheet, Tally, toast, useEntrance } from "../ui/components";
import { icons } from "../ui/dom";
import { haptic } from "../ui/haptics";
import { animate, burst, ease } from "../ui/motion";
import { copyInvite, shareInvite } from "../ui/share";
import { categoryColor } from "../ui/theme";
import { subjectIcon } from "../ui/subjects";
import { genitive, opponentOf, outcomeText } from "./home";

function Invite({ app, code, close }: { app: App; code: string; close: () => void }) {
  const tiles = useEntrance<HTMLDivElement>(el => el.querySelectorAll(".code-tile").forEach((tile, i) =>
    void animate(tile, [{ transform: "translateY(30px) rotate(-12deg) scale(0.6)", opacity: 0 }, { transform: "none", opacity: 1 }],
      { duration: 420, delay: 120 + i * 55, easing: ease.spring })));
  return <Sheet label="Bjud in en vän" onClose={close}>
    <div className="invite">
      <h2 className="display">Bjud in en vän</h2>
      <p className="muted">Skicka länken, eller låt din vän skriva in koden på startsidan.</p>
      <div ref={tiles} className="code-tiles" aria-label={`Kod ${code}`}>
        {[...code].map((c, i) => <span className="code-tile display" key={i}>{c}</span>)}
      </div>
      {button("Dela länk", () => shareInvite(code, app.user.name), "", icons.share)}
      {button("Kopiera länk", () => copyInvite(code), "quiet", icons.copy)}
      {app.backend.simulated && <p className="demo-note">Demoläge. En simulerad vän går med när du har spelat din rond.</p>}
      <button className="text-btn" type="button" onClick={close}>Klar</button>
    </div>
  </Sheet>;
}

function finalNote(view: DuelView): string {
  if (view.forfeited) return "Duellen avslutades när tiden för turen gick ut.";
  if (view.winner === "draw") return "Lika många rätt och lika snabba.";
  if (view.scores[0] === view.scores[1]) return "Lika många rätt. Den snabbaste vinner.";
  return "Sex ronder spelade.";
}

function headline(view: DuelView) {
  if (view.status === "finished") return outcomeText(view);
  if (view.action === "wait") return view.status === "open" ? "Din rond är spelad" : `${genitive(opponentOf(view)?.name ?? "")} tur`;
  return "Din tur";
}

function Board({ view }: { view: DuelView }) {
  const board = useEntrance<HTMLOListElement>(el => el.querySelectorAll(".board-row").forEach((row, i) =>
    void animate(row, [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 330, delay: 60 + i * 38, easing: ease.soft })));
  const prior = useRef(view);
  useLayoutEffect(() => {
    const before = prior.current;
    prior.current = view;
    if (before === view) return;
    view.rounds.forEach((round, r) => round.questions.forEach((q, i) => {
      for (const side of ["you", "them"] as const) {
        if (!q[side] || before.rounds[r]?.questions[i]?.[side]) continue;
        const el = board.current?.children[r]?.querySelector(`.board-marks--${side}`)?.children[i];
        if (el) void animate(el, [{ transform: "scale(0)" }, { transform: "none" }], { duration: 410, delay: i * 65, easing: ease.spring });
      }
    }));
  }, [board, view]);
  return <ol className="board" ref={board}>
    {Array.from({ length: view.totalRounds }, (_, r) => {
      const round = view.rounds[r];
      const side = (key: "you" | "them") => <span className={`board-marks board-marks--${key}`}>
        {[0, 1, 2].map(i => <Fragment key={i}>{mark(round?.questions[i]?.[key] ?? null)}</Fragment>)}
      </span>;
      return <li key={r} className={`board-row${r === view.round && view.status !== "finished" ? " is-current" : ""}`}>
        {side("you")}
        {round ? <span className="board-category" style={stage(categoryColor(round.category))}>{subjectIcon(round.category)}{round.category}</span>
          : <span className="board-category board-category--empty">Rond {r + 1}</span>}
        {side("them")}
      </li>;
    })}
  </ol>;
}

function DuelActions({ app, view, invite }: { app: App; view: DuelView; invite: () => void }) {
  const them = opponentOf(view);
  const [busy, setBusy] = useState(false);
  async function rematch() {
    setBusy(true);
    try {
      const next = await app.backend.rematch(view.id);
      app.go(`duel/${next.id}`);
    } catch { setBusy(false); toast("Kunde inte skapa en ny duell."); }
  }
  switch (view.action) {
    case "pick": return button("Välj kategori", () => app.go(`pick/${view.id}`));
    case "play": return button(`Spela rond ${view.round + 1}`, () => {
      haptic("tap");
      app.go(`play/${view.id}`, { flood: categoryColor(view.rounds[view.round]!.category) });
    });
    case "done": return <div className="stack">
      {them && <button className="btn" type="button" disabled={busy} onClick={rematch}>Revansch</button>}
      {button("Till startsidan", () => app.go("", { kind: "back" }), "quiet")}
    </div>;
    default: return <div className="stack">
      <p className="waiting">{view.status === "open" ? "Väntar på att din vän går med" : `${them?.name} spelar`}
        <span className="dots"><i/><i/><i/></span></p>
      {view.status === "open" && button("Bjud in en vän", invite, "", icons.share)}
    </div>;
  }
}

function Duel({ app, initial, invite }: { app: App; initial: DuelView; invite: boolean }) {
  const [view, setView] = useState(initial);
  const [sharing, setSharing] = useState(invite);
  const title = useRef<HTMLHeadingElement>(null);
  const won = view.status === "finished" && view.winner === view.you;
  const them = opponentOf(view);
  const text = headline(view);

  useEffect(() => {
    let alive = true;
    const stop = app.backend.watch(initial.id, async () => {
      try {
        const next = await app.backend.getDuel(initial.id);
        if (alive) setView(prev => next.updatedAt < prev.updatedAt || (next.updatedAt === prev.updatedAt && next.action === prev.action) ? prev : next);
      } catch { if (alive) toast("Det gick inte att uppdatera duellen."); }
    });
    return () => { alive = false; stop(); };
  }, [app, initial.id]);
  useLayoutEffect(() => {
    void animate(title.current!, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 340, easing: ease.soft });
  }, [text]);
  useEffect(() => {
    if (!won) return;
    const timer = setTimeout(() => {
      const box = title.current!.getBoundingClientRect();
      const host = app.root.getBoundingClientRect();
      burst(app.root, box.left - host.left + box.width / 2, box.top - host.top + box.height / 2, ["#ffc531", "#12b886", "#fff", "#f2456b"], 28);
      haptic("right");
    }, 350);
    return () => clearTimeout(timer);
  }, [app, won]);

  const other = view.you === 0 ? 1 : 0;
  return <section className="screen duel">
    <header className="topbar">{iconButton(icons.back, "Till startsidan", () => app.go("", { kind: "back" }))}</header>
    <div className="duel-content">
      <div className="versus">
        <div className="versus-player">{avatar(app.user.name, 60)}<span>Du</span></div>
        <div className="versus-score display"><Tally value={view.scores[view.you]} from={initial.scores[view.you]} />
          <i>–</i><Tally value={view.scores[other]} from={initial.scores[other]} /></div>
        <div className="versus-player">{avatar(them?.name ?? null, 60)}<span>{them?.name ?? "Ingen än"}</span></div>
      </div>
      <h1 className={`display duel-headline${view.status === "finished" ? " is-final" : ""}${won ? " is-win" : ""}`} ref={title}>{text}</h1>
      <p className="muted duel-sub">{view.status === "finished" ? finalNote(view) : `Rond ${view.round + 1} av ${view.totalRounds}`}</p>
      <Board view={view}/>
      <div className="duel-action"><DuelActions app={app} view={view} invite={() => setSharing(true)}/></div>
    </div>
    {sharing && view.status === "open" && <Invite app={app} code={view.code} close={() => setSharing(false)}/>}
  </section>;
}

export async function duelScreen(app: App, [id = ""]: string[], query: URLSearchParams): Promise<Screen> {
  const initial = await app.backend.getDuel(id);
  return <Duel key={id} app={app} initial={initial} invite={!!query.get("invite")} />;
}
