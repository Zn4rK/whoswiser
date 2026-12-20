import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import still from "../../../../brand/owl.webp";
import { makeOwl, type Pose } from "./owl-rig";
import sofa from "../../../../brand/motion_sofa.webp";
import trophy from "../../../../brand/motion_trophy.webp";
import duel from "../../../../brand/motion_duel.webp";

// Cast can enter standby even when its browser reports a visible document.
export const DisplayVisible = createContext(true);

const columns = 6;
const clips = { sofa, trophy, duel };
type Clip = keyof typeof clips;
type Sheets = Partial<Record<Clip, Promise<HTMLImageElement | null>>>;

// Share the decode while the illustration is on screen. Release large lobby
// sheets during gameplay and allow a later animation to retry a failed load.
function load(sheets: Sheets, clip: Clip) {
  return sheets[clip] ??= (async () => {
    try {
      const image = new Image();
      image.fetchPriority = "low";
      image.src = clips[clip];
      await image.decode();
      const size = 192;
      return image.naturalWidth === size * columns && image.naturalHeight === size * columns ? image : null;
    } catch { return null; }
  })().then(image => {
    if (!image) delete sheets[clip];
    return image;
  });
}

function play(canvas: HTMLCanvasElement, sheets: Sheets, clip: Clip, finish: () => void) {
  const container = canvas.parentElement!;
  const size = 192;
  const fps = 24;
  let stopped = false, frame = 0;
  void load(sheets, clip).then(sheet => {
    if (stopped) return;
    const ctx = canvas.getContext("2d");
    if (!sheet || !ctx) return finish();
    let start: number | undefined, previous = -1;
    const tick = (now: number) => {
      start ??= now;
      const index = Math.floor((now - start) * fps / 1000);
      if (index >= columns * columns) {
        container.classList.remove("playing");
        return finish();
      }
      if (index !== previous) {
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(sheet, index % columns * size, Math.floor(index / columns) * size,
          size, size, 0, 0, size, size);
        if (previous === -1) container.classList.add("playing");
        previous = index;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    container.classList.remove("playing");
  };
}

function useVisibleCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const display = useContext(DisplayVisible);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = false;
    const hide = () => setOnScreen(false);
    function sync() {
      setOnScreen(inView && !document.hidden && !reduced.matches);
    }
    const observer = new IntersectionObserver(entries => {
      inView = !!entries[entries.length - 1]?.isIntersecting;
      sync();
    });
    observer.observe(canvas.current!.parentElement!);
    reduced.addEventListener?.("change", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", sync);
    return () => {
      observer.disconnect();
      reduced.removeEventListener?.("change", sync);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", sync);
    };
  }, []);

  const visible = display && onScreen;
  const sheets: Sheets = useMemo(() => ({}), [visible]);
  return { canvas, visible, sheets };
}

// Run only when the illustration is visible. The server and game clock are
// uninvolved. Stagger neighbouring pieces so attention stays on one at a time.
export function Piece({ clip, src, delay = 150 }: {
  clip: "duel" | "sofa" | "trophy"; src: string; delay?: number;
}) {
  const { canvas, visible, sheets } = useVisibleCanvas();
  useEffect(() => {
    if (!visible) return;
    let cancel: (() => void) | undefined;
    function run() {
      if (canvas.current) cancel = play(canvas.current, sheets, clip, () => {
        timer = window.setTimeout(run, 7000);
      });
    }
    let timer = window.setTimeout(run, delay);
    return () => { clearTimeout(timer); cancel?.(); };
  }, [clip, visible, sheets, delay]);
  return <span className="piece" aria-hidden="true">
    <img src={src} alt="" draggable={false} />
    <canvas ref={canvas} width={192} height={192} />
  </span>;
}

// A visible mascot has exactly one mesh. A settled pose consumes no animation frames.
export function Owl({ interactive = false, reaction }: { interactive?: boolean; reaction?: Pose }) {
  const { canvas, visible } = useVisibleCanvas();
  const [turn, setTurn] = useState(0);
  const rig = useRef<Awaited<ReturnType<typeof makeOwl>>>(undefined);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const target = canvas.current;
    if (!target || !visible) return;
    let live = true;
    const lost = () => { target.parentElement?.classList.remove("playing"); setReady(false); };
    target.addEventListener("webglcontextlost", lost);
    void makeOwl(target, () => live).then(result => {
      if (!live) { result?.release(); return; }
      rig.current = result;
      setReady(!!result);
    }).catch(() => { /* Keep the fallback poster on older receivers. */ });
    return () => {
      live = false;
      target.removeEventListener("webglcontextlost", lost);
      lost();
      rig.current?.release();
      rig.current = undefined;
    };
  }, [canvas, visible]);
  useEffect(() => {
    const owl = rig.current, parent = canvas.current?.parentElement;
    if (!ready || !owl || !parent) return;
    let raf = 0, timer = 0;
    function animate(clip: Pose, length: number, done?: () => void) {
      let start: number | undefined;
      const paint = (now: number) => {
        start ??= now;
        const t = Math.min(1, (now - start) / length);
        owl!.draw(clip, t);
        parent!.classList.add("playing");
        if (t < 1) raf = requestAnimationFrame(paint);
        else done?.();
      };
      raf = requestAnimationFrame(paint);
    }
    if (reaction) animate(reaction, reaction === "worry" ? 3500 : 1450);
    else animate(turn ? "spin" : "wave", 1870, () => {
      timer = window.setTimeout(() => animate("peek", 1720, () => {
        if (interactive) timer = window.setTimeout(() => animate("sleep", 2450), 14000);
      }), 4400);
    });
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); };
  }, [canvas, ready, turn, reaction, interactive]);
  const size = reaction && reaction !== "cheer" ? 144 : 512;
  return <span className="owl" data-visible={visible} data-reaction={reaction}>
    <img src={still} alt="" draggable={false} />
    <canvas ref={canvas} width={size} height={size} aria-hidden="true" />
    {interactive && ready && <button type="button" aria-label="Snurra på ugglan" onClick={() => setTurn(n => n+1)} />}
    {!reaction && <><i/><i/><i/></>}
  </span>;
}
