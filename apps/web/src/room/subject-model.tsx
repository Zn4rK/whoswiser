import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { TOPIC_INTRO_MS } from "@whoswiser/shared";
import { artwork, subjectId } from "../ui/subjects";
import { useMotionAllowed } from "../ui/owl";
import { context, makeRenderer, readMesh } from "../ui/rig";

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

type Resources = { canvas: HTMLCanvasElement; select: ReturnType<typeof selectModel> };
const Topics = createContext<Resources | undefined>(undefined);

// Warm one canvas during the lobby. Reuse its WebGL context, program and buffers
// through the whole match, even though React replaces the stage for each question.
export function TopicModels({ active, children }: { active: boolean; children: ReactNode }) {
  const enabled = useMotionAllowed() && active;
  const [resources, setResources] = useState<Resources>();
  useEffect(() => {
    if (!enabled || typeof DecompressionStream === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const gl = context(canvas);
    if (!gl) return;
    let live = true;
    let renderer: Renderer | undefined;
    function stop() {
      live = false;
      renderer?.release();
      renderer = undefined;
      setResources(undefined);
    }
    canvas.addEventListener("webglcontextlost", stop);
    void loadTopics().then(data => {
      if (!live) return;
      renderer = makeRenderer(gl);
      if (renderer) setResources({ canvas, select: selectModel(renderer, data) });
    }).catch(() => { /* SVG remains in place for this match. */ });
    return () => {
      canvas.removeEventListener("webglcontextlost", stop);
      stop();
    };
  }, [enabled]);
  return <Topics value={enabled ? resources : undefined}>{children}</Topics>;
}

export function topicProgress(now: number, endsAt: number) {
  return Math.max(0, Math.min(1, 1 - (endsAt - now) / TOPIC_INTRO_MS));
}

export function SubjectModel({ category, endsAt }: { category: string; endsAt: number }) {
  const id = subjectId(category);
  const resources = useContext(Topics);
  const slot = useRef<HTMLElement>(null);

  useEffect(() => {
    const target = slot.current;
    if (!resources || !target) return;
    const { select, canvas } = resources;
    let frame = 0;
    try {
      const draw = select(id);
      if (!draw) return;
      const tick = (now: number) => {
        // Use the same deadline as the heading. A reconnect or slow load lands
        // directly on the current pose and cannot delay a live answer.
        const progress = topicProgress(now, endsAt);
        draw(progress);
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      tick(performance.now());
      target.appendChild(canvas);
      target.parentElement!.dataset.live = "true";
    } catch { return; }
    return () => {
      cancelAnimationFrame(frame);
      canvas.remove();
      if (target.parentElement) delete target.parentElement.dataset.live;
    };
  }, [resources, id, endsAt]);

  return <i className="subject-icon" aria-hidden="true">
    <img alt="" src={artwork(id) ?? artwork("unknown")} width={64} height={64} draggable={false}/>
    <i ref={slot}/>
  </i>;
}
