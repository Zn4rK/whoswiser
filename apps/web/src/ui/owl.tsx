import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import still from "../../../../brand/owl.webp";
import wave from "../../../../brand/owl_wave.webp";
import spin from "../../../../brand/owl_spin.webp";
import peek from "../../../../brand/owl_peek.webp";
import sofa from "../../../../brand/motion_sofa.webp";
import trophy from "../../../../brand/motion_trophy.webp";
import duel from "../../../../brand/motion_duel.webp";

// Cast can enter standby even when its browser reports a visible document.
export const DisplayVisible = createContext(true);

const columns = 6;
const clips = { wave, spin, peek, sofa, trophy, duel };
const cellSize = (clip: Clip) => ["wave", "spin", "peek"].includes(clip) ? 320 : 192;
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
      const size = cellSize(clip);
      return image.naturalWidth === size * columns && image.naturalHeight === size * columns ? image : null;
    } catch { return null; }
  })().then(image => {
    if (!image) delete sheets[clip];
    return image;
  });
}

function play(canvas: HTMLCanvasElement, sheets: Sheets, clip: Clip, finish: () => void) {
  const container = canvas.parentElement!;
  const size = cellSize(clip);
  const fps = size === 320 ? 18 : 24;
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

// A reaction belongs to one checked answer. It plays once, even if the room
// subsequently updates the scoreboard or reveals everyone's choices.
export function Owl({ interactive = false, reaction }: { interactive?: boolean; reaction?: "wave" | "peek" }) {
  const { canvas, visible, sheets } = useVisibleCanvas();
  const entered = useRef(false);
  const queued = useRef(false);
  const [clip, setClip] = useState<Clip | undefined>(reaction ?? "wave");
  const size = cellSize("wave");
  useEffect(() => {
    if (!clip && visible && !reaction) {
      const idle = window.setTimeout(() => setClip("peek"), 4500);
      return () => clearTimeout(idle);
    }
    if (!clip) return;
    if (!visible) {
      queued.current = false;
      if (entered.current) setClip(undefined);
      return;
    }
    entered.current = true;
    return play(canvas.current!, sheets, clip, () => {
      if (reaction || clip !== "peek") delete sheets[clip];
      setClip(queued.current ? "spin" : undefined);
      queued.current = false;
    });
  }, [visible, sheets, clip, reaction]);

  function turn() {
    // Let a tap during the greeting start loading the spin immediately.
    // Both clips meet in the same pose, so finish the wave before turning.
    if (clip === "wave" || clip === "peek") {
      void load(sheets, "spin");
      queued.current = true;
    } else setClip("spin");
  }

  return <span className="owl" data-visible={visible} data-reaction={reaction}>
    <img src={still} alt="" draggable={false} />
    <canvas ref={canvas} width={size} height={size} aria-hidden="true" />
    {interactive && visible && <button type="button" aria-label="Snurra på ugglan" onClick={turn} />}
    {!reaction && <><i/><i/><i/></>}
  </span>;
}
