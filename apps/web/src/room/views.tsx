import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { RoomView } from "@whoswiser/shared";
import { invitationQR } from "./qr";
import { wordmark } from "../ui/brand";
import { FeatureHeading } from "../ui/playroom";
import { Owl, Piece } from "../ui/owl";
import { arrowOutIcon, checkIcon, crossIcon, lockIcon, bulbIcon } from "../ui/dom";
import { subjectIcon } from "../ui/subjects";
import { VoteSummary } from "./ballot";
import { playTopicIntro, questionPhase, remainingTime } from "./topic-motion";
import couch from "../../../../brand/play-sofa.webp";
import trophy from "../../../../brand/play-trophy.webp";

const Title = () => <h1 className="sofa-title">{wordmark()}<small>Soffquiz</small></h1>;
export const Intro = ({ children, tv, code, lobby }: {
  children: ReactNode; tv?: boolean; code?: string; lobby?: boolean;
}) =>
  <section className={lobby ? "sofa-intro sofa-welcome" : "sofa-intro"}>
    {tv ? <><Owl/><Title/></> : <>
      {wordmark()}
      <FeatureHeading mode="sofa" title="Soffquiz" detail={code ? "Rum " + code : undefined}/>
    </>}
    <div className="sofa-card">{children}</div>
  </section>;

export function Entry({ label, submit, send, code = false, pending = false }: {
  label: string; submit: string; send: (text: string) => void; code?: boolean; pending?: boolean;
}) {
  const [value, setValue] = useState("");
  return <form className="sofa-form" aria-busy={pending} onSubmit={event => {
    event.preventDefault();
    if (!pending && value.trim()) send(value.trim());
  }}>
    <label htmlFor="entry">{label}</label>
    <input id="entry" type="text" required disabled={pending} maxLength={code ? 6 : 16} autoComplete={code ? "off" : "nickname"}
      autoCapitalize={code ? "characters" : "words"} spellCheck={false} enterKeyHint="go"
      placeholder={code ? "Sex tecken" : "Ditt namn"} value={value}
      onChange={event => setValue(code ? event.target.value.toUpperCase().replace(/\s/g, "") : event.target.value)} />
    <button className="sofa-cta" disabled={pending || !value.trim()}>{pending ? "Ansluter …" : submit}</button>
  </form>;
}

// Keep the same colour when the scoreboard changes order, including a reconnect.
// The native clients use the same five colours and UTF-16 code units.
function playerColor(name: string) {
  const palette = ["mint", "lilac", "pink", "gold", "apricot"];
  let index = 0;
  for (let i = 0; i < name.length; i++) index = (index * 3 + name.charCodeAt(i)) % palette.length;
  return { backgroundColor: "var(--colors-" + palette[index] + ")" };
}

function leaders(room: RoomView, limit: number) {
  const top = room.players.slice(0, limit);
  if (!room.you) return top;
  const own = room.players.find(p => p.name === room.you);
  if (own && !top.includes(own)) top.push(own);
  return top;
}

export function Lobby({ room }: { room: RoomView }) {
  const url = location.origin + "/play/" + room.code;
  const image = useMemo(() => invitationQR(url), [url]);
  const { players, voting } = room;
  return <section className="sofa-lobby">
    <div className="sofa-party"><Owl /><Title />
      <div className="sofa-roster">
        <p><Piece src={couch} clip="sofa" delay={2000}/>{players.length ? players.length + " i soffan" : "Vem tar första platsen?"}</p>
        <div className="sofa-guests">
          {players.slice(0, 8).map(player => <span className="arriving" style={playerColor(player.name)} key={player.name}>{player.name}</span>)}
          {players.length > 8 && <span>+{players.length - 8}</span>}
        </div>
        {voting && <VoteSummary voting={voting} total={room.total} />}
      </div>
    </div>
    <div className="sofa-invite">
      <h2>Skanna för att spela och rösta</h2>
      <a href={url} target="_blank" rel="noopener"><img src={image} alt="Gå med i spelet via QR-kod" /></a>
      <div className="sofa-manual">
        <p>Eller öppna <b>{location.host}/play</b></p>
        <strong>{room.code}</strong>
      </div>
    </div>
  </section>;
}

