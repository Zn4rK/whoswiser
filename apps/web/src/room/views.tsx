import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { RoomView } from "@whoswiser/shared";
import { invitationQR } from "./qr";
import { mascot, wordmark } from "../ui/brand";
import { arrowOutIcon, checkIcon, crossIcon } from "../ui/dom";
import { subjectIcon } from "../ui/subjects";
import { VoteSummary } from "./ballot";
import { playTopicIntro, questionPhase, remainingTime } from "./topic-motion";
import couch from "../../../../brand/sofa.webp";
import trophy from "../../../../brand/trophy.webp";

const Title = () => <h1 className="sofa-title">{wordmark()}<small>Soffquiz</small></h1>;
export const Intro = ({ children, lobby }: { children: ReactNode; lobby?: boolean }) =>
  <section className={lobby ? "sofa-intro sofa-welcome" : "sofa-intro"}>
    {mascot()}<Title />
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

export function Lobby({ room }: { room: RoomView }) {
  const url = location.origin + "/play/" + room.code;
  const image = useMemo(() => invitationQR(url), [url]);
  const { players, voting } = room;
  return <section className="sofa-lobby">
    <div className="sofa-party">{mascot()}<Title />
      <div className="sofa-roster">
        <p><img src={couch} alt="" />{players.length ? players.length + " i soffan" : "Vem tar första platsen?"}</p>
        <div className="sofa-guests">
          {players.slice(0, 8).map(player => <span className="arriving" key={player.name}>{player.name}</span>)}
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
  const top = room.players.slice(0, 5);
  const own = room.players.find(p => p.name === room.you);
  if (own && !top.includes(own)) top.push(own);
  const [first, second] = top;
  return <section className="sofa-board">
    <div className="sofa-finale"><img src={trophy} alt="" />Slutresultat</div>
    <h1>{!first ? "Quizet är slut!" : first.score === second?.score ? "Delad seger!" : first.name + " vinner!"}</h1>
    <ol>{top.map(player => <li key={player.name} className={player === own ? "mine" : ""} data-winner={player.score === first?.score}>
      <b>{room.players.findIndex(p => p.score === player.score) + 1}</b>
      <span>{player.name}</span><strong>{player.score} / {room.total}</strong>
    </li>)}</ol>
    {room.players.length > top.length && <p>Av {room.players.length} spelare</p>}
  </section>;
}

function statusText(room: RoomView) {
  const revealed = room.phase === "reveal";
  if (!room.you) return room.answered + " av " + room.players.length + " har svarat";
  if (room.choice === null) return revealed ? "Tiden är ute" : "Välj ditt svar";
  const correct = revealed ? room.choice === room.correctChoice : room.yourAnswerCorrect;
  if (correct == null) return "Svar låst · Väntar på de andra";
  return correct ? "Rätt! +1 poäng" : "Fel svar";
}

function Names({ room, choice, tv }: { room: RoomView; choice: number | null; tv: boolean }) {
  const [page, setPage] = useState(0);
  const names = room.players.filter(p => p.choice === choice).map(p => p.name + (p.name === room.you ? " (du)" : ""));
  const all = names.join(" · ");
  const pages = tv && all.length > 52 ? Math.ceil(names.length / 3) : 1;
  useEffect(() => {
    if (pages <= 1) return;
    const id = setInterval(() => setPage(current => (current + 1) % pages), 2600);
    return () => clearInterval(id);
  }, [pages]);
  if (!all) return null;
  const current = page % pages;
  return <span className="sofa-picks">{choice === null && "Inget svar · "}
    {pages === 1 ? all : names.slice(current * 3, current * 3 + 3).join(" · ") + " (" + (current + 1) + "/" + pages + ")"}
  </span>;
}

