import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LANGUAGES, RoomCodeSchema, SITE_ORIGIN, type MapPoint, type RoomView } from "@whoswiser/shared";
import { useLocale, type Localize } from "../locale";
import type { Preference } from "./language";
import { invitationQR } from "./qr";
import { wordmark } from "../ui/brand";
import { arrow, FeatureHeading, phoneIcon } from "../ui/playroom";
import { Owl, Piece } from "../ui/owl";
import { arrowOutIcon, checkIcon, crossIcon, lockIcon, stopwatchIcon, svg } from "../ui/dom";
import { subjectIcon } from "../ui/subjects";
import { SubjectModel } from "../ui/topic-art";
import { QuizSummary, VoteSummary } from "./ballot";
import { MapNotice, MapRound } from "./map-round";
import { playTopicIntro, questionPhase, remainingTime } from "./topic-motion";
import { playerVerdict, playPoint } from "./feedback";
import couch from "../../../../brand/play-sofa.webp";
import trophy from "../../../../brand/play-trophy.webp";

const playersIcon = <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
  <circle cx="9" cy="8" r="4"/><circle cx="18" cy="9" r="3"/>
  <path d="M1 20a8 7 0 0 1 16 0H1Zm17.5 0c0-2.25-1.08-4.36-2.86-5.86C19.54 12.7 23 15.65 23 20Z"/>
</svg>;

const Title = () => <h1 className="sofa-title">{wordmark()}<small>{useLocale().t("Soffquiz", "Couch Quiz")}</small></h1>;
export const Intro = ({ children, tv, code, lobby, ticket }: {
  children: ReactNode; tv?: boolean; code?: string; lobby?: boolean; ticket?: boolean;
}) => {
  const { t } = useLocale();
  return <section className={lobby ? "sofa-intro sofa-welcome" : "sofa-intro"}>
    {tv ? <><Owl/><Title/></> : <>
      {wordmark()}
      <FeatureHeading mode="sofa" title={t("Soffquiz", "Couch Quiz")} detail={code ? t("Rum ", "Room ") + code : undefined}
        symbol={lobby ? "friends" : ticket ? "code" : undefined}/>
    </>}
    <div className="sofa-card">{children}</div>
  </section>;
};

/** Only the public room code crosses into the app. A browser seat stays in this browser. */
export function OpenRoomInApp({ code }: { code: string }) {
  const { t } = useLocale();
  const room = RoomCodeSchema.safeParse(code);
  if (location.origin !== SITE_ORIGIN || !room.success) return null;
  return <a className="sofa-open-app" href={"whoswiser://play/" + room.data}>
    {phoneIcon}{t("Öppna i appen", "Open in app")}{arrowOutIcon}
  </a>;
}

export function Entry({ label, submit, send, code = false, pending = false, children }: {
  label: string; submit: string; send: (text: string) => void; code?: boolean; pending?: boolean; children?: ReactNode;
}) {
  const { t } = useLocale();
  const [value, setValue] = useState("");
  return <form className="sofa-form" aria-busy={pending} onSubmit={event => {
    event.preventDefault();
    if (!pending && value.trim()) send(value.trim());
  }}>
    <label htmlFor="entry">{label}</label>
    <input id="entry" type="text" required disabled={pending} maxLength={code ? 6 : 16} autoComplete={code ? "off" : "nickname"}
      autoCapitalize={code ? "characters" : "words"} spellCheck={false} enterKeyHint="go"
      placeholder={code ? t("Sex tecken", "Six characters") : t("Ditt namn", "Your name")} value={value}
      onChange={event => setValue(code ? event.target.value.toUpperCase().replace(/\s/g, "") : event.target.value)} />
    {children}
    <button className="sofa-cta" disabled={pending || !value.trim()}>{pending ? t("Ansluter …", "Connecting…") : <>{submit}{arrow}</>}</button>
  </form>;
}

/** A guest can read the questions in another language than the TV. Both get the same question and option order. */
export function LanguageChoice({ value, onChange, disabled }: {
  value: Preference; onChange: (language: Preference) => void; disabled?: boolean;
}) {
  const { t } = useLocale();
  return <label className="sofa-language">{t("Språk", "Language")}
    <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value as Preference)}>
      <option value="">{t("Som på tv:n", "Same as TV")}</option>
      {LANGUAGES.map(({ id, name }) => <option key={id} value={id} lang={id}>{name}</option>)}
    </select>
  </label>;
}

