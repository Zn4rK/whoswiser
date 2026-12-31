import type { RoomView } from "@whoswiser/shared";

export function playerVerdict(room: RoomView) {
  if (!room.you) return null;
  if (room.map) return room.phase === "reveal" ? room.yourAnswerCorrect : null;
  if (room.choice === null) return null;
  if (room.phase === "reveal" && room.correctChoice !== null) return room.choice === room.correctChoice;
  return room.phase === "question" ? room.yourAnswerCorrect : null;
}

// Keep only the run immediately before the current question. Repeated private
// acknowledgements, reveal and reconnect snapshots cannot count a point twice.
export function priorRun(view: RoomView, last?: { room: RoomView; run: number }) {
  if (!view.you || !view.question || !last) return 0;
  const { room, run } = last;
  if (room.you !== view.you || room.code !== view.code || room.game !== view.game) return 0;
  if (view.index === room.index) return run;
  return view.index === room.index + 1 && playerVerdict(room) ? run + 1 : 0;
}

type Bounds = Pick<DOMRect, "left" | "top" | "width" | "height">;

// Anchor both ends inside the same scrolling surface. A stage inset, a safe
// area or a two-line answer changes the coordinates, never the animation.
export function pointPath(layer: Bounds, choice: Bounds, destination: Bounds) {
  const center = (rect: Bounds) => ({
    x: rect.left + rect.width * .5 - layer.left,
    y: rect.top + rect.height * .5 - layer.top,
  });
  const from = center(choice);
  const to = center(destination);
  const bend = Math.min(60, Math.hypot(to.x - from.x, to.y - from.y) * .28);
  const via = {
    x: from.x + (to.x - from.x) * .46 + (to.x < from.x ? -1 : 1) * bend * .55,
    y: from.y + (to.y - from.y) * .32 - bend,
  };
  return { from, via, to };
}

export function playPoint(layer: HTMLElement) {
  const stage = layer.parentElement;
  if (!stage || !layer.animate || document.hidden) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) return;
  const choice = stage.querySelector(".sofa-option.chosen.right b, .sofa-map-rank[data-self=true] .sofa-map-point");
  const status = stage.querySelector(".sofa-status[data-correct=true] .owl");
  const score = stage.querySelector(".sofa-me b")?.getBoundingClientRect();
  const target = score && score.top >= 0 && score.bottom <= window.innerHeight ? score : status?.getBoundingClientRect();
  const token = layer.querySelector(".sofa-point");
  if (!choice || !target || !token) return;
  const { from, via, to } = pointPath(layer.getBoundingClientRect(), choice.getBoundingClientRect(), target);
  const at = ({ x, y }: typeof from) => "translate(" + x + "px, " + y + "px) translate(-50%, -50%)";
  const animations = [token.animate([
    { opacity: 0, transform: at(from) + " scale(.6)" },
    { offset: .15, opacity: 1, transform: at(from) + " translateY(-12px) scale(1.15)" },
    { offset: .49, opacity: 1, transform: at(via) + " scale(1.06)" },
    { offset: .88, opacity: 1, transform: at(to) + " scale(.82)" },
    { opacity: 0, transform: at(to) + " scale(.3)" },
  ], { duration: 540, easing: "cubic-bezier(.24,.4,.4,1)" })];

  const sparks = layer.querySelectorAll("i");
  sparks.forEach((spark, i) => {
    const angle = 2 * Math.PI * i / sparks.length;
    const radius = 30 + 9 * (i % 3);
    const end = { x: to.x + radius * Math.cos(angle), y: to.y + radius * Math.sin(angle) };
    animations.push(spark.animate([
      { opacity: 0, transform: at(to) + " scale(.3)" },
      { offset: .26, opacity: 1 },
      { opacity: 0, transform: at(end) + " rotate(120deg) scale(1.1)" },
    ], { delay: 370, duration: 380 + (i % 3) * 55, easing: "ease-out" }));
  });

  const cancel = () => animations.forEach(animation => animation.cancel());
  reduced.addEventListener?.("change", cancel);
  window.addEventListener("resize", cancel);
  return () => {
    reduced.removeEventListener?.("change", cancel);
    window.removeEventListener("resize", cancel);
    cancel();
  };
}
