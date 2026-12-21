import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TOPIC_INTRO_MS } from "@whoswiser/shared";
import { subjectIcon, subjectId } from "./subjects";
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

type Surface = { canvas: HTMLCanvasElement; gl: WebGLRenderingContext };

function createSurface(): Surface | undefined {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const gl = context(canvas);
  if (gl && !gl.isContextLost()) return { canvas, gl };
}

// Only a pressed row or the question heading needs a live surface.
function sharedArt(canvas: HTMLCanvasElement, renderer: Renderer, data: ArrayBuffer) {
  const select = selectModel(renderer, data);
  canvas.dataset.motion = "";
  let stopMotion: (() => void) | undefined;

  function motion(slot: HTMLElement, id: string, endsAt: number, heading: boolean) {
    if (!heading && endsAt <= performance.now()) return;
    stopMotion?.();
    let frame = 0;
    function stop() {
      if (stopMotion !== stop) return;
      stopMotion = undefined;
      cancelAnimationFrame(frame);
      canvas.remove();
      if (slot.parentElement) delete slot.parentElement.dataset.moving;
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
    stopMotion?.();
    renderer.release();
  }
  return { motion, release };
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
        art = sharedArt(canvas, renderer, data);
        setResources(art);
      }).catch(() => { /* Keep the model posters visible. */ });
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
  const resources = useContext(Topics);
  const slot = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (endsAt !== undefined && slot.current) return resources?.motion(slot.current, subjectId(category), endsAt, heading);
  }, [resources, category, endsAt, heading]);

  return subjectIcon(category, slot, !!resources);
}