// Keep the same colour when the scoreboard changes order, including a reconnect.
// The native clients use the same five colours and UTF-16 code units.
function playerColor(name: string) {
  const palette = ["mint", "lilac", "pink", "gold", "apricot"];
  let index = 0;
  for (let i = 0; i < name.length; i++) index = (index * 3 + name.charCodeAt(i)) % palette.length;
  return { backgroundColor: "var(--colors-" + palette[index] + ")" };
}

// All TV name lists page by measured rows, never by a fixed number of players.
// Only translate the inner track so neither the QR code nor the answers move.
function usePagedRow(tv: boolean, count: number) {
  const track = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const list = track.current;
    if (!tv || !list || count < 2) return;
    let timer: number | undefined;
    const measure = () => {
      clearInterval(timer);
      list.style.transform = "";
      const rows = [...new Set(Array.from(list.children, pill => (pill as HTMLElement).offsetTop))];
      if (rows.length < 2) return;
      let page = 0;
      timer = window.setInterval(() => {
        page = (page + 1) % rows.length;
        list.style.transform = `translateY(-${rows[page]}px)`;
      }, 2600);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => { observer.disconnect(); clearInterval(timer); list.style.transform = ""; };
  }, [tv, count]);
  return track;
}

function Players({ room, tv, scores = false }: { room: RoomView; tv: boolean; scores?: boolean }) {
  const { t } = useLocale();
  const track = usePagedRow(tv, room.players.length);
  if (!room.players.length) return null;
  return <div className="sofa-player-window" role="group" aria-label={scores ? t("Poängställning", "Scores") : t("Spelare", "Players")}>
    <span className="sofa-guests" ref={track}>
      {room.players.map(({ name, score }) => scores ?
        <span key={name} style={name === room.you ? undefined : playerColor(name)} data-self={name === room.you}>
          <span className="score-name">{name}{name === room.you && t(" (du)", " (you)")}</span>
          <b key={score}>{score}<span className="sofa-sr-only">{t(" poäng", score === 1 ? " point" : " points")}</span></b>
        </span> :
        <span className="arriving" style={playerColor(name)} key={name}>{name}</span>)}
    </span>
  </div>;
}

export function Lobby({ room }: { room: RoomView }) {
  const { t } = useLocale();
  const url = location.origin + "/play/" + room.code;
  const image = useMemo(() => invitationQR(url), [url]);
  const { players, voting } = room;
  return <section className="sofa-lobby">
    <div className="sofa-party"><Owl /><Title />
      <div className="sofa-roster">
        <p><Piece src={couch} clip="sofa" delay={2000}/>{players.length ? players.length + t(" i soffan", " on the couch") : t("Vem tar första platsen?", "Who’s joining first?")}</p>
        <Players room={room} tv/>
        {room.maps && <MapNotice/>}
        {room.quiz && <QuizSummary quiz={room.quiz} total={room.total}/>}
        {voting && <VoteSummary voting={voting} total={room.total} />}
      </div>
    </div>
    <div className="sofa-invite">
      <h2>{voting ? t("Skanna för att spela och rösta", "Scan to join and vote") : t("Skanna för att spela", "Scan to join")}</h2>
      <a href={url} target="_blank" rel="noopener"><img src={image} alt={t("Gå med i spelet via QR-kod", "Scan the QR code to join")} /></a>
      <div className="sofa-manual">
        <p>{t("Ange koden i appen eller på", "Enter the code in the app or at")} <b>{location.host}/play</b></p>
        <strong>{room.code}</strong>
      </div>
    </div>
  </section>;
}