function Facts({ room, tv }: { room: RoomView; tv: boolean }) {
  if (!room.details) return null;
  const { difficulty, source, explanation } = room.details;
  const level = difficulty && { easy: "Lätt", medium: "Medel", hard: "Svår" }[difficulty];
  const right = room.players.filter(p => p.choice === room.correctChoice).length;
  const share = room.phase === "reveal" ? right + " av " + room.players.length + " svarade rätt" : null;
  return <aside className="sofa-fact">
    {explanation && <p>{explanation}</p>}
    <div><strong>{[level, share].filter(Boolean).join(" · ")}</strong>
      {!tv && source?.url.startsWith("https://") &&
        <a href={source.url} target="_blank" rel="noopener noreferrer">
          Källa · {source.title} {arrowOutIcon}<span className="sofa-sr-only"> (öppnas i ny flik)</span>
        </a>}
    </div>
  </aside>;
}

// A deadline is updated from server time, never from a fresh 20-second timer.
// The bar advances locally, with no network traffic and just one React update each second.
function Clock({ deadline, duration, onTick }: { deadline: number; duration: number; onTick: (n: number) => void }) {
  const [seconds, setSeconds] = useState(() => Math.ceil(remainingTime(performance.now(), deadline, duration) / 1000));
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const tick = () => {
      const ms = remainingTime(performance.now(), deadline, duration);
      const n = Math.ceil(ms / 1000);
      if (bar.current) bar.current.style.transform = "scaleX(" + ms / duration + ")";
      setSeconds(n);
      onTick(n);
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => clearInterval(id);
  }, [deadline, duration, onTick]);
  return <div className="sofa-timer">
    <span className={"sofa-seconds" + (seconds <= 5 ? " urgent" : "")}>{seconds} s</span>
    <div className="sofa-track"><i ref={bar} /></div>
  </div>;
}

function TopicHeading({ category, topic }: { category: string; topic: string }) {
  const repeated = category === topic;
  return <div className="sofa-heading">
    <strong className={repeated ? "sofa-label" : "sofa-label sofa-category"}>
      {subjectIcon(category)}{repeated ? "Kategori" : category}
    </strong>
    <div className={repeated ? "sofa-topic sofa-category" : "sofa-topic"} role="heading" aria-level={2} aria-label={topic}>
      {topic.trim().split(/\s+/).map((word, i) =>
        <Fragment key={i}>{i > 0 && " "}<span>{word}</span></Fragment>)}
    </div>
    <span className="sofa-underline" aria-hidden="true"><i /></span>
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
    <header>
      <span className="sofa-tag">Fråga {q.index + 1} / {q.total}</span>
      <TopicHeading category={q.category} topic={q.topic} />
      {revealed ? wordmark() : <Clock deadline={deadline} duration={q.timeLimitMs} onTick={onTick} />}
    </header>
    <h1 aria-hidden={intro}>{q.question}</h1>
    <div className="sofa-options" aria-hidden={intro}>
      {q.options.map((option, i) => {
        const picked = i === room.choice;
        const state = i === room.correctChoice || (picked && room.yourAnswerCorrect === true) ? "right"
          : picked && (revealed || room.yourAnswerCorrect === false) ? "wrong" : "";
        const style = ["sofa-option", picked && "chosen", sending && pendingAnswer === i && "pending", state].filter(Boolean).join(" ");
        const content = <><b>{state ? <>
          {state === "right" ? checkIcon : crossIcon}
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
      {(!revealed || room.you) && <p className="sofa-status" role="status" aria-hidden={intro}>
        {tv && room.players.length <= 12 && <span className="sofa-lamps" aria-hidden="true">
          {room.players.map((_, i) => <i key={i} data-lit={i < room.answered} />)}
        </span>}
        {sending ? "Skickar svaret …" : phase === "expired" && room.you && room.choice === null ? "Tiden är ute" : statusText(room)}
      </p>}
      {revealed && <Names room={room} tv={tv} choice={null} />}
      <Facts room={room} tv={tv} />
      {(revealed || tv) && <div className="sofa-guests" aria-label="Poängställning">{room.players.slice(0, 3).map(p =>
        <span key={p.name}>{p.name} · {p.score}</span>)}</div>}
    </div>
  </section>;
}
