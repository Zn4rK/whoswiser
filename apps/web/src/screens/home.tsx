import { useEffect, useRef, useState } from "react";
import { CODE_LENGTH, RoomCodeSchema, type DuelView, type PoolNext, type ProfileView } from "@whoswiser/shared";
import type { App, Screen } from "../app";
import { avatar, useEntrance } from "../ui/components";
import { icons, svg } from "../ui/dom";
import { haptic } from "../ui/haptics";
import { animate, ease } from "../ui/motion";
import { toast } from "../ui/components";
import { mascot, wordmark } from "../ui/brand";
import { subjectIcon } from "../ui/subjects";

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

function DuelGroup({ app, title, duels }: { app: App; title: string; duels: DuelView[] }) {
  if (!duels.length) return null;
  return <section className="duel-group"><h2>{title}</h2>{duels.map(duel => {
    const them = opponentOf(duel);
    const detail = duel.status === "finished" ? outcomeText(duel)
      : duel.status === "open" && duel.action === "wait" ? "Ingen har gått med än"
      : `Rond ${duel.round + 1} av ${duel.totalRounds}`;
    return <button key={duel.id} type="button" className="duel-row" onClick={() => app.go(`duel/${duel.id}`)}>
      {avatar(them?.name ?? null)}
      <span className="duel-row-text"><b>{them?.name ?? "Väntar på en vän"}</b><span className="muted">{detail}</span></span>
      <span className="duel-row-score display">{scoreLine(duel)}</span>
      {(duel.action === "pick" || duel.action === "play") && <span className="pill">Spela</span>}
    </button>;
  })}</section>;
}

interface Overview { duels: DuelView[]; pool: PoolNext; profile: ProfileView }

async function load(app: App): Promise<Overview> {
  const [duels, pool, profile] = await Promise.all([app.backend.listDuels(), app.backend.poolNext(), app.backend.profile()]);
  return { duels, pool, profile };
}

function Home({ app, initial }: { app: App; initial: Overview }) {
  const [{ duels, pool, profile }, setData] = useState(initial);
  const [creating, setCreating] = useState(false);
  const code = useRef<HTMLInputElement>(null);
  const root = useEntrance(el => {
    el.querySelectorAll(".tile").forEach((tile, i) =>
      void animate(tile, [{ transform: "translateY(26px) scale(0.96)", opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: 420, delay: 30 + i * 55, easing: ease.spring }));
  });

  useEffect(() => {
    let request = 0;
    const stop = app.backend.watch(null, async () => {
      const id = ++request;
      try {
        const data = await load(app);
        if (id === request) setData(data);
      } catch { if (id === request) toast("Kunde inte uppdatera dina dueller."); }
    });
    return () => { request++; stop(); };
  }, [app]);

  async function challenge() {
    if (creating) return;
    setCreating(true);
    haptic("tap");
    try {
      const duel = await app.backend.createDuel();
      if (root.current) app.go(`duel/${duel.id}?invite=1`);
    } catch {
      setCreating(false);
      toast("Kunde inte starta duellen. Försök igen.");
    }
  }

  async function join() {
    const field = code.current!;
    const value = field.value.trim();
    if (!value) return field.focus();
    const room = RoomCodeSchema.safeParse(value);
    if (!app.backend.simulated && room.success) return location.assign("/play/" + room.data);
    try {
      await app.backend.peekInvite(value);
      if (root.current) app.go(`j/${value.toUpperCase()}`);
    } catch {
      toast("Den koden finns inte");
      void animate(field, { transform: ["translateX(0)", "translateX(-8px)", "translateX(7px)", "translateX(-4px)", "translateX(0)"] }, { duration: 360 });
    }
  }

  const active = duels.filter(d => d.status !== "finished");
  const ticket = pool.ticket;
  return <section ref={root} className="screen home">
    <header className="topbar">{wordmark()}</header>
    <div className="tiles">
      <button type="button" className="tile tile--sun" disabled={creating} onClick={challenge}>
        {mascot()}<b className="display">Utmana en vän</b><span>Sex ronder. Flest rätt vinner.</span>
        <span className="tile-action">Ny duell{svg(icons.forward)}</span>
      </button>
      <button type="button" className="tile tile--pool" onClick={() => { haptic("tap"); app.go("pool"); }}>
        {subjectIcon("Kungligheter och makthavare")}<b className="display">Mot alla</b>
        <span>{ticket && ticket.answered > 0 ? `${ticket.answered} av ${ticket.questionCount} klara` : "10 frågor"}</span>
      </button>
      {!app.backend.simulated && <button type="button" className="tile tile--room" onClick={() => location.assign("/host")}>
        {subjectIcon("Tv-serier")}<b className="display">Soffquiz</b><span>Spela på tv</span>
      </button>}
    </div>
    <button className="profile-strip" type="button" onClick={() => app.go("profile")}>
      {avatar(app.user.name, 46)}
      <span className="duel-row-text"><b>Din profil</b><span className="muted">
        {profile.answered === 0 ? `${app.user.name}, se hur du står dig ämne för ämne`
          : `${profile.answered} svar, ${Math.round(100 * profile.correct / profile.answered)} % rätt${profile.strongest ? ". Starkast i " + profile.strongest : ""}`}
      </span></span>
      {svg(icons.forward)}
    </button>
    <form className="code-row" onSubmit={e => { e.preventDefault(); void join(); }}>
      <label htmlFor="invite">Har du en kod?</label>
      <input id="invite" className="field field--code" ref={code} maxLength={app.backend.simulated ? CODE_LENGTH : 6}
        placeholder="Kod" autoCapitalize="characters" autoComplete="off" aria-label="Inbjudningskod" enterKeyHint="go" />
      <button className="btn btn--quiet btn--small" type="submit">Gå med</button>
    </form>
    <div className="duel-lists">
      <DuelGroup app={app} title="Din tur" duels={active.filter(d => d.action !== "wait")}/>
      <DuelGroup app={app} title="Deras tur" duels={active.filter(d => d.action === "wait")}/>
      <DuelGroup app={app} title="Avslutade" duels={duels.filter(d => d.status === "finished").slice(0, 8)}/>
      {!duels.length && <p className="empty muted">Inga dueller än. Utmana en vän, så hamnar duellen här.</p>}
    </div>
    {app.backend.simulated && <p className="demo-note">Demoläge. Allt sparas i den här webbläsaren och motståndarna är simulerade.</p>}
  </section>;
}

export async function homeScreen(app: App): Promise<Screen> {
  return <Home app={app} initial={await load(app)} />;
}