export function Board({ room }: { room: RoomView }) {
  const top = leaders(room, 5);
  const own = top.find(p => p.name === room.you);
  const [first, second] = top;
  const rank = (score: number) => room.players.findIndex(p => p.score === score) + 1;
  return <section className="sofa-board">
    <div className="sofa-finale">
      <Piece src={trophy} clip="trophy" />
      <div>
        <p>Slutresultat</p>
        <h1>{!first ? "Quizet är slut!" : first.score === second?.score ? "Delad seger!" :
          first === own ? "Du vann!" : first.name + " vinner!"}</h1>
        {first && <strong>{first.score} av {room.total} rätt</strong>}
      </div>
    </div>
    <ol>{top.map(player => <li key={player.name} className={player === own ? "mine" : ""} data-winner={player.score === first?.score} data-place={rank(player.score)}>
      <b>{rank(player.score)}</b>
      <span>{player.name}</span>{player === own && <small>Du</small>}<strong>{player.score} / {room.total}</strong>
    </li>)}</ol>
    {room.players.length > top.length && <p>Av {room.players.length} spelare</p>}
  </section>;
}

function playerVerdict(room: RoomView) {
  if (!room.you || room.choice === null) return null;
  return room.phase === "reveal" ? room.choice === room.correctChoice : room.yourAnswerCorrect;
}

function statusText(room: RoomView, correct: boolean | null) {
  const revealed = room.phase === "reveal";
  if (!room.you) return room.answered + " av " + room.players.length + " har svarat";
  if (room.choice === null) return revealed ? "Tiden är ute" : "Välj ditt svar";
  if (correct == null) return "Svar låst · Väntar på de andra";
  return correct ? "Rätt! +1 poäng" : "Fel svar";
}

