import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { TOPIC_INTRO_MS, type AnswerRequest, type AnswerResult, type Mark, type QuestionView, type ReportRequest, type ReportResult } from "@whoswiser/shared";
import type { App, Screen } from "../app";
import { touchPoint } from "../app";
import type { PlayResult } from "../backend/types";
import { avatar, iconButton, stage } from "../ui/components";
import { icons, svg } from "../ui/dom";
import { haptic } from "../ui/haptics";
import { animate, burst, ease, reducedMotion } from "../ui/motion";
import { categoryColor } from "../ui/theme";
import { subjectIcon } from "../ui/subjects";
import { ReportSheet } from "./report";

/** What the question screen needs to run a round (duel) or a set (pool). */
export interface PlaySource {
  total: number;
  /** Results so far, for the progress pips. "done" = answered, outcome unknown. */
  marks: (Mark | "done" | null)[];
  score: number;
  color: string;
  opponentName?: string;
  reveal(): Promise<QuestionView>;
  answer(request: AnswerRequest): Promise<PlayResult>;
  report(request: ReportRequest): Promise<ReportResult>;
  /** Label on the button after the last question. */
  finishLabel: string;
  onFinish(): void;
  onQuit(): void;
}

const DIFFICULTY = { easy: "Lätt", medium: "Medel", hard: "Svår" };

/** How everyone else did, phrased to make a hard-won answer feel like one. */
function statLine(result: AnswerResult): string {
  const share = result.stats?.correctShare;
  if (share == null) return "Ny fråga, för få svar för statistik";
  const percent = `${Math.round(share * 100)} %`;
  if (result.correct && share < 0.3) return `Bara ${percent} klarade den här!`;
  if (result.correct && share < 0.5) return `${percent} svarade rätt. Snyggt!`;
  if (!result.correct && share < 0.35) return `Bara ${percent} svarade rätt. Den var svår.`;
  return `${percent} svarade rätt`;
}

function Facts({ source, result, next }: { source: PlaySource; result: PlayResult; next: () => void }) {
  const [stats, setStats] = useState(result.stats);
  const [report, setReport] = useState<"closed" | "editing" | "sent">("closed");
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let active = true;
    void result.statsUpdate?.then(value => {
      if (value && active) setStats(value);
    });
    return () => { active = false; };
  }, [result]);
  const share = stats?.correctShare;
  return <div className="after">
    {result.explanation && <p className="fact">{result.explanation}</p>}
    {stats && <p className="stat">
      <span className={`level level--${stats.difficulty}`}>{DIFFICULTY[stats.difficulty]}</span>
      <span>{statLine({ ...result, stats })}</span>
      {share != null && <span className="stat-bar" aria-hidden="true"><i style={{ width: Math.round(share * 100) + "%" }}/></span>}
    </p>}
    <div className="after-links">
      {result.source ? <a className="source" href={result.source.url} target="_blank" rel="noopener noreferrer">
        Källa <u>{result.source.title}</u>
      </a> : <span/>}
      <button className="flag" type="button" disabled={report === "sent"} onClick={() => setReport("editing")}>
        {svg(icons.flag, 2.2)}<span>{report === "sent" ? "Rapporterad" : "Rapportera"}</span>
      </button>
    </div>
    <button className="btn" type="button" disabled={leaving} onClick={() => {
      setLeaving(true);
      haptic("tap");
      next();
    }}>{result.done ? source.finishLabel : "Nästa fråga"}</button>
    {report === "editing" && <ReportSheet questionId={result.questionId} send={source.report}
      close={sent => setReport(sent ? "sent" : "closed")}/>}
  </div>;
}

