import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { LanguageContext } from "../src/locale";
import { describe, expect, it, vi } from "vitest";
import { ANSWER_TIME_MS, TOPIC_INTRO_MS, type RoomView } from "@whoswiser/shared";
import { questionPhase, remainingTime, topicPlacement } from "../src/room/topic-motion";
import { topicProgress } from "../src/ui/topic-art";
import { Board, Stage } from "../src/room/views";
import { playerVerdict, playPoint, pointPath, priorRun } from "../src/room/feedback";

const duration = ANSWER_TIME_MS;
const renderSwedish = (page: ReactNode) => renderToStaticMarkup(<LanguageContext value="sv">{page}</LanguageContext>);
const room: RoomView = {
  code: "ABCDEF", game: 1, index: 0, total: 10, phase: "question", serverNow: 0,
  players: [{ name: "Liv", score: 0 }], answered: 0, you: "Liv", choice: null,
  correctChoice: null, yourAnswerCorrect: null,
  question: {
    round: 0, index: 0, total: 10, category: "Historia", topic: "Romarriket och kristendomen",
    question: "Vilket år?", options: ["61", "212", "313", "403"],
    serverNow: 0, startsAt: TOPIC_INTRO_MS, timeLimitMs: duration,
  },
};

describe("Soffquiz scores", () => {
  function results(scores: number[], you: string | null) {
    return renderSwedish(<Board tv={you === null} room={{ ...room, phase: "finished", question: null,
      players: scores.map((score, i) => ({ name: "Player" + i, score })), you }} />);
  }

  it("uses competition ranks for ties and marks the player's row outside the top five", () => {
    const html = results([8, 8, 7, 6, 6, 5, 4], "Player6");
    expect(html).toContain("Delad seger!");
    expect(html.match(/data-place="\d+"/g)).toEqual([1, 1, 3, 4, 4, 6, 7].map(n => 'data-place="' + n + '"'));
    expect(html).toContain("Player6</span><small>Du</small>");
    expect(html).toContain("Player5");
    const tv = results([8, 8, 7, 6, 6, 5, 4], null);
    expect(tv).toContain('data-extra="2"');
    expect(tv.match(/data-place=/g)).toHaveLength(5);
  });

  it("keeps the TV public and handles empty rooms", () => {
    expect(results([2, 1], "Player0")).toContain("Du vann!");
    expect(results([2, 1], null)).toContain("Player0 vinner!");
    expect(results([], null)).toContain("Quizet är slut!");
  });

  it("announces real awards, ties and the personal score beyond the podium", () => {
    const html = renderSwedish(<Board tv={false} room={{ ...room, phase: "finished", question: null,
      players: ["Kim", "Mira", "Noel", "Liv"].map((name, score) => ({ name, score: 4 - score })),
      awards: [
        { kind: "fastest", value: 1430, names: ["Kim", "Noel"] },
        { kind: "upset", value: 2, names: ["Liv"] },
      ] }} />);
    expect(html.match(/data-step="true"/g)).toHaveLength(3);
    expect(html).toContain("Kim &amp; Noel");
    expect(html).toContain("1,43 s");
    expect(html).toContain("Ensam rätt 2 gånger");
    expect(html).toContain("Liv</span><small>Du</small>");
    expect(results([1, 0], null)).not.toContain("sofa-awards");
  });
});

function render(remaining: number, patch: Partial<RoomView> = {}, pending: number | null = null, run = 0) {
  return renderSwedish(<Stage room={{ ...room, ...patch }} tv={patch.you === null}
    deadline={performance.now() + remaining} answer={() => {}} onTick={() => {}} pendingAnswer={pending} run={run} />);
}

