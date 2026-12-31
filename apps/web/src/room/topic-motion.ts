import { TOPIC_INTRO_MS } from "@whoswiser/shared";

export function questionPhase(now: number, deadline: number, duration: number) {
  if (now < deadline - duration) return "intro";
  return now < deadline ? "open" : "expired";
}

export function remainingTime(now: number, deadline: number, duration: number) {
  return Math.max(0, Math.min(duration, deadline - now));
}

type Bounds = Pick<DOMRect, "width" | "height" | "top" | "left">;

// Keep the final line breaks and move the row as a unit so the category
// and topic cannot pass through one another on the way to the left inset.
export function topicPlacement(stage: Bounds, heading: Bounds, height: number) {
  const scale = Math.max(1, Math.min(height < 400 ? 1.4 : 1.8, (stage.width - 12) / Math.max(1, heading.width)));
  return {
    dx: stage.left + stage.width / 2 - (heading.left + heading.width / 2),
    dy: Math.max((scale - 1) * heading.height / 2, height * .44 - (heading.top + heading.height / 2)),
    scale,
  };
}

/** Match the native intro on the document clock, including a late first frame.
 * Read final layout once, after the TV has fitted the question. No frame-by-frame JS. */
export function playTopicIntro(stage: HTMLElement, start: number) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches || !stage.animate || performance.now() >= start) return;
  const heading = stage.querySelector<HTMLElement>(".sofa-heading")!;
  const placement = topicPlacement(stage.getBoundingClientRect(), heading.getBoundingClientRect(), window.innerHeight);
  const animations: Animation[] = [];
  const out = "cubic-bezier(.333,1,.667,1)";
  const settle = "cubic-bezier(.3,0,.32,1)";
  function cue(target: Element, begin: number, end: number, from: Keyframe, to: Keyframe, easing = out) {
    const motion = target.animate([from, to], { delay: begin, duration: end - begin, easing, fill: "both" });
    // WAAPI and performance.now() use the same local time origin.
    motion.startTime = start - TOPIC_INTRO_MS;
    animations.push(motion);
  }
  function rise(target: Element, begin: number, end: number) {
    cue(target, begin, end, { opacity: 0, transform: "translateY(.4em)" }, { opacity: 1, transform: "none" });
  }

  const { dx, dy, scale } = placement;
  cue(heading, 235, 560, { transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: "none" }, settle);
  cue(heading, 0, 130, { opacity: 0 }, { opacity: 1 });
  heading.querySelectorAll(".sofa-topic span").forEach((word, i) => rise(word, Math.min(i * 20, 60), 180));
  cue(stage.querySelector(".sofa-paper")!, 375, 560, { opacity: 0 }, { opacity: 1 });
  rise(stage.querySelector("h1")!, 475, 610);
  // The spring settles before the answer clock opens. Never move a live target.
  stage.querySelectorAll(".sofa-option").forEach((option, i) => {
    cue(option, 478 + i * 14, TOPIC_INTRO_MS,
      { opacity: 0, transform: "translateY(.82em) scale(.96)" },
      { opacity: 1, transform: "none" }, "cubic-bezier(.24,1.46,.42,1)");
  });
  stage.querySelectorAll(".sofa-timer > *, .sofa-status, .sofa-guests, .sofa-map-body > *, .sofa-map-rule").forEach(el => cue(el, 560, TOPIC_INTRO_MS, { opacity: 0 }, { opacity: 1 }));

  const cancel = () => animations.forEach(animation => animation.cancel());
  reduced.addEventListener?.("change", cancel);
  return () => {
    reduced.removeEventListener?.("change", cancel);
    cancel();
  };
}