function Stamp({ result }: { result: PlayResult }) {
  const seconds = (result.elapsedMs / 1000).toLocaleString("sv-SE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return <div className={result.correct ? "stamp" : "stamp stamp--wrong"}>
    <b>{result.correct ? "Rätt!" : result.timedOut ? "Tiden är ute" : "Fel"}</b>
    {!result.timedOut && <span>{seconds} s</span>}
  </div>;
}

interface Turn {
  view: QuestionView;
  /** The server deadline translated to this browser's monotonic clock. */
  start: number;
}

const FIT_SIZES = [84, 76, 68, 60, 52, 46, 40, 35, 29];

function Topic({ turn }: { turn: Turn }) {
  const { view, start } = turn;
  const title = useRef<HTMLHeadingElement>(null);
  const intro = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  const [lines, setLines] = useState<string[][]>([]);
  const words = view.topic.split(/\s+/);
  const showIntro = view.startsAt - view.serverNow >= TOPIC_INTRO_MS && !reducedMotion();

  useLayoutEffect(() => {
    const big = intro.current;
    if (!big) return;
    const elements = [...big.querySelectorAll<HTMLElement>(".topic-word")];
    const measure = (px: number) => {
      big.style.fontSize = px + "px";
      const grouped = new Map<number, string[]>();
      for (const word of elements) {
        if (word.offsetWidth > big.clientWidth) return null;
        const line = grouped.get(word.offsetTop) ?? [];
        line.push(word.textContent ?? "");
        grouped.set(word.offsetTop, line);
      }
      return [...grouped.values()];
    };
    for (const maxLines of [2, 3]) {
      for (const px of FIT_SIZES) {
        const rows = measure(px);
        if (!rows || rows.length > maxLines || rows.some(row => row.join("").length < 2)) continue;
        setSize(px);
        setLines(rows);
        return;
      }
    }
    setSize(27);
  }, []);

  useLayoutEffect(() => {
    const big = intro.current;
    const small = title.current!;
    if (!big || !size) return;
    const budget = start - performance.now() - 35;
    if (budget <= 100) {
      big.hidden = true;
      small.style.visibility = "visible";
      return;
    }
    const from = big.getBoundingClientRect();
    const to = small.getBoundingClientRect();
    const land = `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${27 / size})`;
    void animate(big.querySelector(".topic-meta")!, [{ opacity: .86 }, { opacity: 0 }], { duration: budget * .12, delay: budget * .30 });
    const chunks = big.querySelectorAll(".topic-word");
    chunks.forEach((word, i) => void animate(word, [{ transform: "translateY(105%) rotate(5deg)" }, { transform: "none" }], {
      duration: budget * .23, delay: budget * .12 * i / chunks.length, easing: ease.spring,
    }));
    void animate(big.querySelector(".topic-rule")!, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: budget * .2, delay: budget * .14 });
    void animate(big, [{ transform: "none" }, { transform: land }], { duration: budget * .39, delay: budget * .36, easing: ease.soft })
      .then(() => { big.hidden = true; small.style.visibility = "visible"; });
  }, [size, start]);

  // Both renderings share the measured line breaks, including Swedish compound words.
  const text = <>
    {(lines.length ? lines : [words]).map((line, n) =>
      <span className="topic-line" key={n} style={lines.length ? undefined : { whiteSpace: "normal", overflow: "visible", overflowWrap: "anywhere" }}>
        {line.map((word, i) => <span className="topic-word" key={i}>{word}</span>)}
      </span>)}
    <span className="topic-rule"/>
  </>;
  return <>
    {showIntro && <div ref={intro} className="topic topic--big" aria-hidden="true" style={{ fontSize: size || undefined }}>
      <p className="topic-meta">Fråga {view.index + 1} av {view.total}</p>{text}
    </div>}
    <h1 className="topic topic--small" ref={title} aria-label={view.topic} style={{ visibility: showIntro ? undefined : "visible" }}>{text}</h1>
  </>;
}

