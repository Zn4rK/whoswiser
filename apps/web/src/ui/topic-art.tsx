import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TOPIC_INTRO_MS } from "@whoswiser/shared";
import { artwork, subjectId } from "./subjects";
import { useMotionAllowed } from "./owl";
import { context, makeRenderer, readMesh } from "./rig";

declare const __TOPIC_PACK__: { url: string; ranges: Record<string, [number, number]> };

let archive: Promise<ArrayBuffer> | undefined;
function loadTopics() {
  return archive ??= fetch(__TOPIC_PACK__.url).then(response => {
    if (!response.ok || !response.body) throw new Error("Missing topic models");
    return new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  }).catch(error => { archive = undefined; throw error; });
}

type Renderer = NonNullable<ReturnType<typeof makeRenderer>>;
function selectModel(renderer: Renderer, data: ArrayBuffer) {
  let bound: { id: string; draw: ReturnType<Renderer["bind"]> } | undefined;
  return (id: string) => {
    if (bound?.id === id) return bound.draw;
    const range = __TOPIC_PACK__.ranges[id];
    if (!range) return;
    const draw = renderer.bind(readMesh("topic", data.slice(...range)));
    bound = { id, draw };
    return draw;
  };
}

// Only the common WebGL surface ever draws meshes. Small 2D copies keep resting
// poses available across taps, dialogs and rematches without animating a list.
const stills = new Map<string, HTMLCanvasElement>();
function snapshot(source: HTMLCanvasElement) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 128;
  tile.dataset.still = "";
  const ctx = tile.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(source, 0, 0, tile.width, tile.height);
  return tile;
}

type Surface = { canvas: HTMLCanvasElement; gl: WebGLRenderingContext };

function createSurface(): Surface | undefined {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const gl = context(canvas);
  if (gl && !gl.isContextLost()) return { canvas, gl };
}

function sharedArt({ canvas, gl }: Surface, renderer: Renderer, data: ArrayBuffer) {
  const select = selectModel(renderer, data);
  canvas.dataset.motion = "";
  const pending = new Map<HTMLElement, string>();
  let batch = 0;
  let stopMotion: (() => void) | undefined;

  function paint(slot: HTMLElement, id: string) {
    pending.delete(slot);
    try {
      let tile = stills.get(id);
      if (!tile) {
        const draw = select(id);
        if (!draw) return;
        draw(1);
        tile = snapshot(canvas);
        // A loss can interrupt a readback before the browser delivers its event.
        if (!tile || gl.isContextLost()) return;
        stills.set(id, tile);
      } else if (tile.parentNode) {
        // A saved ballot can be visible behind the dialog for editing it.
        tile = snapshot(tile);
        if (!tile) return;
      }
      slot.appendChild(tile);
      slot.parentElement!.dataset.live = "true";
    } catch { /* The SVG remains visible if a mesh is unavailable. */ }
  }

  // Keep the first ballot responsive even if a GPU readback is slow. A tap
  // takes priority over warming the next row and never waits on the queue.
  function schedule() {
    if (batch || !pending.size || stopMotion) return;
    batch = requestAnimationFrame(() => {
      batch = 0;
      if (stopMotion) return;
      const until = performance.now() + 4;
      for (const [slot, id] of pending) {
        paint(slot, id);
        if (performance.now() >= until) break;
      }
      schedule();
    });
  }

  function still(slot: HTMLElement, id: string) {
    if (stills.has(id)) paint(slot, id);
    else { pending.set(slot, id); schedule(); }
    return () => {
      pending.delete(slot);
      slot.replaceChildren();
      if (slot.parentElement) delete slot.parentElement.dataset.live;
    };
  }

  function motion(slot: HTMLElement, id: string, endsAt: number, heading: boolean) {
    if (!heading && endsAt <= performance.now()) return;
    stopMotion?.();
    if (pending.has(slot)) paint(slot, id);
    let frame = 0;
    function stop() {
      if (stopMotion !== stop) return;
      stopMotion = undefined;
      cancelAnimationFrame(frame);
      canvas.remove();
      if (slot.parentElement) delete slot.parentElement.dataset.moving;
      schedule();
    }
    try {
      const draw = select(id);
      if (!draw) return;
      stopMotion = stop;
      slot.appendChild(canvas);
      slot.parentElement!.dataset.moving = "true";
      const tick = (now: number) => {
        // Late joins land directly on the current pose. Only the heading
        // keeps the live canvas when the clock opens for answers.
        const progress = topicProgress(now, endsAt);
        if (progress === 1 && !heading) return stop();
        draw(progress);
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      tick(performance.now());
      return stop;
    } catch { stop(); }
  }

  function release() {
    pending.clear();
    cancelAnimationFrame(batch);
    stopMotion?.();
    renderer.release();
  }
  return { still, motion, release };
}

type Resources = ReturnType<typeof sharedArt>;
const Topics = createContext<Resources | undefined>(undefined);

// Keep the same canvas across openings, standby and rematches. The program and
// buffers only live while the display is active and the context is healthy.
export function TopicModels({ active, children }: { active: boolean; children: ReactNode }) {
  const enabled = useMotionAllowed() && active;
  const surface = useRef<Surface | undefined>(undefined);
  const [resources, setResources] = useState<Resources>();
  useEffect(() => {
    if (!enabled || typeof DecompressionStream === "undefined") return;
    // A context lost while listeners were detached may never be restored.
    if (!surface.current || surface.current.gl.isContextLost()) surface.current = createSurface();
    const target = surface.current;
    if (!target) return;
    const { canvas, gl } = target;
    let generation = 0;
    let art: Resources | undefined;
    function stop() {
      generation++;
      art?.release();
      art = undefined;
      setResources(undefined);
    }
    const lost = (event: Event) => {
      event.preventDefault();
      stop();
    };
    const mount = () => {
      if (art) return;
      const request = ++generation;
      void loadTopics().then(data => {
        if (request !== generation || gl.isContextLost()) return;
        const renderer = makeRenderer(gl);
        if (!renderer) return;
        art = sharedArt(target, renderer, data);
        setResources(art);
      }).catch(() => { /* The inline SVG stays in place. */ });
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", mount);
    mount();
    return () => {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", mount);
      stop();
    };
  }, [enabled]);
  return <Topics value={enabled ? resources : undefined}>{children}</Topics>;
}

export function topicProgress(now: number, endsAt: number) {
  return Math.max(0, Math.min(1, 1 - (endsAt - now) / TOPIC_INTRO_MS));
}

export function SubjectModel({ category, endsAt, heading = false }: {
  category: string; endsAt?: number; heading?: boolean;
}) {
  const id = subjectId(category);
  const resources = useContext(Topics);
  const slot = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (!heading && slot.current) return resources?.still(slot.current, id);
  }, [resources, id, heading]);

  useLayoutEffect(() => {
    if (endsAt !== undefined && slot.current) return resources?.motion(slot.current, id, endsAt, heading);
  }, [resources, id, endsAt, heading]);

  return <i className="subject-icon" aria-hidden="true">
    <img alt="" src={artwork(id) ?? artwork("unknown")} width={64} height={64} draggable={false}/>
    <i ref={slot}/>
  </i>;
}
