type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown>;

/**
 * Tiny element builder: `h("button.btn.btn--quiet", { onclick, disabled }, "Text")`.
 * `on*` props become listeners, `style` objects set properties (including --custom ones),
 * everything else is an attribute.
 */
export function h<K extends keyof HTMLElementTagNameMap>(spec: K | `${K}.${string}`, ...rest: (Props | Child)[]): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split(".");
  const el = document.createElement(tag as K);
  if (classes.length) el.className = classes.join(" ");
  for (const item of rest) {
    if (isProps(item)) applyProps(el, item);
    else append(el, item);
  }
  return el;
}

const isProps = (value: unknown): value is Props =>
  typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Node);

function applyProps(el: HTMLElement, props: Props): void {
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2), value as EventListener);
    else if (key === "style" && typeof value === "object") for (const [k, v] of Object.entries(value as Props)) el.style.setProperty(k, String(v));
    else if (key === "html") el.innerHTML = String(value);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
}

function append(el: HTMLElement, child: Child): void {
  if (child === null || child === undefined || child === false) return;
  if (Array.isArray(child)) child.forEach((c) => append(el, c));
  else el.append(child instanceof Node ? child : String(child));
}

/** Inline SVG from a path string, drawn with the current colour. */
export function svg(path: string, strokeWidth = 2.6): HTMLElement {
  return h("span", {
    style: { display: "contents" },
    html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`,
  });
}

export const icons = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cross: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  share: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v5.5a1.5 1.5 0 001.5 1.5h11a1.5 1.5 0 001.5-1.5V13"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 5.5h-9a2 2 0 00-2 2v9"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  flag: '<path d="M6 21V4.5M6 5.5c4-2.5 7 2.5 12 0v8c-5 2.5-8-2.5-12 0"/>',
  forward: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
};
