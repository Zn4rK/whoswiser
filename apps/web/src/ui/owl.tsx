import { createContext, useContext, useEffect, useRef, useState } from "react";
import still from "../../../../brand/owl.webp";
import wave from "../../../../brand/owl_wave.webp";
import spin from "../../../../brand/owl_spin.webp";

// Cast can enter standby even when its browser reports a visible document.
export const DisplayVisible = createContext(true);

const size = 320, columns = 6, fps = 18;
const clips = { wave, spin };
type Clip = keyof typeof clips;
const sheets: Partial<Record<Clip, Promise<HTMLImageElement | null>>> = {};

// Vite imports just the URLs. Fetch each sheet at most once, even across lobbies.
function load(clip: Clip) {
  return sheets[clip] ??= (async () => {
    try {
      const image = new Image();
      image.fetchPriority = "low";
      image.src = clips[clip];
      await image.decode();
      return image.naturalWidth === size * columns && image.naturalHeight === size * columns ? image : null;
    } catch { return null; }
  })();
}

function play(canvas: HTMLCanvasElement, clip: Clip, finish: () => void) {
  const owl = canvas.parentElement!;
  let stopped = false, frame = 0;
  void load(clip).then(sheet => {
    if (stopped) return;
    const ctx = canvas.getContext("2d");
    if (!sheet || !ctx) return finish();
    let start: number | undefined, previous = -1;
    const tick = (now: number) => {
      start ??= now;
      const index = Math.floor((now - start) * fps / 1000);
      if (index >= columns * columns) return finish();
      if (index !== previous) {
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(sheet, index % columns * size, Math.floor(index / columns) * size,
          size, size, 0, 0, size, size);
        if (previous === -1) owl.classList.add("playing");
        previous = index;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    owl.classList.remove("playing");
  };
}

export function Owl({ interactive = false }: { interactive?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const display = useContext(DisplayVisible);
  const [onScreen, setOnScreen] = useState(false);
  const visible = display && onScreen;
  const entered = useRef(false);
  const queued = useRef(false);
  const [clip, setClip] = useState<Clip | undefined>("wave");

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

  useEffect(() => {
    if (!clip) return;
    if (!visible) {
      queued.current = false;
      if (entered.current) setClip(undefined);
      return;
    }
    entered.current = true;
    return play(canvas.current!, clip, () => {
      setClip(queued.current ? "spin" : undefined);
      queued.current = false;
    });
  }, [visible, clip]);

  function turn() {
    // Let a tap during the greeting start loading the spin immediately.
    // Both clips meet in the same pose, so finish the wave before turning.
    if (clip === "wave") {
      void load("spin");
      queued.current = true;
    } else setClip("spin");
  }

  return <span className="owl" data-visible={visible}>
    <img src={still} alt="" draggable={false} />
    <canvas ref={canvas} width={size} height={size} aria-hidden="true" />
    {interactive && visible && <button type="button" aria-label="Snurra på ugglan" onClick={turn} />}
    <i/><i/><i/>
  </span>;
}