function FinalCount({ score }: { score: number }) {
  const [shown, setShown] = useState(score);
  useLayoutEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches || !score) { setShown(score); return; }
    const start = performance.now();
    let frame = 0;
    const tick = () => {
      const progress = reduced.matches ? 1 : Math.min(1, (performance.now() - start) / 850);
      setShown(Math.round(score * (1 - (1 - progress) ** 2)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [score]);
  return <><span aria-hidden="true">{shown}</span><span className="sofa-sr-only">{score}</span></>;
}

function Awards({ awards }: { awards: RoomView["awards"] }) {
  const { t, language } = useLocale();
  if (!awards?.length) return null;
  return <dl className="sofa-awards">
    {awards.map(({ kind, names, value }) => {
      const speed = kind === "fastest";
      const detail = speed
        ? (value / 1000).toLocaleString(language, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " s"
        : value === 1 ? t("Ensam rätt 1 gång", "Only one to get it right once")
          : t(`Ensam rätt ${value} gånger`, `Only one to get it right ${value} times`);
      return <div key={kind}>
        <dt>{speed ? svg(<path d="M14 2 4 14h7l-1 8 10-12h-7Z" />)
          : svg(<path d="m12 2 2.8 6.7L22 10l-5.3 5 .9 7-5.6-3.5L6 22l1-7-5-5 7-1.3Z" />)}
          {speed ? t("Snabbast på knappen", "Fastest finger") : t("Kvällens skräll", "Surprise of the night")}</dt>
        <dd>
          <strong title={names.join(", ")} aria-label={names.join(", ")}>
            {names.length <= 2 ? names.join(" & ") : names.length + t(" delar priset", " share the prize")}
          </strong>
          <span>{detail}</span>
        </dd>
      </div>;
    })}
  </dl>;
}

export function Board({ room, tv }: { room: RoomView; tv: boolean }) {
  // Guests can scroll the full standings. Keep the podium still on TV and
  // reserve both rows below it even when the last page has just one player.
  const { t } = useLocale();
  const pages = tv ? Math.max(1, Math.ceil((room.players.length - 3) / 2)) : 1;
  const [page, setPage] = useState(0);
  useEffect(() => {
    setPage(0);
    if (pages <= 1) return;
    const timer = window.setInterval(() => setPage(current => (current + 1) % pages), 3600);
    return () => clearInterval(timer);
  }, [pages, room.game, room.code]);
  const start = 3 + 2 * (page % pages);
  const top = pages === 1 ? room.players
    : room.players.slice(0, 3).concat(room.players.slice(start, start + 2));
  const own = top.find(p => p.name === room.you);
  const [first, second] = top;
  const rank = (score: number) => room.players.findIndex(p => p.score === score) + 1;
  return <section className="sofa-board">
    <div className="sofa-finale">
      <div className="sofa-celebration"><Owl reaction="cheer"/><Piece src={trophy} clip="trophy" delay={1300}/></div>
      <div>
        <p>{t("Slutresultat", "Final scores")}</p>
        <h1>{!first ? t("Quizet är slut!", "Quiz complete!") : first.score === second?.score ? t("Delad seger!", "It’s a tie!") :
          first === own ? t("Du vann!", "You won!") : first.name + t(" vinner!", " wins!")}</h1>
        {first && <strong><FinalCount score={first.score}/>{t(` av ${room.total} rätt`, ` of ${room.total} correct`)}</strong>}
      </div>
    </div>
    <ol data-count={Math.min(top.length, 3)} data-extra={Math.max(0, Math.min(2, room.players.length - 3))}>{top.map((player, index) => <li key={player.name}
      className={player === own ? "mine" : ""} data-step={index < 3 || undefined}
      data-winner={player.score === first?.score} data-place={rank(player.score)}>
      <b>{rank(player.score)}</b>
      <span>{player.name}</span>{player === own && <small>{t("Du", "You")}</small>}<strong>{player.score} / {room.total}</strong>
    </li>)}</ol>
    {room.players.length > top.length && <p>{room.players.length}{t(" spelare", " players")}</p>}
    <Awards awards={room.awards} />
  </section>;
}

function statusText(t: Localize, room: RoomView, correct: boolean | null, expired: boolean) {
  if (room.choice === null) return expired || room.phase === "reveal" ? t("Tiden är ute", "Time’s up") : t("Välj ditt svar", "Pick your answer");
  if (correct == null) return t("Svar låst · Väntar på de andra", "Answer locked · Waiting for others");
  return correct ? t("Rätt! +1 poäng", "Correct! +1 point") : t("Fel svar", "Wrong answer");
}

function Names({ room, choice, tv }: { room: RoomView; choice: number | null; tv: boolean }) {
  const { t } = useLocale();
  const names = room.players.filter(player => player.choice === choice);
  const track = usePagedRow(tv, names.length);
  if (!names.length) return null;
  return <span className="sofa-picks">
    {choice === null && <span className="sofa-missed">{t("Inget svar", "No answer")}</span>}
    <span className="sofa-pick-window">
      <span className="sofa-pick-list" ref={track}>
        {names.map(({ name }) => <span className="sofa-pick" key={name} data-self={name === room.you}>
          {name}{name === room.you && t(" (du)", " (you)")}
        </span>)}
      </span>
    </span>
  </span>;
}

function AnswerNote({ room }: { room: RoomView }) {
  const { t, time } = useLocale();
  const elapsed = room.choice === null ? undefined : room.yourElapsedMs;
  const explanation = room.details?.explanation?.trim();
  const note = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // On a very short phone the player may have scrolled past the prompt to
    // reach D. Reveal the start of the note once, without chasing room updates.
    const element = note.current;
    const main = element?.closest("main");
    const root = main?.parentElement;
    if (!element || !main || !root || !root.scrollTop || room.choice === null) return;
    const offset = element.getBoundingClientRect().top - root.getBoundingClientRect().top;
    const safeTop = parseFloat(getComputedStyle(main).paddingTop);
    if (offset < safeTop) root.scrollTop += offset - safeTop;
  }, [room.choice]);

  if (elapsed === undefined && !explanation) return null;
  return <div ref={note} className="sofa-answer-note">
    <div>
      {elapsed !== undefined && <p className="sofa-elapsed">
        {stopwatchIcon}{t("Din svarstid", "Your time")} · {time.format(elapsed / 1000)} s
      </p>}
      {explanation && <p className="sofa-explanation">{explanation}</p>}
    </div>
  </div>;
}