describe("Personal feedback", () => {
  const first = { ...room, choice: 1, yourAnswerCorrect: true };
  const second = { ...first, index: 1 };
  const third = { ...first, index: 2 };

  it("counts consecutive questions once, including private answers and reconnects", () => {
    const run = priorRun(second, { room: first, run: 0 });
    expect(run).toBe(1);
    const reveal = { ...second, phase: "reveal" as const, correctChoice: second.choice };
    expect(priorRun(reveal, { room: second, run })).toBe(1);
    expect(priorRun(third, { room: reveal, run })).toBe(2);
    expect(priorRun(third, { room: third, run: 2 })).toBe(2);
    expect(priorRun(third)).toBe(0);
    for (const patch of [{ yourAnswerCorrect: false }, { yourAnswerCorrect: null },
      { choice: null }, { game: 2 }, { index: 0 }, { you: null }, { code: "DEFABC" }]) {
      expect(priorRun(third, { room: { ...second, ...patch }, run })).toBe(0);
    }
    expect(playerVerdict({ ...first, you: null })).toBeNull();
  });

  it("shows a private point on confirmation and celebrates from the third answer", () => {
    const normal = render(4000, second, null, 1);
    expect(normal).toContain('class="sofa-flight" aria-hidden="true"');
    expect(normal).not.toContain("sofa-run");
    const streak = render(4000, third, null, 2);
    expect(streak).toContain('data-reaction="cheer"');
    expect(streak).toContain('aria-label="Rätt! +1 poäng. 3 i rad!"');
    expect(streak.split('class="sofa-flight"')[1]?.match(/<i><\/i>/g)).toHaveLength(10);
    for (const html of [
      render(4000, {}, 1, 2), render(4000, { ...third, yourAnswerCorrect: false }, null, 2),
      render(4000, { ...third, you: null }, null, 2),
      render(0, { ...third, you: null, phase: "reveal", correctChoice: 1 }, null, 2),
    ]) expect(html).not.toMatch(/sofa-flight|sofa-run|i rad!|data-reaction="cheer"/);
  });

  it("keeps the warning beside the live clock, only while waiting for an answer", () => {
    for (const you of [null, "Liv"]) {
      expect(render(4800, { you })).toContain('data-reaction="worry"');
      expect(render(6100, { you })).not.toContain('data-reaction="worry"');
      expect(render(-1, { you })).not.toContain('data-reaction="worry"');
    }
    expect(render(1000, first)).not.toContain('data-reaction="worry"');
    expect(render(1000, {}, 0)).not.toContain('data-reaction="worry"');
  });

  it("measures badge centres relative to the scrolled stage on either side", () => {
    const layer = { left: 16, top: -50, width: 320, height: 700 };
    const choice = { left: 30, top: 84, width: 40, height: 40 };
    const pill = { left: 144, top: 415, width: 24, height: 24 };
    const path = pointPath(layer, choice, pill);
    expect(path.from).toEqual({ x: 34, y: 154 });
    expect(path.to).toEqual({ x: 140, y: 477 });
    expect(pointPath(layer, pill, choice).from).toEqual(path.to);
    expect(path.via.y).toBeLessThan((path.from.y + path.to.y) / 2);
  });

  it("skips the transfer for reduced motion and cancels all particles if preferences change", () => {
    const motion = Object.assign(new EventTarget(), { matches: true });
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ cancel }));
    const rect = () => ({ left: 10, top: 10, width: 30, height: 30 });
    const layer = {
      animate, getBoundingClientRect: rect,
      parentElement: { querySelector: () => ({ getBoundingClientRect: rect }) },
      querySelector: () => ({ animate }), querySelectorAll: () => [{ animate }, { animate }],
    } as unknown as HTMLElement;
    vi.stubGlobal("document", { hidden: false });
    vi.stubGlobal("window", Object.assign(new EventTarget(), { matchMedia: () => motion }));
    try {
      expect(playPoint(layer)).toBeUndefined();
      expect(animate).not.toHaveBeenCalled();
      motion.matches = false;
      const cleanup = playPoint(layer);
      expect(animate).toHaveBeenCalledTimes(3);
      motion.matches = true;
      motion.dispatchEvent(new Event("change"));
      expect(cancel).toHaveBeenCalledTimes(3);
      cleanup?.();
    } finally { vi.unstubAllGlobals(); }
  });
});

