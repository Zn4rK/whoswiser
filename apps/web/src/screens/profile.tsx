import { useState } from "react";
import type { CategoryProfile, ProfileView } from "@whoswiser/shared";
import type { App, Screen } from "../app";
import { avatar, button, iconButton, stage, Sheet, Tally, useEntrance } from "../ui/components";
import { icons } from "../ui/dom";
import { animate, ease } from "../ui/motion";
import { categoryColor } from "../ui/theme";
import { subjectIcon } from "../ui/subjects";
import { startPool } from "./pool";

const percentOf = (correct: number, answered: number) => answered ? Math.round(100 * correct / answered) : 0;

function highlight(label: string, category: string | null, profile: ProfileView) {
  const entry = profile.categories.find(c => c.category === category);
  if (!entry) return null;
  return <div className="profile-card" style={stage(categoryColor(entry.category))}>
    <span>{subjectIcon(entry.category)}{label}</span>
    <b className="display">{entry.category}</b>
    <span>Nivå {entry.level}, {percentOf(entry.correct, entry.answered)} % rätt</span>
  </div>;
}

function Details({ app, entry, close }: { app: App; entry: CategoryProfile; close: () => void }) {
  const { category, answered, correct, level, percentile } = entry;
  return <Sheet label={category} onClose={close}>
    <div className="category-sheet" style={stage(categoryColor(category))}>
      <span className="board-category">{subjectIcon(category)}{answered ? `Nivå ${level}` : "Nytt för dig"}</span>
      <h2 className="display">{category}</h2>
      <p className="muted">{answered
        ? `${correct} av ${answered} rätt.${percentile === null ? "" : ` Bättre än ${percentile} % av spelarna.`} Ett set till flyttar nivån.`
        : "Du har inte svarat på något här än. Tio frågor räcker för en första nivå."}</p>
      {button(`Spela ${category}`, () => { close(); startPool(app, category); })}
      <button className="text-btn" type="button" onClick={close}>Stäng</button>
    </div>
  </Sheet>;
}

function Skill({ entry, open }: { entry: CategoryProfile; open: () => void }) {
  const { category, answered, correct, level, percentile, skill } = entry;
  return <li>
    <button className={answered ? "skill-row" : "skill-row is-unplayed"} type="button" onClick={open} style={stage(categoryColor(category))}>
      <span className="skill-head">
        <b>{subjectIcon(category)}{category}</b>
        {answered ? <span className="skill-level display">Nivå {level}</span> : <span className="muted">Inte spelat än</span>}
      </span>
      {answered ? <>
        <span className="skill-track" role="img" aria-label={`Nivå ${level} av 10`}>
          <i style={{ width: Math.max(4, Math.round(skill * 100)) + "%" }}/>
        </span>
        <span className="skill-foot muted">
          <span>{correct} av {answered} rätt ({percentOf(correct, answered)} %)</span>
          {percentile !== null && <span>Bättre än {percentile} % av spelarna</span>}
        </span>
      </> : <span className="skill-track"/>}
    </button>
  </li>;
}

function Profile({ app, profile }: { app: App; profile: ProfileView }) {
  const [detail, setDetail] = useState<CategoryProfile | null>(null);
  const back = () => app.go("", { kind: "back" });
  const { local, global } = profile.scopes;
  const strongest = highlight("Starkast", profile.strongest, profile);
  const weakest = highlight("Svagast", profile.weakest, profile);
  const root = useEntrance(el => {
    el.querySelectorAll(".profile-card").forEach((card, i) =>
      void animate(card, [{ transform: `translateY(14px) rotate(${i ? 3 : -3}deg) scale(0.94)` }, { transform: "none" }], { duration: 460, delay: i * 70, easing: ease.spring }));
    el.querySelectorAll(".skill-row").forEach((row, i) => {
      const delay = 110 + Math.min(i, 10) * 25;
      void animate(row, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 340, delay, easing: ease.soft });
      const bar = row.querySelector(".skill-track i");
      if (bar) void animate(bar, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 620, delay, easing: ease.spring });
    });
  });
  return <section className="screen profile" ref={root}>
    <header className="topbar">{iconButton(icons.back, "Till startsidan", back)}</header>
    <div className="profile-head">
      {avatar(profile.name, 68)}
      <div><h1 className="display">{profile.name}</h1><p className="muted">{profile.answered} besvarade frågor</p></div>
    </div>
    {profile.answered ? <>
      <p className="display profile-accuracy"><Tally value={percentOf(profile.correct, profile.answered)} duration={900}/><span> % rätt</span></p>
      {strongest || weakest
        ? <div className="profile-cards">{strongest}{weakest}</div>
        : <p className="muted profile-hint">Svara på tre frågor i ett ämne, så rankas det här.</p>}
      {local.answered > 0 && global.answered > 0 && <p className="profile-scopes">
        <span><b>{percentOf(local.correct, local.answered)} %</b> rätt på svenskt och nordiskt</span>
        <span><b>{percentOf(global.correct, global.answered)} %</b> rätt på resten av världen</span>
      </p>}
      <section className="panel">
        <h2>Ämne för ämne</h2>
        <p className="muted panel-sub">Tryck på ett ämne för att spela det.</p>
        <ol className="skill-rows">{profile.categories.map(entry =>
          <Skill key={entry.category} entry={entry} open={() => setDetail(entry)}/>)}</ol>
      </section>
      {profile.simulated && <p className="demo-note">Demoläge. Jämförelsen med andra spelare är simulerad.</p>}
    </> : <>
      <p className="profile-empty muted">Här ser du hur du klarar dig ämne för ämne. Spela en rond eller ett set, så fylls profilen på.</p>
      <div className="duel-action">{button("Till startsidan", back)}</div>
    </>}
    {detail && <Details app={app} entry={detail} close={() => setDetail(null)}/>}
  </section>;
}

export async function profileScreen(app: App): Promise<Screen> {
  return <Profile app={app} profile={await app.backend.profile()}/>;
}
