import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ANSWER_TIME_MS, TOPIC_INTRO_MS, type RoomView } from "@whoswiser/shared";
import { questionPhase, remainingTime, topicPlacement } from "../src/room/topic-motion";
import { Board, Stage } from "../src/room/views";

const duration = ANSWER_TIME_MS;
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
    return renderToStaticMarkup(<Board room={{ ...room, phase: "finished", question: null,
      players: scores.map((score, i) => ({ name: "Player" + i, score })), you }} />);
  }

  it("uses competition ranks for ties and marks the player's row outside the top five", () => {
    const html = results([8, 8, 7, 6, 6, 5, 4], "Player6");
    expect(html).toContain("Delad seger!");
    expect(html.match(/data-place="\d+"/g)).toEqual([1, 1, 3, 4, 4, 7].map(n => 'data-place="' + n + '"'));
    expect(html).toContain("Player6</span><small>Du</small>");
    expect(html).not.toContain("Player5");
  });

  it("keeps the TV public and handles empty rooms", () => {
    expect(results([2, 1], "Player0")).toContain("Du vann!");
    expect(results([2, 1], null)).toContain("Player0 vinner!");
    expect(results([], null)).toContain("Quizet är slut!");
  });
});

function render(remaining: number, patch: Partial<RoomView> = {}, pending: number | null = null) {
  return renderToStaticMarkup(<Stage room={{ ...room, ...patch }} tv={patch.you === null}
    deadline={performance.now() + remaining} answer={() => {}} onTick={() => {}} pendingAnswer={pending} />);
}

describe("Soffquiz topic intro", () => {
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
    expect(render(5000, {}, 0)).toContain("Skickar svaret");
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
    expect(after).not.toContain('class="score-name">Liv');
    expect(render(0, { phase: "reveal", players, correctChoice: 1 })).toContain('class="score-name">Liv (du)');
    expect(render(4000, { players })).not.toContain('class="score-name"');
  });

  it("keeps a factual note without metadata and drops empty fact boxes", () => {
    const details = { explanation: "En kort förklaring.", difficulty: null, source: null };
    expect(render(4000, { choice: 0, details })).toContain(details.explanation);
    expect(render(4000, { choice: 0, details: { ...details, explanation: "" } })).not.toContain('class="sofa-fact"');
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
    expect(wrong).toContain('data-reaction="peek"');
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