function revealEffects(body: HTMLElement, host: HTMLElement, correct: boolean) {
  const right = body.querySelector(".answer.is-right")!;
  const wrong = body.querySelector(".answer.is-wrong");
  void animate(right, [{ transform: "scale(1)" }, { transform: "scale(1.045)" }, { transform: "scale(1)" }], { duration: 200 });
  if (wrong) void animate(wrong, { transform: ["translateX(0)", "translateX(-9px)", "translateX(8px)", "translateX(-5px)", "translateX(0)"] }, { duration: 200 });
  void animate(body.querySelector(".stamp")!, [{ transform: "scale(1.12) rotate(4deg)" }, { transform: "none" }], { duration: 175, easing: ease.spring });
  body.querySelectorAll(".answer-tail :is(.answer-icon, .avatar)").forEach(chip =>
    void animate(chip, [{ transform: "scale(.8) rotate(-12deg)" }, { transform: "none" }], { duration: 170, easing: ease.spring }));
  if (correct) {
    const box = right.getBoundingClientRect();
    const container = host.getBoundingClientRect();
    burst(host, box.left - container.left + box.width / 2, box.top - container.top + box.height / 2, ["#fff", "#ffc531", "#12b886", "#17123a"]);
    const score = host.querySelector(".play-score b");
    if (score) void animate(score, [{ transform: "scale(1.3)" }, { transform: "none" }], { duration: 185, easing: ease.spring });
  }
}

interface QuestionProps {
  app: App;
  source: PlaySource;
  turn: Turn;
  onVerdict: (index: number, correct: boolean) => void;
  next: () => void;
}

function Question({ app, source, turn, onVerdict, next }: QuestionProps) {
  const { start, view } = turn;
  const body = useRef<HTMLDivElement>(null);
  const locked = useRef(false);
  const [enabled, setEnabled] = useState(false);
  const [choice, setChoice] = useState<number | null>(null);
  const [result, setResult] = useState<PlayResult | null>(null);
  const [settled, setSettled] = useState(false);
  const deadline = start + view.timeLimitMs;

  // A tap and the expiry timer contend for the same lock, even before React commits.
  const submit = useCallback(async (value: number | null) => {
    if (locked.current) return;
    locked.current = true;
    setEnabled(false);
    const pick = performance.now() < deadline ? value : null;
    setChoice(pick);
    if (pick !== null) haptic("tap");
    try {
      const verdict = await source.answer({ round: view.round, index: view.index, choice: pick });
      if (!body.current) return;
      haptic(verdict.correct ? "right" : "wrong");
      setResult(verdict);
      onVerdict(view.index, verdict.correct);
    } catch (error) {
      if (body.current) { console.error(error); source.onQuit(); }
    }
  }, [deadline, source, view, onVerdict]);

  useLayoutEffect(() => {
    const el = body.current!;
    el.parentElement!.scrollTop = 0;
    const budget = start - performance.now() - 35;
    const entrances: Animation[] = [];
    if (!reducedMotion() && view.startsAt - view.serverNow >= TOPIC_INTRO_MS && budget > 100) {
      el.querySelectorAll(".question,.timer,.answer").forEach((node, i) => {
        entrances.push(node.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
          { duration: budget * .24, delay: budget * (.56 + .04 * i), easing: ease.glide, fill: "backwards" }));
      });
    }
    const timer = window.setTimeout(() => {
      entrances.forEach(a => a.cancel());
      setEnabled(true);
    }, Math.max(0, start - performance.now()));
    return () => { clearTimeout(timer); entrances.forEach(a => a.cancel()); };
  }, [view, start]);

  useLayoutEffect(() => {
    if (!enabled) return;
    const bar = body.current!.querySelector(".timer i")!;
    const remaining = Math.max(0, deadline - performance.now());
    const drain = bar.animate([{ transform: `scaleX(${remaining / view.timeLimitMs})` }, { transform: "scaleX(0)" }], { duration: remaining, fill: "both" });
    const hurry = bar.animate([{ background: "#fff" }, { background: "#fff", offset: .72 }, { background: "var(--sun)" }], { duration: remaining, fill: "both" });
    const timers = [window.setTimeout(() => void submit(null), remaining)];
    for (const left of [3000, 2000, 1000]) if (remaining > left) timers.push(window.setTimeout(() => haptic("tick"), remaining - left));
    return () => { timers.forEach(clearTimeout); drain.pause(); hurry.pause(); };
  }, [deadline, enabled, submit, view]);

  useLayoutEffect(() => {
    if (!result) return;
    const el = body.current!;
    revealEffects(el, app.root, result.correct);
    const hiding = [...el.querySelectorAll<HTMLElement>(".answer-slot[aria-hidden]")];
    void Promise.all(hiding.map(slot => animate(slot,
      [{ height: slot.offsetHeight + "px", paddingBottom: "16px", opacity: 1 }, { height: "0px", paddingBottom: "0px", opacity: 0 }],
      { duration: 140, easing: ease.glide }))).then(() => { if (body.current) setSettled(true); });
  }, [result, app.root]);

  const theirs = result?.opponent?.choice;
  const length = view.question.length;
  return <div className="play-body" ref={body}>
    <p className="play-subject">{subjectIcon(view.category)}{view.category}</p>
    <Topic turn={turn}/>
    <div className="play-status" role="status">{result ? <Stamp result={result}/> : <div className="timer" role="timer" aria-label="Tid kvar"><i/></div>}</div>
    <p className={`question question--${length <= 42 ? "short" : length <= 80 ? "medium" : "long"}`}>{view.question}</p>
    <div className="answers">{view.options.map((text, i) => {
      const picked = i === choice && !result?.timedOut;
      const right = i === result?.correctChoice;
      const wrong = picked && result && !right;
      const hide = !!result && !picked && !right && i !== theirs;
      if (hide && settled) return null;
      const state = right ? " is-right" : wrong ? " is-wrong" : picked ? " is-picked is-pressed" : "";
      return <div className="answer-slot" key={i} aria-hidden={hide || undefined} style={hide ? { overflow: "hidden" } : undefined}>
        <button type="button" className={"btn answer" + state} disabled={!enabled} onClick={() => submit(i)}>
          <span>{text}</span>
          <span className="answer-tail">
            {i === theirs && source.opponentName && avatar(source.opponentName, 30, source.opponentName + " svarade detta")}
            {(right || wrong) && <span className="answer-icon">{svg(right ? icons.check : icons.cross, 3.2)}</span>}
          </span>
        </button>
      </div>;
    })}</div>
    {result && settled && <Facts source={source} result={result} next={result.done ? source.onFinish : next} />}
  </div>;
}

