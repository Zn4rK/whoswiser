import { TOPIC_INTRO_MS, type AnswerRequest, type AnswerResult, type Mark, type QuestionView, type ReportRequest, type ReportResult } from "@klokduell/shared";
import type { App, Screen } from "../app";
import { touchPoint } from "../app";
import type { PlayResult } from "../backend/types";
import { avatar, button, iconButton } from "../ui/components";
import { h, icons, svg } from "../ui/dom";
import { haptic } from "../ui/haptics";
import { animate, burst, ease, reducedMotion } from "../ui/motion";
import { categoryColor } from "../ui/theme";
import { openReportSheet } from "./report";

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

function statRow(result: AnswerResult): HTMLElement | null {
  if (!result.stats) return null;
  const share = result.stats.correctShare;
  return h(
    "p.stat",
    h(`span.level.level--${result.stats.difficulty}`, DIFFICULTY[result.stats.difficulty]),
    h("span", statLine(result)),
    share == null ? null : h("span.stat-bar", { "aria-hidden": "true" }, h("i", { style: { width: `${Math.round(share * 100)}%` } })),
  );
}

const FIT_SIZES = [84, 76, 68, 60, 52, 46, 40];
const SMALL_SIZE = 27;

export function playScreen(app: App, source: PlaySource): Screen {
  let alive = true;
  let stageColor = source.color;
  const timeouts: number[] = [];
  const later = (run: () => void, ms: number) => timeouts.push(window.setTimeout(run, ms));

  const pips = h("div.pips", { role: "img", "aria-label": "Framsteg" }, source.marks.map((m) => h(`span.pip${m ? `.is-${m}` : ""}`)));
  const scoreEl = h("b", source.score);
  const body = h("div.play-body");
  const el = h(
    "section.screen.play",
    { style: { "--stage": stageColor } },
    h("header.topbar.play-top", iconButton(icons.close, "Avsluta", source.onQuit), pips, h("div.play-score", scoreEl, "rätt")),
    body,
  );

  /** Lights the stage in a new colour, spreading from where the thumb last was. */
  function relight(color: string, intro: boolean) {
    if (color === stageColor) return;
    if (!intro) {
      stageColor = color;
      el.style.setProperty("--stage", color);
      return;
    }
    const { x, y } = touchPoint();
    const flood = h("div.play-flood", { style: { background: color } });
    el.prepend(flood);
    void animate(flood, [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(140% at ${x}px ${y}px)` }], { duration: 180 }).then(() => {
      stageColor = color;
      el.style.setProperty("--stage", color);
      flood.remove();
    });
  }

  function buildTopic(text: string, meta: string) {
    const words = text.split(/\s+/).map((word) => h("span.topic-word", word));
    const big = h("h1.topic.topic--big", h("p.topic-meta", meta));
    const flow = h("span.topic-line", { style: { "white-space": "normal", overflow: "visible" } }, words);
    big.append(flow);
    body.append(big);
    // Largest size where every word fits; two lines are preferred, three allowed when needed.
    const fits = (candidate: number, maxLines: number) => {
      big.style.fontSize = `${candidate}px`;
      const rows = new Map<number, string>();
      for (const word of words) rows.set(word.offsetTop, (rows.get(word.offsetTop) ?? "") + word.textContent);
      const orphan = rows.size > 1 && [...rows.values()].some((row) => row.length < 2);
      return rows.size <= maxLines && !orphan && words.every((w) => w.offsetWidth <= body.clientWidth);
    };
    const size = FIT_SIZES.slice(0, 5).find((s) => fits(s, 2)) ?? FIT_SIZES.find((s) => fits(s, 3)) ?? FIT_SIZES.at(-1)!;
    big.style.fontSize = `${size}px`;
    // Freeze the line breaks so the big and the small rendering wrap identically.
    const lines = new Map<number, HTMLElement[]>();
    for (const word of words) lines.set(word.offsetTop, [...(lines.get(word.offsetTop) ?? []), word]);
    flow.remove();
    const rule = h("span.topic-rule");
    big.append(...[...lines.values()].map((line) => h("span.topic-line", line)), rule);
    const small = h(
      "h1.topic.topic--small",
      { style: { "font-size": `${SMALL_SIZE}px` } },
      [...lines.values()].map((line) => h("span.topic-line", line.map((w) => h("span.topic-word", w.textContent)))),
      h("span.topic-rule"),
    );
    return { big, small, words, rule, scale: SMALL_SIZE / size, meta: big.querySelector<HTMLElement>(".topic-meta")! };
  }

  async function ask(view: QuestionView): Promise<AnswerResult> {
    if (!alive) throw new Error("left");
    // A resumed question has already spent some of its time on the server.
    const lead = view.startsAt - view.serverNow;
    const clockStart = performance.now() + lead;
    const intro = lead >= TOPIC_INTRO_MS && !reducedMotion();
    relight(categoryColor(view.category), intro);
    el.scrollTop = 0;
    body.replaceChildren();
    [...pips.children].forEach((pip, i) => pip.classList.toggle("is-current", i === view.index));

    const topic = buildTopic(view.topic, `Fråga ${view.index + 1} av ${view.total}`);
    const timerFill = h("i");
    const timer = h("div.timer", { role: "timer", "aria-label": "Tid kvar" }, timerFill);
    const status = h("div.play-status", { role: "status" }, timer);
    const length = view.question.length;
    const question = h(`p.question.question--${length <= 42 ? "short" : length <= 80 ? "medium" : "long"}`, view.question);
    const answers = view.options.map((text) => h("button.btn.answer", { type: "button", disabled: true }, h("span", text), h("span.answer-tail")));
    const slots = answers.map((answer) => h("div.answer-slot", answer));
    const after = h("div.after");
    body.append(topic.small, status, question, h("div.answers", slots), after);

    // Schedule everything against one clock. Entrance effects must release the
    // answer buttons before the first possible tap, including on slow frames.
    const budget = clockStart - performance.now() - 35;
    const entrances: Animation[] = [];
    if (intro && budget > 100) {
      const from = topic.big.getBoundingClientRect();
      const to = topic.small.getBoundingClientRect();
      const land = `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${topic.scale})`;
      void animate(topic.meta, [{ opacity: 0.86 }, { opacity: 0 }], { duration: budget * 0.12, delay: budget * 0.30 });
      topic.words.forEach((word, i) => {
        void animate(word, [{ transform: "translateY(105%) rotate(5deg)" }, { transform: "none" }], {
          duration: budget * 0.23, delay: budget * 0.12 * i / topic.words.length, easing: ease.spring,
        });
      });
      void animate(topic.rule, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: budget * 0.2, delay: budget * 0.14 });
      void animate(topic.big, [{ transform: "none" }, { transform: land }], { duration: budget * 0.39, delay: budget * 0.36, easing: ease.soft });
      const enter = (node: HTMLElement, delay: number) => {
        entrances.push(node.animate(
          [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
          { duration: budget * 0.24, delay: budget * delay, easing: ease.glide, fill: "backwards" },
        ));
      };
      enter(question, 0.56);
      enter(timer, 0.62);
      answers.forEach((answer, i) => enter(answer, 0.64 + i * 0.04));
    } else {
      topic.big.remove();
      topic.small.style.visibility = "visible";
    }

    const wait = clockStart - performance.now();
    if (wait > 0) await new Promise<void>((resolve) => later(resolve, wait));
    if (!alive) throw new Error("left");
    entrances.forEach((animation) => animation.cancel());
    topic.big.remove();
    topic.small.style.visibility = "visible";
    const remaining = Math.max(0, view.timeLimitMs - Math.max(0, performance.now() - clockStart));
    const drain = timerFill.animate([{ transform: `scaleX(${remaining / view.timeLimitMs})` }, { transform: "scaleX(0)" }], { duration: remaining, fill: "both" });
    const hurry = timerFill.animate([{ background: "#fff" }, { background: "#fff", offset: 0.72 }, { background: "var(--sun)" }], { duration: remaining, fill: "both" });
    for (const left of [3000, 2000, 1000]) if (remaining > left) later(() => haptic("tick"), remaining - left);

    const choice = remaining === 0 ? null : await new Promise<number | null>((resolve) => {
      later(() => resolve(null), remaining);
      answers.forEach((answer, i) => {
        answer.disabled = false;
        answer.addEventListener("click", () => resolve(i), { once: true });
      });
    });
    timeouts.splice(0).forEach(clearTimeout);
    drain.pause();
    hurry.pause();
    answers.forEach((answer) => (answer.disabled = true));
    if (choice !== null) {
      haptic("tap");
      answers[choice]!.classList.add("is-picked", "is-pressed");
    }

    const result = await source.answer({ round: view.round, index: view.index, choice });
    if (!alive) throw new Error("left");
    if (result.timedOut && choice !== null) answers[choice]!.classList.remove("is-picked");
    await showOutcome(result, result.timedOut ? null : choice, { answers, slots, status, after }, view);
    return result;
  }

  interface Parts {
    answers: HTMLButtonElement[];
    slots: HTMLElement[];
    status: HTMLElement;
    after: HTMLElement;
  }

  async function showOutcome(result: PlayResult, choice: number | null, parts: Parts, view: QuestionView): Promise<void> {
    const { answers, slots, status, after } = parts;
    const correct = answers[result.correctChoice]!;
    const tail = (answer: HTMLElement) => answer.querySelector(".answer-tail")!;
    haptic(result.correct ? "right" : "wrong");

    answers.forEach((answer) => answer.classList.remove("is-pressed"));
    correct.classList.remove("is-picked");
    correct.classList.add("is-right");
    const check = h("span.answer-icon", svg(icons.check, 3.2));
    tail(correct).append(check);
    void animate(check, [{ transform: "scale(0.8) rotate(-12deg)" }, { transform: "none" }], { duration: 170, easing: ease.spring });
    void animate(correct, [{ transform: "scale(1)" }, { transform: "scale(1.045)" }, { transform: "scale(1)" }], { duration: 200, easing: ease.glide });

    if (choice !== null && !result.correct) {
      const picked = answers[choice]!;
      picked.classList.replace("is-picked", "is-wrong");
      tail(picked).append(h("span.answer-icon", svg(icons.cross, 3.2)));
      void animate(picked, { transform: ["translateX(0)", "translateX(-9px)", "translateX(8px)", "translateX(-5px)", "translateX(3px)", "translateX(0)"] }, { duration: 200 });
    }
    if (result.correct) {
      const box = correct.getBoundingClientRect();
      const host = app.root.getBoundingClientRect();
      burst(app.root, box.left - host.left + box.width / 2, box.top - host.top + box.height / 2, ["#fff", "#ffc531", "#12b886", "#17123a"]);
    }

    // Stamp the verdict where the clock was.
    const seconds = (result.elapsedMs / 1000).toLocaleString("sv-SE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const stamp = h(
      `div.stamp${result.correct ? "" : ".stamp--wrong"}`,
      h("b", result.correct ? "Rätt!" : result.timedOut ? "Tiden är ute" : "Fel"),
      result.timedOut ? null : h("span", `${seconds} s`),
    );
    status.replaceChildren(stamp);
    void animate(stamp, [{ transform: "scale(1.12) rotate(4deg)" }, { transform: "none" }], { duration: 175, easing: ease.spring });

    const pip = pips.children[view.index];
    pip?.classList.remove("is-current");
    pip?.classList.add(result.correct ? "is-right" : "is-wrong");
    if (result.correct) {
      scoreEl.textContent = String(Number(scoreEl.textContent) + 1);
      void animate(scoreEl, [{ transform: "scale(1.3)" }, { transform: "none" }], { duration: 185, easing: ease.spring });
    }

    // The opponent's pick, when they have already played this question.
    const theirs = result.opponent?.choice;
    if (source.opponentName && theirs != null) {
      const chip = avatar(source.opponentName, 30);
      chip.setAttribute("aria-label", `${source.opponentName} svarade detta`);
      tail(answers[theirs]!).prepend(chip);
      void animate(chip, [{ transform: "scale(0.8)" }, { transform: "none" }], { duration: 170, easing: ease.spring });
    }

    // Clear away the options nobody chose, making room for the fact and its source.
    const keep = new Set([result.correctChoice, choice, theirs]);
    await Promise.all(
      slots.map((slot, i) => {
        if (keep.has(i)) return null;
        const height = slot.offsetHeight;
        slot.style.overflow = "hidden";
        return animate(slot, [{ height: `${height}px`, paddingBottom: "16px", opacity: 1 }, { height: "0px", paddingBottom: "0px", opacity: 0 }], { duration: 140, easing: ease.glide });
      }),
    );

    if (!alive) throw new Error("left");
    const next = button(result.done ? source.finishLabel : "Nästa fråga", () => {});
    // Every fact can be checked and every question can be flagged, but neither shouts.
    const fact = result.explanation ? h("p.fact", result.explanation) : null;
    const origin = result.source
      ? h("a.source", { href: result.source.url, target: "_blank", rel: "noopener noreferrer" }, "Källa:", h("u", result.source.title))
      : h("span");
    const flag = h("button.flag", { type: "button" }, svg(icons.flag, 2.2), h("span", "Rapportera"));
    flag.addEventListener("click", async () => {
      if (!(await openReportSheet(result.questionId, source.report))) return;
      flag.disabled = true;
      flag.lastElementChild!.textContent = "Rapporterad";
    });
    const links = h("div.after-links", origin, flag);
    after.append(...[fact, statRow(result), links, next].filter((node) => node !== null));
    void animate(after, [{ transform: "translateY(6px)" }, { transform: "none" }], { duration: 120 });
    void result.statsUpdate?.then((stats) => {
      if (!stats || !alive || next.disabled || !after.isConnected) return;
      const row = statRow({ ...result, stats });
      if (row) {
        after.querySelector(".stat")?.remove();
        links.before(row);
      }
    });
    await new Promise<void>((resolve) => next.addEventListener("click", () => {
      next.disabled = true;
      resolve();
    }, { once: true }));
    haptic("tap");
  }

  async function run(): Promise<void> {
    try {
      while (alive) {
        const result = await ask(await source.reveal());
        if (result.done) break;
      }
      if (alive) source.onFinish();
    } catch (error) {
      if (alive) {
        console.error(error);
        source.onQuit();
      }
    }
  }

  return {
    el,
    entered: () => void run(),
    dispose() {
      alive = false;
      timeouts.forEach(clearTimeout);
    },
  };
}