function Facts({ room, tv }: { room: RoomView; tv: boolean }) {
  const { t } = useLocale();
  const { difficulty, source } = room.details ?? {};
  const explanation = tv ? room.details?.explanation?.trim() : undefined;
  const level = difficulty && { easy: t("Lätt", "Easy"), medium: t("Medel", "Medium"), hard: t("Svår", "Hard") }[difficulty];
  const right = room.players.filter(p => p.choice === room.correctChoice).length;
  const share = room.phase === "reveal"
    ? right + t(" av ", " of ") + room.players.length + (tv ? t(" rätt", " correct") : t(" svarade rätt", " got it right"))
    : null;
  const sourceLink = !tv && source?.url.startsWith("https://") ? source : null;
  if (!explanation && !level && !share && !sourceLink) return null;
  return <aside className="sofa-fact" data-explained={!!explanation}>
    {explanation && <p>{explanation}</p>}
    {(level || share) && <div>
      {subjectIcon("Teknik och uppfinningar")}
      {level && <strong>{level}</strong>}{share && <span>{share}</span>}
    </div>}
    {sourceLink && <a href={sourceLink.url} target="_blank" rel="noopener noreferrer">
      {t("Källa", "Source")} · {sourceLink.title} {arrowOutIcon}<span className="sofa-sr-only">{t(" (öppnas i ny flik)", " (opens in a new tab)")}</span>
    </a>}
  </aside>;
}

