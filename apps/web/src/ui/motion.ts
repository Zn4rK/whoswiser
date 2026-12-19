/** Motion helpers on top of the Web Animations API. Everything collapses to instant under reduced motion. */
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Samples a damped spring into a CSS `linear()` easing. `bounce` 0 = critically damped, 0.5 = lively. */
function springEasing(bounce: number, points = 36): string {
  const damping = 1 - bounce;
  const omega = 2 * Math.PI;
  const samples: number[] = [];
  for (let i = 0; i <= points; i++) {
    const t = (i / points) * 1.6;
    const value =
      damping >= 1
        ? 1 - Math.exp(-omega * t) * (1 + omega * t)
        : 1 - Math.exp(-damping * omega * t) * (Math.cos(omega * Math.sqrt(1 - damping ** 2) * t) + (damping / Math.sqrt(1 - damping ** 2)) * Math.sin(omega * Math.sqrt(1 - damping ** 2) * t));
    samples.push(Math.round(value * 1000) / 1000);
  }
  samples[points] = 1;
  return `linear(${samples.join(",")})`;
}

const linearSupported = typeof CSS !== "undefined" && CSS.supports("transition-timing-function", "linear(0, 1)");
export const ease = {
  /** Overshoots and settles: things that pop or land. */
  spring: linearSupported ? springEasing(0.42) : "cubic-bezier(0.2, 1.4, 0.4, 1)",
  /** A gentle overshoot for larger surfaces. */
  soft: linearSupported ? springEasing(0.22) : "cubic-bezier(0.2, 1.15, 0.4, 1)",
  glide: "cubic-bezier(0.22, 1, 0.36, 1)",
  in: "cubic-bezier(0.5, 0, 0.9, 0.4)",
};

export interface Motion {
  duration?: number;
  delay?: number;
  easing?: string;
}

/** Animates and resolves when done. The end state is kept (`fill: both`). */
export function animate(el: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes, motion: Motion = {}): Promise<void> {
  const still = reducedMotion();
  const animation = el.animate(keyframes, {
    duration: still ? 1 : (motion.duration ?? 400),
    delay: still ? 0 : (motion.delay ?? 0),
    easing: motion.easing ?? ease.glide,
    fill: "both",
  });
  return animation.finished.then(
    () => undefined,
    () => undefined,
  );
}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, reducedMotion() ? Math.min(ms, 60) : ms));

/** Counts a number up in place. `format` turns the running value into text. */
export function countUp(el: HTMLElement, to: number, { from = 0, duration = 900, format = (n: number) => String(Math.round(n)) } = {}): Promise<void> {
  if (reducedMotion() || from === to) {
    el.textContent = format(to);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const start = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      el.textContent = format(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
}

/** A small burst of paper bits from a point, for a right answer or a win. */
export function burst(host: HTMLElement, x: number, y: number, colors: string[], count = 16): void {
  if (reducedMotion()) return;
  for (let i = 0; i < count; i++) {
    const bit = document.createElement("i");
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const reach = 70 + Math.random() * 90;
    const size = 6 + Math.random() * 7;
    Object.assign(bit.style, {
      position: "absolute",
      left: `${x}px`,
      top: `${y}px`,
      width: `${size}px`,
      height: `${size * (Math.random() > 0.5 ? 1 : 0.45)}px`,
      borderRadius: Math.random() > 0.6 ? "50%" : "2px",
      background: colors[i % colors.length],
      pointerEvents: "none",
      zIndex: "50",
    });
    host.append(bit);
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach;
    bit
      .animate(
        [
          { transform: "translate(-50%, -50%) scale(0.2)", opacity: 1 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${Math.random() * 360}deg) scale(1)`, opacity: 1, offset: 0.55 },
          { transform: `translate(calc(-50% + ${dx * 1.1}px), calc(-50% + ${dy * 1.1 + 60}px)) rotate(${Math.random() * 720}deg) scale(0.6)`, opacity: 0 },
        ],
        { duration: 800 + Math.random() * 400, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)", fill: "both" },
      )
      .finished.then(() => bit.remove());
  }
}
