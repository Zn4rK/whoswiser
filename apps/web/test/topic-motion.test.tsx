import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ANSWER_TIME_MS, TOPIC_INTRO_MS, type RoomView } from "@whoswiser/shared";
import { questionPhase, remainingTime, topicPlacement } from "../src/room/topic-motion";
import { Stage } from "../src/room/views";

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

  it("pairs a single accessible counter with the same folded card on phone and TV", () => {
    for (const you of ["Liv", null]) {
      const open = render(4000, { you });
      const closed = render(0, { you, phase: "reveal", correctChoice: 2 });
      for (const html of [open, closed]) {
        expect(html).toContain('class="sofa-sr-only">Fråga 1 av 10</span>');
        expect(html).toContain('<span aria-hidden="true"><b>1</b> / 10</span>');
        expect(html).toContain('data-tone="mint"');
        expect(html).not.toMatch(/sofa-track|sofa-lamps/);
      }
      expect(open).toContain('sofa-timer urgent');
      expect(closed).not.toContain('role="timer"');
      expect(closed).toContain('aria-label="Frågan är stängd"');
    }
  });

  it("keeps the topic at reconnect, during private feedback and on the public TV reveal", () => {
    for (const html of [
      render(5000), render(5000, { choice: 2, yourAnswerCorrect: true }),
      render(0, { phase: "reveal", you: null, correctChoice: 2 }),
    ]) {
      expect(html).toContain('data-started="true"');
      expect(html).toContain('aria-label="Romarriket och kristendomen"');
      expect(html).toContain('class="sofa-underline"');
    }
  });

  it("centers the moving topic and keeps a two-line title within a 320px phone", () => {
    const stage = { top: 20, left: 20, width: 280, height: 508 };
    const label = { left: 55, top: 68, width: 210, height: 28 };
    const title = { left: 60, top: 100, width: 200, height: 48 };
    const p = topicPlacement(stage, label, title, 568);
    expect(p.titleScale).toBeGreaterThan(1);
    expect(p.titleScale * title.width).toBeLessThanOrEqual(stage.width);
    expect(p.labelScale * label.width).toBeLessThanOrEqual(stage.width);
    const center = title.top + title.height / 2 + p.dy;
    expect(center).toBeCloseTo(568 * .44);
    expect(label.top + p.labelY + label.height * (1 + p.labelScale) / 2)
      .toBeLessThan(center - p.titleScale * title.height / 2);
  });
});
