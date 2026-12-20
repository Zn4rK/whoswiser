import { TOPIC_INTRO_MS } from "@whoswiser/shared";

export function questionPhase(now: number, deadline: number, duration: number) {
  if (now < deadline - duration) return "intro";
  return now < deadline ? "open" : "expired";
}

export function remainingTime(now: number, deadline: number, duration: number) {
  return Math.max(0, Math.min(duration, deadline - now));
}

type Bounds = Pick<DOMRect, "width" | "height" | "top" | "left">;

// Keep the final line breaks throughout. Only the scale and position of each layer change.
export function topicPlacement(stage: Bounds, label: Bounds, title: Bounds, height: number) {
  const width = Math.max(1, stage.width - 12);
  const zoom = (rect: Bounds, limit: number) => Math.max(1, Math.min(limit, width / Math.max(1, rect.width)));
  const labelScale = zoom(label, 1.45);
  const titleScale = zoom(title, height < 400 ? 1.4 : 1.8);
  const center = stage.left + stage.width / 2;
  const dx = center - (title.left + title.width / 2);
  const extra = (titleScale - 1) * title.height / 2 + label.height * .25;
  const dy = Math.max(extra + (labelScale - 1) * label.height, height * .44 - (title.top + title.height / 2));
  return {
    dx, dy, titleScale, labelScale,
    labelY: dy - extra - (labelScale - 1) * label.height / 2,
    ruleY: dy + extra,
  };
}

/** Match the native intro on the document clock, including a late first frame.
 * Read final layout once, after the TV has fitted the question. No frame-by-frame JS. */
export function playTopicIntro(stage: HTMLElement, start: number) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches || !stage.animate || performance.now() >= start) return;
  const label = stage.querySelector<HTMLElement>(".sofa-label")!;
  const topic = stage.querySelector<HTMLElement>(".sofa-topic")!;
  const rule = stage.querySelector<HTMLElement>(".sofa-underline")!;
  const placement = topicPlacement(stage.getBoundingClientRect(), label.getBoundingClientRect(),
    topic.getBoundingClientRect(), window.innerHeight);
  const animations: Animation[] = [];
  const out = "cubic-bezier(.333,1,.667,1)";
  const settle = "cubic-bezier(.3,0,.32,1)";
  function cue(target: Element, begin: number, end: number, from: Keyframe, to: Keyframe, easing = out) {
    const motion = target.animate([from, to], { delay: begin, duration: end - begin, easing, fill: "both" });
    // WAAPI and performance.now() use the same local time origin.
    motion.startTime = start - TOPIC_INTRO_MS;
    animations.push(motion);
  }
  function travel(target: Element, y: number, scale: string) {
    const transform = `translate(${placement.dx}px, ${y}px) scale(${scale})`;
    cue(target, 235, 560, { transform }, { transform: "none" }, settle);
  }
  function rise(target: Element, begin: number, end: number) {
    cue(target, begin, end, { opacity: 0, transform: "translateY(.4em)" }, { opacity: 1, transform: "none" });
  }

  travel(label, placement.labelY, String(placement.labelScale));
  travel(topic, placement.dy, String(placement.titleScale));
  travel(rule, placement.ruleY, "1.65, 1.5");
  cue(label, 0, 130, { opacity: 0 }, { opacity: 1 });
  topic.querySelectorAll("span").forEach((word, i) => rise(word, Math.min(i * 20, 60), 180));
  cue(rule.firstElementChild!, 65, 200, { transform: "scaleX(0)" }, { transform: "none" });
  cue(stage.querySelector(".sofa-paper")!, 375, 560, { opacity: 0 }, { opacity: 1 });
  rise(stage.querySelector("h1")!, 475, 610);
  stage.querySelectorAll(".sofa-option").forEach((option, i) => rise(option, 505 + i * 12, TOPIC_INTRO_MS));
  stage.querySelectorAll(".sofa-timer > *, .sofa-status, .sofa-guests").forEach(el => cue(el, 560, TOPIC_INTRO_MS, { opacity: 0 }, { opacity: 1 }));

  const cancel = () => animations.forEach(animation => animation.cancel());
  reduced.addEventListener?.("change", cancel);
  return () => {
    reduced.removeEventListener?.("change", cancel);
    cancel();
  };
}