// A deadline is updated from server time, never from a fresh 20-second timer.
// The ring advances locally, with no network traffic and just one React update each second.
function Clock({ deadline, duration, onTick, waiting }: {
  deadline: number; duration: number; onTick: (n: number) => void; waiting: boolean;
}) {
  const { t } = useLocale();
  const [seconds, setSeconds] = useState(() => Math.ceil(remainingTime(performance.now(), deadline, duration) / 1000));
  const ring = useRef<SVGCircleElement>(null);
  useEffect(() => {
    const tick = () => {
      const ms = remainingTime(performance.now(), deadline, duration);
      const n = Math.ceil(ms / 1000);
      if (ring.current) ring.current.style.strokeDashoffset = String(100 * (1 - ms / duration));
      setSeconds(n);
      onTick(n);
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => clearInterval(id);
  }, [deadline, duration, onTick]);
  const urgent = waiting && seconds > 0 && seconds <= 5;
  return <div className={"sofa-timer" + (urgent ? " urgent" : "")} role="timer"
    aria-label={seconds === 1 ? t("1 sekund kvar", "1 second left") : seconds + t(" sekunder kvar", " seconds left")}>
    {urgent && <Owl reaction="worry" />}
    <svg viewBox="0 0 40 40" fill="none" strokeWidth="3" aria-hidden="true">
      <circle cx="20" cy="20" r="18" stroke="var(--colors-mist)" fill="white" />
      <circle cx="20" cy="20" r="18" pathLength="100" strokeDasharray="100" stroke="currentColor"
        strokeLinecap="round" transform="rotate(-90 20 20)" ref={ring} />
    </svg>
    <span className="sofa-seconds" aria-hidden="true">{seconds}</span>
  </div>;
}

function QuestionCount({ index, total }: { index: number; total: number }) {
  const { t } = useLocale();
  return <div className="sofa-count">
    <span className="sofa-sr-only">{t(`Fråga ${index + 1} av ${total}`, `Question ${index + 1} of ${total}`)}</span>
    <svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
      <rect x="3" y="4" width="19" height="23" rx="4" transform="rotate(-14 13 16)" opacity=".42" />
      <g transform="rotate(8 19 16)">
        <rect x="9" y="4" width="20" height="24" rx="4" />
        <path d="m19 8 1.8 5.2L26 16l-5.2 2.8L19 24l-1.8-5.2L12 16l5.2-2.8Z" fill="white" />
      </g>
    </svg>
    <span aria-hidden="true"><b>{index + 1}</b> / {total}</span>
  </div>;
}

function TopicHeading({ category, topic, opens }: { category: string; topic: string; opens: number }) {
  const { category: label } = useLocale();
  const icon = <SubjectModel heading category={category} endsAt={opens}/>;
  const title = label(category);
  const repeated = title === topic;
  return <div className="sofa-heading">
    {!repeated && <strong className="sofa-label">{icon}
      <span className="sofa-category">{title}</span>
    </strong>}
    <div className={repeated ? "sofa-topic sofa-category" : "sofa-topic"} role="heading" aria-level={2} aria-label={topic}>
      {repeated && icon}
      {topic.trim().split(/\s+/).map((word, i) =>
        <Fragment key={i}>{i > 0 && " "}<span>{word}</span></Fragment>)}
    </div>
  </div>;
}

export function Stage({ room, tv, deadline, answer, onTick, pendingAnswer, onPin, pendingPin = false, run = 0 }: {
  room: RoomView; tv: boolean; deadline: number; answer: (i: number) => void; onTick: (n: number) => void;
  pendingAnswer: number | null; onPin?: (pin: MapPoint) => void; pendingPin?: boolean; run?: number;
}) {
  const { t, language } = useLocale();
  const q = room.question!;
  const revealed = room.phase === "reveal";
  const stage = useRef<HTMLElement>(null);
  const flight = useRef<HTMLDivElement>(null);
  const start = deadline - q.timeLimitMs;
  const [phase, setPhase] = useState(() => questionPhase(performance.now(), deadline, q.timeLimitMs));
  const intro = !revealed && phase === "intro";
  const personal = !tv && !!room.you;
  const missed = revealed && room.players.some(player => player.choice === null);
  const choice = personal ? room.choice : null;
  const showDetails = revealed || choice !== null;
  const sending = personal && !revealed && choice === null && pendingAnswer !== null;
  const locked = revealed || phase !== "open" || choice !== null || sending || pendingPin || !!room.map?.pin;
  const verdict = personal ? playerVerdict(room) : null;
  // Open snapshots exclude this question's point. The reveal already includes it.
  const me = personal && room.players.find(p => p.name === room.you);
  const score = (me ? me.score : 0) + Number(!revealed && verdict);
  const streak = verdict && run >= 2 ? run + 1 : 0;
  const classes = ["sofa-stage", room.map && "sofa-map-stage", revealed && "show-picks", choice !== null && "just-picked"];
  const status = !personal ? room.answered + t(" av ", " of ") + room.players.length + t(" har svarat", " answered")
    : sending ? t("Svar valt", "Answer selected") : statusText(t, room, verdict, phase === "expired");

  // Only a new, checked answer launches a point. A reconnect restores the
  // existing verdict immediately, without replaying it on each room update.
  const credited = useRef(verdict === true);
  useLayoutEffect(() => {
    if (!verdict || credited.current || !flight.current) return;
    credited.current = true;
    return playPoint(flight.current);
  }, [verdict]);

  useLayoutEffect(() => {
    if (revealed) return;
    let timer: number;
    function sync() {
      clearTimeout(timer);
      const now = performance.now();
      const current = questionPhase(now, deadline, q.timeLimitMs);
      setPhase(current);
      if (current !== "expired") timer = window.setTimeout(sync, Math.ceil((current === "intro" ? start : deadline) - now));
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [start, deadline, revealed, q.timeLimitMs]);

  useLayoutEffect(() => {
    if (!intro) return;
    let active = true;
    let cancel: (() => void) | undefined;
    // Let the TV's layout observer run before we measure the static heading.
    queueMicrotask(() => {
      if (active && stage.current) cancel = playTopicIntro(stage.current, start);
    });
    return () => { active = false; cancel?.(); };
  }, [intro, start]);

  return <section ref={stage} className={classes.filter(Boolean).join(" ")} data-phase={room.phase} data-started={!intro}>
    <div className="sofa-question">
      <div className="sofa-paper" aria-hidden="true" />
      <header>
        {me ? <div className="sofa-me" aria-label={t("Dina poäng, ", "Your score, ") + me.name} role="group">
          <span style={playerColor(me.name)} aria-hidden="true">{Array.from(me.name)[0]?.toLocaleUpperCase(language)}</span>
          <b>{score}{t(" p", score === 1 ? " pt" : " pts")}</b>
        </div> : wordmark()}
        <QuestionCount index={q.index} total={q.total} />
        <div className="sofa-clock">
          {revealed ? <span className="sofa-closed" role="img" aria-label={t("Frågan är stängd", "Question closed")}>{lockIcon}</span>
            : <Clock deadline={deadline} duration={q.timeLimitMs} onTick={onTick} waiting={!locked} />}
        </div>
      </header>
      <TopicHeading category={q.category} topic={q.topic} opens={start} />
      <h1 aria-hidden={intro}>{q.question}</h1>
      {room.map && <p className="sofa-map-rule" aria-hidden={intro}>
        {t("1 poäng inom ", "1 point within ")}{room.map.radiusKm} km
      </p>}
      {!room.map && personal && showDetails && <AnswerNote room={room}/>}
    </div>
    {room.map ? <MapRound room={room} map={room.map} tv={tv} intro={intro} pending={pendingPin}
      expired={phase === "expired"} canGuess={personal && !locked} onLock={pin => {
        if (!locked && questionPhase(performance.now(), deadline, q.timeLimitMs) === "open") onPin?.(pin);
      }}>
      {tv && <Players room={room} tv/>}
    </MapRound> : <div className="sofa-options" aria-hidden={intro}>
      {q.options.map((option, i) => {
        const picked = i === choice;
        const state = (revealed && i === room.correctChoice) || (picked && verdict === true) ? "right"
          : picked && verdict === false ? "wrong" : "";
        const hasPicks = revealed && room.players.some(player => player.choice === i);
        const pending = sending && pendingAnswer === i;
        const style = ["sofa-option", hasPicks && "has-picks", picked && "chosen", pending && "pending", state].filter(Boolean).join(" ");
        const content = <><b>{state ? <>
          {state === "right" ? checkIcon : crossIcon}
          {state === "right" && (tv || picked) && <svg className="sofa-flash" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
            <path d="M4 4l5 5M2 17l5 1M17 2l1 5" />
          </svg>}
          <span className="sofa-sr-only">{state === "right" ? t("Rätt svar", "Correct answer") : t("Fel svar", "Wrong answer")}</span>
        </> : "ABCD"[i]}</b>
          <span>{option}{hasPicks && <Names room={room} tv={tv} choice={i} />}</span></>;
        return personal
          ? <button className={style} key={i} disabled={locked} aria-pressed={pending || picked}
              onClick={() => { if (!locked && questionPhase(performance.now(), deadline, q.timeLimitMs) === "open") answer(i); }}>{content}</button>
          : <div className={style} key={i}>{content}</div>;
      })}
    </div>}
    {!room.map && <div className="sofa-summary">
      {(!revealed || personal) && <div className="sofa-response">
        <p className="sofa-status" role="status" data-correct={verdict} aria-hidden={intro}
          aria-label={streak ? status + ". " + streak + t(" i rad!", " in a row!") : undefined}>
          {verdict != null && <Owl reaction={streak ? "cheer" : verdict ? "wave" : "shy"} />}
          {tv && playersIcon}{status}
        </p>
        {streak > 0 && <span className="sofa-run" aria-hidden="true">{streak}{t(" i rad!", " in a row!")}</span>}
      </div>}
      {missed && <Names room={room} tv={tv} choice={null} />}
      {showDetails && <Facts room={room} tv={tv} />}
      {/* As on AirPlay, the missed-answer row takes the scoreboard's slot on a timed-out TV question. */}
      {(tv ? !missed : revealed) && <Players room={room} tv={tv} scores/>}
    </div>}
    {verdict === true && <div className="sofa-flight" ref={flight} aria-hidden="true">
      <span className="sofa-point">+1</span>
      {streak > 0 && Array.from({ length: 10 }, (_, i) => <i key={i} />)}
    </div>}
  </section>;
}
