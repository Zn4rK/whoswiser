import type { PoolResult, PoolOverview, PoolNext, ProfileView } from "@whoswiser/shared";
import type { App, Screen } from "../app";
import { button, iconButton, mark, stage, Tally, useEntrance } from "../ui/components";
import { icons } from "../ui/dom";
import { haptic } from "../ui/haptics";
import { animate, ease } from "../ui/motion";
import { categoryColor } from "../ui/theme";
import { subjectIcon } from "../ui/subjects";
import { playScreen } from "./play";

export const MIXED_COLOR = "#342a78";
export const MIXED_NAME = "Blandat";

/** Route into a category's next set; without a category, the mixed sets. */
export const poolPlayPath = (category: string | null) => (category ? `pool/play?category=${encodeURIComponent(category)}` : "pool/play");
export const startPool = (app: App, category: string | null) => (haptic("tap"), app.go(poolPlayPath(category), { flood: category ? categoryColor(category) : MIXED_COLOR }));

/** Only the first screenful arrives one by one; with two dozen tiles the rest would keep the player waiting. */
const stagger = (i: number) => Math.min(i, 8);

const setsLeft = (left: number) => (left === 0 ? "Alla set körda" : left === 1 ? "1 set kvar" : `${left} set kvar`);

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

export async function poolPickerScreen(app: App): Promise<Screen> {
  const [overview, profile] = await Promise.all([app.backend.poolOverview(), app.backend.profile()]);
  return <PoolPicker app={app} overview={overview} profile={profile} />;
}

function PoolPicker({ app, overview, profile }: { app: App; overview: PoolOverview; profile: ProfileView }) {
  const { mixed, categories } = overview;
  const remaining = mixed.setsTotal - mixed.setsPlayed;
  const root = useEntrance(el => {
    el.querySelectorAll(".pool-mixed,.pool-tile").forEach((tile, i) =>
      void animate(tile, [{ opacity: 0, transform: `translateY(12px) scale(0.97) rotate(${i % 2 ? 2 : -2}deg)` }, { opacity: 1, transform: "none" }],
        { duration: 225, delay: stagger(i) * 18, easing: ease.spring }));
    el.querySelectorAll(".pool-tile-skill i").forEach((bar, i) =>
      void animate(bar, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 280, delay: 80 + stagger(i) * 18, easing: ease.spring }));
  });

  return <section className="screen pool-picker" ref={root}>
    <header className="topbar">{iconButton(icons.back, "Till startsidan", () => app.go("", { kind: "back" }))}</header>
    <h1 className="display pick-title">Mot alla</h1>
    <p className="muted">Tio frågor per set. Alla som kör samma set rankas mot varandra.</p>
    <button className={remaining ? "pool-mixed" : "pool-mixed is-done"} type="button" onClick={() => startPool(app, null)}>
      <b className="display">{MIXED_NAME}</b>
      <span>{remaining ? `Alla ämnen om vartannat. Set ${mixed.setsPlayed + 1} av ${mixed.setsTotal}.` : "Du har kört alla blandade set. Fler är på väg."}</span>
      {subjectIcon(MIXED_NAME)}
    </button>
    <h2 className="pool-heading">Eller välj ett ämne</h2>
    <div className="pool-tiles">{categories.map(shelf => {
      const { category } = shelf;
      const left = shelf.setsTotal - shelf.setsPlayed;
      const mine = profile.categories.find(c => c.category === category);
      const skill = mine?.answered ? Math.max(6, Math.round(mine.skill * 100)) : 0;
      return <button key={category} type="button" className={left ? "pool-tile" : "pool-tile is-done"}
        style={stage(categoryColor(category))} onClick={() => startPool(app, category)}>
        {subjectIcon(category)}<b className="display">{category}</b>
        <span>{mine?.answered ? `Nivå ${mine.level}, ${Math.round(100 * mine.correct / mine.answered)} % rätt` : "Nytt för dig"}</span>
        <span className="pool-tile-left">{setsLeft(left)}</span>
        <span className="pool-tile-skill" aria-hidden="true"><i style={{ width: skill + "%" }} /></span>
      </button>;
    })}</div>
  </section>;
}