function Names({ room, choice, tv }: { room: RoomView; choice: number | null; tv: boolean }) {
  const track = useRef<HTMLSpanElement>(null);
  const names = room.players.filter(player => player.choice === choice);
  // A phone can wrap freely. On Cast, page between actual rows of name tags,
  // keeping the answer grid stationary even for names with very different widths.
  useLayoutEffect(() => {
    const list = track.current;
    if (!tv || !list || names.length < 2) return;
    let timer: number | undefined;
    function measure() {
      if (!list) return;
      clearInterval(timer);
      list.style.transform = "";
      const rows = [...new Set(Array.from(list.children, pill => (pill as HTMLElement).offsetTop))];
      if (rows.length < 2) return;
      let page = 0;
      timer = window.setInterval(() => {
        page = (page + 1) % rows.length;
        list.style.transform = `translateY(-${rows[page]}px)`;
      }, 2600);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => { observer.disconnect(); clearInterval(timer); list.style.transform = ""; };
  }, [tv, names.length, room.index, room.game]);

  if (!names.length) return null;
  return <span className="sofa-picks">
    {choice === null && <span className="sofa-missed">Inget svar</span>}
    <span className="sofa-pick-window">
      <span className="sofa-pick-list" ref={track}>
        {names.map(({ name }) => <span className="sofa-pick" key={name} style={name === room.you ? undefined : playerColor(name)} data-self={name === room.you}>
          {name}{name === room.you && " (du)"}
        </span>)}
      </span>
    </span>
  </span>;
}

function Facts({ room, tv }: { room: RoomView; tv: boolean }) {
  if (!room.details) return null;
  const { difficulty, source, explanation } = room.details;
  const level = difficulty && { easy: "Lätt", medium: "Medel", hard: "Svår" }[difficulty];
  const right = room.players.filter(p => p.choice === room.correctChoice).length;
  const share = room.phase === "reveal" ? right + " av " + room.players.length + " svarade rätt" : null;
  const sourceLink = !tv && source?.url.startsWith("https://") ? source : null;
  if (!explanation && !level && !share && !sourceLink) return null;
  return <aside className="sofa-fact">
    {explanation && <p>{bulbIcon}{explanation}</p>}
    {(level || share) && <div>
      {!explanation && bulbIcon}
      {level && <strong>{level}</strong>}{share && <span>{share}</span>}
    </div>}
    {sourceLink && <a href={sourceLink.url} target="_blank" rel="noopener noreferrer">
      Källa · {sourceLink.title} {arrowOutIcon}<span className="sofa-sr-only"> (öppnas i ny flik)</span>
    </a>}
  </aside>;
}

// A deadline is updated from server time, never from a fresh 20-second timer.
// The ring advances locally, with no network traffic and just one React update each second.
function Clock({ deadline, duration, onTick }: { deadline: number; duration: number; onTick: (n: number) => void }) {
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
  return <div className={"sofa-timer" + (seconds <= 5 ? " urgent" : "")} role="timer" aria-label={seconds + " sekunder kvar"}>
    <svg viewBox="0 0 40 40" fill="none" strokeWidth="3" aria-hidden="true">
      <circle cx="20" cy="20" r="18" stroke="var(--colors-mist)" fill="white" />
      <circle cx="20" cy="20" r="18" pathLength="100" strokeDasharray="100" stroke="currentColor"
        strokeLinecap="round" transform="rotate(-90 20 20)" ref={ring} />
    </svg>
    <span className="sofa-seconds" aria-hidden="true">{seconds}</span>
  </div>;
}

function QuestionCount({ index, total }: { index: number; total: number }) {
  return <div className="sofa-count">
    <span className="sofa-sr-only">Fråga {index + 1} av {total}</span>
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

function TopicHeading({ category, topic }: { category: string; topic: string }) {
  const repeated = category === topic;
  return <div className="sofa-heading">
    {!repeated && <strong className="sofa-label">{subjectIcon(category)}
      <span className="sofa-category">{category}</span>
    </strong>}
    <div className={repeated ? "sofa-topic sofa-category" : "sofa-topic"} role="heading" aria-level={2} aria-label={topic}>
      {repeated && subjectIcon(category)}
      {topic.trim().split(/\s+/).map((word, i) =>
        <Fragment key={i}>{i > 0 && " "}<span>{word}</span></Fragment>)}
    </div>
  </div>;
}

export function Stage({ room, tv, deadline, answer, onTick, pendingAnswer }: {
  room: RoomView; tv: boolean; deadline: number; answer: (i: number) => void; onTick: (n: number) => void;
  pendingAnswer: number | null;
}) {
  const q = room.question!;
  const revealed = room.phase === "reveal";
  const stage = useRef<HTMLElement>(null);
  const start = deadline - q.timeLimitMs;
  const [phase, setPhase] = useState(() => questionPhase(performance.now(), deadline, q.timeLimitMs));
  const intro = !revealed && phase === "intro";
  const sending = !revealed && room.choice === null && pendingAnswer !== null;
  const locked = revealed || phase !== "open" || room.choice !== null || sending;
  const verdict = playerVerdict(room);
  const classes = ["sofa-stage", revealed && "show-picks", room.choice !== null && "just-picked"];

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
        {wordmark()}
        <QuestionCount index={q.index} total={q.total} />
        {revealed ? <span className="sofa-closed" role="img" aria-label="Frågan är stängd">{lockIcon}</span>
          : <Clock deadline={deadline} duration={q.timeLimitMs} onTick={onTick} />}
      </header>
      <TopicHeading category={q.category} topic={q.topic} />
      <h1 aria-hidden={intro}>{q.question}</h1>
    </div>
    <div className="sofa-options" aria-hidden={intro}>
      {q.options.map((option, i) => {
        const picked = i === room.choice;
        const state = i === room.correctChoice || (picked && room.yourAnswerCorrect === true) ? "right"
          : picked && (revealed || room.yourAnswerCorrect === false) ? "wrong" : "";
        const style = ["sofa-option", picked && "chosen", sending && pendingAnswer === i && "pending", state].filter(Boolean).join(" ");
        const content = <><b>{state ? <>
          {state === "right" ? checkIcon : crossIcon}
          {state === "right" && (tv || picked) && <svg className="sofa-flash" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
            <path d="M4 4l5 5M2 17l5 1M17 2l1 5" />
          </svg>}
          <span className="sofa-sr-only">{state === "right" ? "Rätt svar" : "Fel svar"}</span>
        </> : "ABCD"[i]}</b>
          <span>{option}{revealed && <Names room={room} tv={tv} choice={i} />}</span></>;
        return room.you
          ? <button className={style} key={i} disabled={locked}
              onClick={() => { if (!locked && questionPhase(performance.now(), deadline, q.timeLimitMs) === "open") answer(i); }}>{content}</button>
          : <div className={style} key={i}>{content}</div>;
      })}
    </div>
    <div className="sofa-summary">
      {(!revealed || room.you) && <p className="sofa-status" role="status" data-correct={verdict} aria-hidden={intro}>
        {verdict != null && <Owl reaction={verdict ? "wave" : "peek"} />}
        {sending ? "Skickar svaret …" : phase === "expired" && room.you && room.choice === null ? "Tiden är ute" : statusText(room, verdict)}
      </p>}
      {revealed && <Names room={room} tv={tv} choice={null} />}
      <Facts room={room} tv={tv} />
      {(revealed || tv) && <div className="sofa-guests" aria-label="Poängställning">{leaders(room, 3).map(p =>
        <span key={p.name} style={p.name === room.you ? undefined : playerColor(p.name)} data-self={p.name === room.you}>
          <span className="score-name">{p.name}{p.name === room.you && " (du)"}</span>
          <b key={p.score}>{p.score}<span className="sofa-sr-only"> poäng</span></b>
        </span>)}</div>}
    </div>
  </section>;
}
