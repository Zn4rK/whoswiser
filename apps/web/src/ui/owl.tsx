import { useLocale } from "../locale";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import still from "../../../../brand/owl.webp";
import { makeRig, play, type Model, type Motion, type Pose } from "./rig";

// Cast can enter standby even when its browser reports a visible document.
export const DisplayVisible = createContext(true);

type Rig = NonNullable<Awaited<ReturnType<typeof makeRig>>>;

const buffers = {
  owl: { min: 512, max: 1024 },
  piece: { min: 256, max: 384 },
  reaction: { min: 144, max: 192 },
} as const;
type BufferKind = keyof typeof buffers;

// CSS controls layout. Match its unrotated width in physical pixels, keeping
// the existing oversampling on small screens and bounding MSAA memory on TVs.
export function fitRig(canvas: HTMLCanvasElement, rig: Rig, kind: BufferKind): Rig {
  const { min, max } = buffers[kind];
  let progress = 0, pose: Pose | undefined, side = 0;
  let density: MediaQueryList | undefined;
  function resize() {
    const width = parseFloat(getComputedStyle(canvas).width) || 0;
    const next = Math.min(max, Math.max(min, Math.round(width * window.devicePixelRatio)));
    if (side === next) return;
    side = next;
    if (canvas.width !== side) canvas.width = canvas.height = side;
    // Resizing clears WebGL even when the animation is asleep.
    rig.draw(progress, pose);
  }
  function watchDensity() {
    density?.removeEventListener?.("change", watchDensity);
    density = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    density.addEventListener?.("change", watchDensity);
    resize();
  }
  const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(resize);
  if (observer) observer.observe(canvas);
  else window.addEventListener("resize", resize);
  watchDensity();
  return {
    draw(t, clip) {
      progress = t;
      pose = clip;
      rig.draw(t, clip);
    },
    release() {
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", resize);
      density?.removeEventListener?.("change", watchDensity);
      rig.release();
    },
  };
}

export function useMotionAllowed() {
  const display = useContext(DisplayVisible);
  const [active, setActive] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const hide = () => setActive(false);
    const sync = () => setActive(!document.hidden && !reduced.matches);
    sync();
    reduced.addEventListener?.("change", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", sync);
    return () => {
      reduced.removeEventListener?.("change", sync);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", sync);
    };
  }, []);
  return display && active;
}

// One mesh per visible canvas. Standby, context loss and reduced motion all
// restore the poster. A later mount can reuse the same downloaded geometry.
function useRig(model: Model, kind: BufferKind) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const allowed = useMotionAllowed();
  const [onScreen, setOnScreen] = useState(false);
  const [rig, setRig] = useState<Rig>();

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      setOnScreen(!!entries[entries.length - 1]?.isIntersecting);
    });
    observer.observe(canvas.current!.parentElement!);
    return () => observer.disconnect();
  }, []);

  const visible = allowed && onScreen;
  useEffect(() => {
    const target = canvas.current;
    if (!target || !visible) return;
    let current: Rig | undefined;
    let generation = 0;
    const stop = () => {
      generation++;
      current?.release();
      current = undefined;
      setRig(undefined);
    };
    const lost = (event: Event) => { event.preventDefault(); stop(); };
    const mount = () => {
      const request = ++generation;
      const live = () => request === generation;
      void makeRig(model, target, live).then(result => {
        if (!result) return;
        if (!live()) { result.release(); return; }
        current = fitRig(target, result, kind);
        setRig(current);
      }).catch(() => { /* Keep the fallback poster on older receivers. */ });
    };
    target.addEventListener("webglcontextlost", lost);
    target.addEventListener("webglcontextrestored", mount);
    mount();
    return () => {
      target.removeEventListener("webglcontextlost", lost);
      target.removeEventListener("webglcontextrestored", mount);
      stop();
    };
  }, [model, visible, kind]);

  return { canvas, visible, rig: visible ? rig : undefined, size: buffers[kind].min };
}

export function Piece({ clip, src, delay = 150 }: {
  clip: Exclude<Model, "owl">; src: string; delay?: number;
}) {
  const { canvas, rig, size } = useRig(clip, "piece");
  useEffect(() => {
    if (rig) return play(rig.draw, [{ duration: 1500, delay }], 7000);
  }, [rig, delay]);
  return <span className={rig ? "piece playing" : "piece"} aria-hidden="true">
    <img src={src} alt="" draggable={false} />
    <canvas ref={canvas} width={size} height={size} />
  </span>;
}

// A tap can interrupt any idle gesture. Another spin must wait until the
// landing has actually been drawn, even when the browser drops frames.
export function playOwl(draw: Rig["draw"], interactive: boolean) {
  const idle: Motion[] = [{ pose: "peek", duration: 1720, delay: 4400 }];
  if (interactive) idle.push({ pose: "sleep", duration: 2450, delay: 14000 });
  let stop = play(draw, [{ pose: "wave", duration: 1870 }, ...idle]);
  let spinning = false;
  return {
    spin() {
      if (!interactive || spinning) return;
      spinning = true;
      stop();
      stop = play((progress, pose) => {
        draw(progress, pose);
        if (pose === "spin" && progress === 1) spinning = false;
      }, [{ pose: "spin", duration: 1160 }, ...idle]);
    },
    stop: () => stop(),
  };
}

export function Owl({ interactive = false, reaction }: { interactive?: boolean; reaction?: Pose }) {
  const { t } = useLocale();
  const { canvas, visible, rig, size } = useRig("owl", reaction && reaction !== "cheer" ? "reaction" : "owl");
  const spin = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!rig) return;
    if (reaction) return play(rig.draw, [{ pose: reaction, duration: reaction === "worry" ? 3500 : 1450 }]);
    const owl = playOwl(rig.draw, interactive);
    spin.current = owl.spin;
    return () => {
      spin.current = null;
      owl.stop();
    };
  }, [rig, reaction, interactive]);
  return <span className={rig ? "owl playing" : "owl"} data-visible={visible} data-reaction={reaction}>
    <img src={still} alt="" draggable={false} />
    <canvas ref={canvas} width={size} height={size} aria-hidden="true" />
    {interactive && !reaction && rig && <button type="button" aria-label={t("Snurra på ugglan", "Spin the owl")} onClick={() => spin.current?.()} />}
    {!reaction && <><i/><i/><i/></>}
  </span>;
}