function finishedScreen(app: App, category: string | null): Screen {
  const name = category ?? MIXED_NAME;
  return <section className="screen pool-empty" style={stage(category ? categoryColor(category) : MIXED_COLOR)}>
    <span className="board-category">{subjectIcon(name)}{name}</span>
    <h1 className="display">{category ? `Du har kört alla set i ${category}.` : "Du har kört alla blandade set."}</h1>
    <p className="muted">Fler frågor kommer. Under tiden finns det mer att spela.</p>
    <div className="duel-action stack">
      {category && button("Kör Blandat", () => startPool(app, null))}
      {button(category ? "Välj ett annat ämne" : "Välj ett ämne", () => app.go("pool", { kind: "back" }), category ? "quiet" : "")}
    </div>
  </section>;
}

function Histogram({ result }: { result: PoolResult }) {
  const peak = Math.max(...result.distribution, 1);
  return <div className="histo">{result.distribution.map((players, score) => {
    const mine = score === result.score;
    return <div key={score} className={mine ? "histo-col is-mine" : "histo-col"} role="img"
      aria-label={`${score} rätt: ${players} spelare${mine ? ", här är du" : ""}`}>
      <span className="histo-track">
        <span className="histo-stack" style={{ height: Math.max(2, players / peak * 100) + "%" }}>
          {mine && <b className="histo-flag">Du</b>}<i/>
        </span>
      </span>
      <span className="histo-label">{score}</span>
    </div>;
  })}</div>;
}

export async function poolResultScreen(app: App, [setId = ""]: string[]): Promise<Screen> {
  const result = await app.backend.poolResult(setId);
  const next = await app.backend.poolNext(result.category ?? undefined);
  return <Standings app={app} result={result} next={next}/>;
}

function Standings({ app, result, next }: { app: App; result: PoolResult; next: PoolNext }) {
  const name = result.category ?? MIXED_NAME;
  const root = useEntrance(el => {
    el.querySelectorAll(".histo-stack i").forEach((bar, i) =>
      void animate(bar, [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 630, delay: 250 + i * 40, easing: ease.spring }));
    const flag = el.querySelector(".histo-flag");
    if (flag) void animate(flag, [{ opacity: 0, transform: "translate(-50%, 14px) scale(0.5)" }, { opacity: 1, transform: "translate(-50%, 0) scale(1)" }], { duration: 420, delay: 830, easing: ease.spring });
    el.querySelectorAll(".share-bar i").forEach((bar, i) =>
      void animate(bar, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 530, delay: 300 + i * 45, easing: ease.glide }));
  });
  return <section ref={root} className="screen pool-result" style={stage(result.category ? categoryColor(result.category) : MIXED_COLOR)}>
    <p className="summary-kicker"><span className="board-category">{subjectIcon(name)}{name}</span>Mot alla, set {result.number} av {next.setsTotal}</p>
    <h1 className="display pool-score"><Tally value={result.score} duration={500 + result.score * 110}/><span> av {result.questions.length}</span></h1>
    <p className="pool-standing">{standing(result)}</p>
    <section className="panel"><h2>Så gick det för alla</h2><Histogram result={result}/><p className="histo-axis muted">Antal rätt</p></section>
    <section className="panel">
      <h2>Fråga för fråga</h2>
      <p className="muted panel-sub">Andel av setets spelare som svarade rätt.</p>
      <ol className="share-rows">{result.questions.map((q, i) => <li className="share-row" key={i}>
        {mark(q.you)}
        <span className="share-text"><b>{q.topic}</b><span className="muted">{q.correctAnswer}</span></span>
        <span className="share-value">{percent(q.correctShare)}</span>
        <span className="share-bar"><i style={{ width: Math.round(q.correctShare * 100) + "%" }}/></span>
      </li>)}</ol>
    </section>
    {result.simulated && <p className="demo-note">Demoläge. De andra spelarna är simulerade.</p>}
    <div className="pool-actions">
      {next.ticket ? button(result.category ? `Nästa set i ${result.category}` : "Nästa set", () => startPool(app, result.category))
        : <p className="pool-done">Du har kört alla set. Fler frågor kommer.</p>}
      {button("Byt ämne", () => app.go("pool", { kind: "back" }), next.ticket ? "quiet" : "")}
      <button type="button" className="text-btn" onClick={() => app.go("", { kind: "back" })}>Till startsidan</button>
    </div>
  </section>;
}