describe("Soffquiz topic intro", () => {
  it("uses the question clock for category gestures and holds the last pose on reconnect", () => {
    const opens = 3000;
    expect(topicProgress(0, opens)).toBe(0);
    expect(topicProgress(opens - TOPIC_INTRO_MS, opens)).toBe(0);
    expect(topicProgress(opens - TOPIC_INTRO_MS / 2, opens)).toBe(.5);
    expect(topicProgress(opens, opens)).toBe(1);
    expect(topicProgress(opens + duration, opens)).toBe(1);
  });

  it("reserves the 3D resting pose before animation is available on either screen", () => {
    for (const you of [null, "Liv"]) {
      for (const topic of ["Historia", "Romarriket"]) {
        const html = render(duration + TOPIC_INTRO_MS, { you, question: { ...room.question!, topic } });
        expect(html.match(/class="subject-icon"/g)).toHaveLength(1);
        expect(html).toContain('data-still="historia"');
        expect(html).toContain("topic-posters.webp");
        expect(html).not.toContain("<canvas");
      }
    }
  });

  it("reserves the entire answer time and opens exactly at the start, excluding the deadline", () => {
    const deadline = TOPIC_INTRO_MS + duration;
    expect(remainingTime(0, deadline, duration)).toBe(duration);
    expect(questionPhase(TOPIC_INTRO_MS - .01, deadline, duration)).toBe("intro");
    expect(questionPhase(TOPIC_INTRO_MS, deadline, duration)).toBe("open");
    expect(questionPhase(deadline - .01, deadline, duration)).toBe("open");
    expect(questionPhase(deadline, deadline, duration)).toBe("expired");
    expect(remainingTime(deadline + 1, deadline, duration)).toBe(0);
  });

  it("reserves the layout while protecting hidden answers and never counts down from 21", () => {
    const intro = render(duration + TOPIC_INTRO_MS);
    expect(intro).toContain('data-started="false"');
    expect(intro).toContain('role="timer" aria-label="20 sekunder kvar"');
    expect(intro).toContain('class="sofa-seconds" aria-hidden="true">20</span>');
    expect(intro).toContain('class="sofa-options" aria-hidden="true"');
    expect(intro.match(/<button[^>]+disabled/g)).toHaveLength(4);
    expect(render(-1).match(/<button[^>]+disabled/g)).toHaveLength(4);
    const picked = render(5000, {}, 0);
    expect(picked).toContain("Svar valt");
    expect(picked.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(picked).not.toMatch(/answer-hit|sofa-option (right|wrong)|data-correct=/);
    expect(render(5000)).not.toContain("disabled");
  });

  it("pairs a single accessible counter with the same question panel on phone and TV", () => {
    for (const you of ["Liv", null]) {
      const open = render(4000, { you });
      const closed = render(0, { you, phase: "reveal", correctChoice: 2 });
      for (const html of [open, closed]) {
        expect(html).toContain('class="sofa-sr-only">Fråga 1 av 10</span>');
        expect(html).toContain('<span aria-hidden="true"><b>1</b> / 10</span>');
        expect(html).toContain('class="sofa-question"><div class="sofa-paper" aria-hidden="true"');
        expect(html).not.toContain("data-tone=");
        expect(html).not.toMatch(/sofa-track|sofa-lamps/);
      }
      expect(open).toContain('sofa-timer urgent');
      expect(closed).not.toContain('role="timer"');
      expect(closed).toContain('aria-label="Frågan är stängd"');
    }
  });

  it("keeps a player's colour after a lead change and shows the guest outside the top three", () => {
    const players = ["Alex", "Mira", "Otto", "Liv"].map((name, i) => ({ name, score: 3 - i, choice: 1 }));
    const live = render(4000, { you: null, players });
    const after = render(0, { you: null, phase: "reveal", players: [players[1]!, players[0]!, ...players.slice(2)], correctChoice: 1 });
    const tag = 'style="background-color:var(--colors-mint)" data-self="false"><span class="score-name">Alex';
    expect(live).toContain(tag);
    expect(after).toContain(tag);
    expect(after).toContain('class="score-name">Liv');
    expect(render(0, { phase: "reveal", players, correctChoice: 1 })).toContain('class="score-name">Liv (du)');
    expect(render(4000, { players })).not.toContain('class="score-name"');
  });

  it("adds a confirmed point only until the shared scores include it", () => {
    const before = { players: [{ name: "Liv", score: 2 }] };
    const locked = { ...before, choice: 2, yourAnswerCorrect: true };
    const reveal = { ...locked, phase: "reveal" as const, correctChoice: 2, players: [{ name: "Liv", score: 3, choice: 2 }] };
    expect(render(4000, before, 2)).toContain("<b>2 p</b>");
    expect(render(4000, locked)).toContain("<b>3 p</b>");
    expect(render(0, reveal)).toContain("<b>3 p</b>");
    expect(render(0, { ...reveal, you: null })).not.toContain('class="sofa-me"');
  });

  it("keeps a factual note without metadata and drops empty fact boxes", () => {
    const details = { explanation: "En kort förklaring.", difficulty: null, source: null };
    expect(render(4000, { choice: 0, details })).toContain(details.explanation);
    expect(render(4000, { choice: 0, details: { ...details, explanation: "" } })).not.toContain('class="sofa-fact"');
  });

  it("uses the saved personal time under the question, keeping facts and links in one place", () => {
    const details = {
      explanation: "En kort förklaring.", difficulty: "medium" as const,
      source: { title: "Museet", url: "https://example.com/kalla" },
    };
    const answered = { choice: 0, yourAnswerCorrect: false, yourElapsedMs: 1432, details };
    for (const html of [render(4000, answered), render(1, answered),
      render(0, { ...answered, phase: "reveal", correctChoice: 2 })]) {
      expect(html).toContain("Din svarstid · 1,4 s");
      expect(html.match(/Din svarstid/g)).toHaveLength(1);
      expect(html.match(/En kort förklaring/g)).toHaveLength(1);
      expect(html.indexOf("Din svarstid")).toBeGreaterThan(html.indexOf("</h1>"));
      expect(html.indexOf("Din svarstid")).toBeLessThan(html.indexOf(details.explanation));
      expect(html.indexOf(details.explanation)).toBeLessThan(html.indexOf('class="sofa-options"'));
      expect(html).toContain("Medel");
      expect(html.match(/Källa · Museet/g)).toHaveLength(1);
    }
    expect(render(4000, answered)).not.toContain("svarade rätt");
    expect(render(0, { ...answered, phase: "reveal", correctChoice: 2 })).toContain("0 av 1 svarade rätt");
    expect(render(1000, { choice: 1, yourElapsedMs: 0 })).toContain("Din svarstid · 0,0 s");
    expect(render(1000, { choice: 1, yourElapsedMs: 1450 })).toContain("Din svarstid · 1,5 s");
    expect(render(1000, { choice: 1, details })).not.toContain("Din svarstid");
  });

  it("hides private feedback until a confirmed choice and never times a missed answer or the TV", () => {
    const details = { explanation: "Förklaringen.", difficulty: "hard" as const, source: null };
    const pending = { details, yourElapsedMs: 1532 };
    for (const html of [render(4000, pending), render(4000, pending, 2), render(-1, pending),
      render(4000, { ...pending, you: null, choice: 2 })]) {
      expect(html).not.toMatch(/Din svarstid|Förklaringen|Svår|sofa-answer-note/);
    }
    const reveal = { ...pending, phase: "reveal" as const, correctChoice: 1 };
    const missed = render(0, reveal);
    expect(missed).toContain("Tiden är ute");
    expect(missed).toContain('class="sofa-explanation"');
    expect(missed).not.toContain("Din svarstid");
    const tv = render(0, { ...reveal, you: null, choice: 2 });
    expect(tv).not.toMatch(/Din svarstid|sofa-answer-note/);
    expect(tv.match(/Förklaringen/g)).toHaveLength(1);
    for (const html of [tv, missed]) {
      expect(html.match(/data-still="teknik-och-uppfinningar"/g)).toHaveLength(1);
    }
    expect(tv.indexOf(details.explanation)).toBeGreaterThan(tv.indexOf('class="sofa-summary"'));
  });

  it("only gives the player a verdict after the answer has been checked", () => {
    expect(render(5000, {}, 1)).not.toContain("data-correct");
    expect(render(5000, { choice: 1 })).not.toContain("data-correct");
    expect(render(5000, { choice: 1, yourAnswerCorrect: false })).toContain('data-correct="false"');
    expect(render(5000, { choice: 2, yourAnswerCorrect: true })).toContain('data-correct="true"');
    expect(render(0, { choice: 2, phase: "reveal", correctChoice: 2 })).toContain('data-correct="true"');
    expect(render(0, { you: null, phase: "reveal", correctChoice: 2 })).not.toContain("data-correct");
  });

  it("reacts to a checked answer only, keeping the player's result personal at reveal", () => {
    const reveal = { phase: "reveal" as const, correctChoice: 2 };
    const right = render(5000, { choice: 2, yourAnswerCorrect: true });
    const wrong = render(0, { ...reveal, choice: 1 });
    const tv = render(0, { ...reveal, you: null });
    for (const html of [render(5000, {}, 2), render(5000, { choice: 1 }), render(0, reveal), tv]) {
      expect(html).not.toContain("data-reaction");
    }
    expect(right).toContain('data-reaction="wave"');
    expect(right).toContain("Rätt! +1 poäng");
    expect(wrong).toContain('data-reaction="shy"');
    expect(wrong).toContain("Fel svar");
    expect(wrong).not.toContain("sofa-flash");
    for (const html of [right, tv]) expect(html.match(/sofa-flash/g)).toHaveLength(1);
  });

  it("keeps the topic at reconnect, during private feedback and on the public TV reveal", () => {
    for (const html of [
      render(5000), render(5000, { choice: 2, yourAnswerCorrect: true }),
      render(0, { phase: "reveal", you: null, correctChoice: 2 }),
    ]) {
      expect(html).toContain('data-started="true"');
      expect(html).toContain('aria-label="Romarriket och kristendomen"');
      expect(html).toContain('class="sofa-category">Historia</span>');
      expect(html).not.toContain('sofa-underline');
    }
  });

  it("reveals individual name tags only after closing, including missed answers", () => {
    const players = [
      { name: "Liv", score: 1, choice: 1 }, { name: "Linn", score: 1, choice: 1 },
      { name: "Lou", score: 0, choice: null },
    ];
    expect(render(5000, { players, choice: 1, yourAnswerCorrect: true })).not.toContain('class="sofa-pick"');
    const page = render(0, { phase: "reveal", players, correctChoice: 1, choice: 1 });
    expect(page.match(/class="sofa-pick"/g)).toHaveLength(3);
    expect(page).toContain('data-self="true">Liv (du)');
    expect(page).toContain('data-self="false">Linn');
    expect(page.indexOf("Inget svar")).toBeLessThan(page.indexOf('data-self="false">Lou'));
    const tv = render(0, { phase: "reveal", players, correctChoice: 1, you: null });
    expect(tv).not.toContain(" (du)");
    expect(tv).toContain("Inget svar");
    expect(tv).not.toContain('class="sofa-player-window"');
    expect(page).toContain('class="sofa-player-window"');
  });

  it("only labels a repeated category once, keeping the icon and the spoken title", () => {
    const html = render(4000, { question: { ...room.question!, topic: "Historia" } });
    expect(html).toContain('class="sofa-topic sofa-category" role="heading" aria-level="2" aria-label="Historia"');
    expect(html).toContain('class="subject-icon"');
    expect(html).not.toContain('sofa-label');
    expect(html).not.toContain("Kategori");
  });

  it("starts a left-aligned two-line header in view on a 320px phone", () => {
    const stage = { top: 20, left: 20, width: 280, height: 508 };
    const heading = { left: 36, top: 88, width: 210, height: 52 };
    const p = topicPlacement(stage, heading, 568);
    expect(p.scale).toBeGreaterThan(1);
    expect(p.scale * heading.width).toBeLessThanOrEqual(stage.width);
    expect(heading.left + heading.width / 2 + p.dx).toBeCloseTo(160);
    expect(heading.top + heading.height / 2 + p.dy).toBeCloseTo(568 * .44);
  });
});