function Play({ app, source }: { app: App; source: PlaySource }) {
  const [turn, setTurn] = useState<Turn | null>(null);
  const [number, setNumber] = useState(0);
  const [marks, setMarks] = useState(source.marks);
  const [score, setScore] = useState(source.score);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    void source.reveal().then(view => {
      if (active) setTurn({ view, start: performance.now() + view.startsAt - view.serverNow });
    }).catch(error => {
      if (active) { console.error(error); source.onQuit(); }
    });
    return () => { active = false; };
  }, [source, number]);

  const color = turn ? categoryColor(turn.view.category) : source.color;
  const prior = useRef(color);
  const flood = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const overlay = flood.current;
    const before = prior.current;
    prior.current = color;
    if (before === color || !overlay || reducedMotion()) return;
    const { x, y } = touchPoint();
    overlay.style.background = before;
    const transition = overlay.animate([{ clipPath: `circle(140% at ${x}px ${y}px)` }, { clipPath: `circle(0 at ${x}px ${y}px)` }],
      { duration: 160, easing: ease.glide, fill: "forwards" });
    return () => transition.cancel();
  }, [color]);

  const verdict = useCallback((index: number, correct: boolean) => {
    setMarks(last => last.map((mark, i) => i === index ? (correct ? "right" : "wrong") : mark));
    if (correct) setScore(old => old + 1);
  }, []);

  return <section className="screen play" ref={root} style={stage(color)}>
    <div className="play-flood" ref={flood}/>
    <header className="topbar play-top">
      {iconButton(icons.close, "Avsluta", source.onQuit)}
      <div className="pips" role="img" aria-label="Framsteg">
        {marks.map((mark, i) => <span key={i} className={`pip${mark ? " is-" + mark : i === turn?.view.index ? " is-current" : ""}`}/>)}
      </div>
      <div className="play-score"><b>{score}</b>rätt</div>
    </header>
    {turn && <Question key={turn.view.index} app={app} source={source} turn={turn} onVerdict={verdict} next={() => setNumber(n => n + 1)} />}
  </section>;
}

export function playScreen(app: App, source: PlaySource): Screen {
  return <Play app={app} source={source} />;
}
