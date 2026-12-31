import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import type { MapPoint, RoomView } from "@whoswiser/shared";
import { useLocale } from "../locale";
import { arrowOutIcon, checkIcon, lockIcon, stopwatchIcon, svg } from "../ui/dom";

type MapView = NonNullable<RoomView["map"]>;
type Round = { room: RoomView; map: MapView; tv: boolean };
const pinIcon = svg(<><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/></>);

// Keep Leaflet out of ordinary quizzes. Warm the chunk in the lobby so the
// player can spend the full answer window placing their pin.
const loadMap = () => import("../quiz-map");
const QuizMap = lazy(() => loadMap().then(({ QuizMap }) => ({ default: QuizMap })));

export function MapNotice() {
  const { t } = useLocale();
  useEffect(() => { void loadMap().catch(() => {}); }, []);
  return <div className="sofa-map-notice" role="status">{pinIcon}
    {t("Kartfrågor är på.", "Map questions are on.")}
  </div>;
}

function MapResults({ room, map, tv }: Round) {
  const { t, time } = useLocale();
  // The server sends these in the same order as the numbered markers. Keep
  // unanswered seats on the list, but never assign them a marker or a rank.
  const guesses = map.guesses ?? [];
  const missed = room.players.filter(player => player.choice === null);
  const places = [...guesses, ...missed];
  const perPage = 3;
  const pages = tv ? Math.ceil(places.length / perPage) : 1;
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (pages <= 1) return;
    const timer = window.setInterval(() => setPage(current => (current + 1) % pages), 3500);
    return () => clearInterval(timer);
  }, [pages]);
  const first = pages > 1 ? page % pages * perPage : 0;
  const shown = tv ? places.slice(first, first + perPage) : places;
  const explanation = room.details?.explanation?.trim();
  const source = room.details?.source;
  const elapsed = room.yourElapsedMs;
  return <div className="sofa-map-results">
    <div className="sofa-map-place" role="status">
      <h2>{pinIcon}{map.target?.name}</h2>
      {explanation && <p>{explanation}</p>}
    </div>
    <div className="sofa-map-caption">
      <strong>{t("Närmast först", "Closest first")}</strong>
      {pages > 1 && <span>{first + 1}–{first + shown.length}{t(" av ", " of ")}{places.length}</span>}
    </div>
    <ol aria-label={t("Närmast först", "Closest first")} className="sofa-map-ranks"
      style={pages > 1 ? { gridTemplateRows: `repeat(${perPage}, 1fr)` } : undefined}>
      {shown.map((player, offset) => {
        const own = player.name === room.you;
        const guess = "km" in player ? player : null;
        const rank = first + offset + 1;
        return <li key={player.name} className="sofa-map-rank" data-self={own}>
          <b>{guess ? rank : "–"}</b>
          <span className="sofa-map-name" dir="auto" title={player.name}>{player.name}</span>
          {own && <small>{t("Du", "You")}</small>}
          {guess ? <>
            <strong>{time.format(guess.km)} km</strong>
            {guess.correct ? <span className="sofa-map-point">+1</span>
              : own && <span className="sofa-map-miss">{t("0 p", "0 pts")}</span>}
          </> : <span>{t("Inget svar", "No answer")}</span>}
        </li>;
      })}
    </ol>
    {!tv && <div className="sofa-map-meta">
      {elapsed !== undefined && <span>{stopwatchIcon}{t("Din svarstid", "Your time")} · {time.format(elapsed / 1000)} s</span>}
      {source?.url.startsWith("https://") && <a href={source.url} target="_blank" rel="noopener noreferrer">
        {t("Källa", "Source")} · {source.title}{arrowOutIcon}
      </a>}
    </div>}
  </div>;
}

export function MapRound({ room, map, tv, intro, pending, expired, canGuess, onLock, children }: Round & {
  intro: boolean; pending: boolean; expired: boolean; canGuess: boolean; onLock: (pin: MapPoint) => void;
  children?: ReactNode;
}) {
  const { t, language } = useLocale();
  // Stage is keyed by game and question. Roster updates and reconnects keep
  // the draft, while only a confirmed pin can appear during the reveal.
  const [draft, setDraft] = useState<MapPoint>();
  const reveal = room.phase === "reveal";
  const locked = !!map.pin;
  const status = locked ? t("Svar låst", "Answer locked")
    : expired ? t("Tiden är ute", "Time’s up")
    : pending ? t("Skickar svar …", "Sending answer…")
    : t("Lås svar", "Lock answer");

  return <div className="sofa-map-body" aria-hidden={intro}>
    <div className="sofa-map-canvas">
      <Suspense fallback={<span role="status">{t("Laddar karta …", "Loading map…")}</span>}>
        <QuizMap region={map.region} pin={tv ? undefined : map.pin ?? (reveal ? undefined : draft)}
          target={reveal ? map.target : undefined} guesses={reveal ? map.guesses : undefined}
          interactive={canGuess} onPin={setDraft} language={language}/>
      </Suspense>
    </div>
    {reveal ? <MapResults room={room} map={map} tv={tv}/> :
      <div className="sofa-map-play">
        <div className="sofa-map-caption">
          {!tv && canGuess && <strong>{draft ? t("Tryck igen för att flytta.", "Tap again to move the pin.")
            : t("Sätt en nål på kartan.", "Tap the map to drop a pin.")}</strong>}
          <span role="status">{room.answered}{t(" av ", " of ")}{room.players.length}{t(" har svarat", " answered")}</span>
        </div>
        {tv ? <><progress max={room.players.length || 1} value={room.answered} aria-label={t("Svar", "Answers")}/>{children}</> :
          <button type="button" className="sofa-cta" disabled={!canGuess || !draft} aria-live="polite"
            data-locked={locked} onClick={() => { if (draft && canGuess) onLock(draft); }}>
            {locked ? checkIcon : lockIcon}{status}
          </button>}
      </div>}
  </div>;
}
