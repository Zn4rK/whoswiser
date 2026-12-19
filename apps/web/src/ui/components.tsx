import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Mark } from "@whoswiser/shared";
import { icons, svg } from "./dom";
import { animate, ease, reducedMotion } from "./motion";
import { avatarTone } from "./theme";

export const stage = (color: string) => ({ "--stage": color }) as CSSProperties;

export function avatar(name: string | null, size = 44, label?: string) {
  const style = { "--size": `${size}px`, "--tone": name ? avatarTone(name) : undefined } as CSSProperties;
  return <span className={name ? "avatar" : "avatar avatar--ghost"} style={style} aria-hidden={!label} aria-label={label}>
    {name ? name.trim().charAt(0).toUpperCase() : "?"}
  </span>;
}

export function mark(value: Mark | null) {
  if (!value) return <span className="mark" role="img" aria-label="Inte spelad"/>;
  return <span className={`mark mark--${value}`} role="img" aria-label={value === "right" ? "Rätt" : "Fel"}>
    {svg(value === "right" ? icons.check : icons.cross, 3.4)}
  </span>;
}

export function button(label: string, onClick: () => void, variant: "" | "quiet" | "paper" = "", icon?: ReactNode) {
  return <button type="button" className={variant ? "btn btn--" + variant : "btn"} onClick={onClick}>
    {icon && svg(icon)}<span>{label}</span>
  </button>;
}

export function iconButton(icon: ReactNode, label: string, onClick: () => void) {
  return <button type="button" className="icon-btn" aria-label={label} onClick={onClick}>{svg(icon)}</button>;
}

/** Runs once on mount, so socket updates never replay an entrance. */
export function useEntrance<T extends HTMLElement = HTMLElement>(run: (el: T) => void) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => { if (ref.current && !reducedMotion()) run(ref.current); }, []);
  return ref;
}

export function Tally({ value, duration = 600, from = 0 }: { value: number; duration?: number; from?: number }) {
  const [shown, update] = useState(from);
  useLayoutEffect(() => {
    if (reducedMotion() || value === from) { update(value); return; }
    const start = performance.now();
    let frame = requestAnimationFrame(tick);
    function tick(now: number) {
      const t = Math.max(0, Math.min(1, (now - start) / duration));
      update(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(frame);
  }, [value, duration, from]);
  return <b>{shown}</b>;
}

const notices = new EventTarget();
let notice = { text: "" };
const listen = (callback: () => void) => {
  notices.addEventListener("notice", callback);
  return () => notices.removeEventListener("notice", callback);
};

export function toast(text: string) {
  notice = { text };
  notices.dispatchEvent(new Event("notice"));
}

export function Toasts() {
  const latest = useSyncExternalStore(listen, () => notice);
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current || !latest.text) return;
    void animate(el.current, [{ opacity: 0, transform: "translateY(-16px) scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: ease.spring });
    const timer = setTimeout(() => { if (latest === notice) toast(""); }, 2300);
    return () => clearTimeout(timer);
  }, [latest]);
  return latest.text ? <div ref={el} className="toast" role="status">{latest.text}</div> : null;
}

export function Sheet({ label, children, onClose }: { label: string; children: ReactNode; onClose: () => void }) {
  const backdrop = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const current = sheet.current!;
    const prior = document.activeElement;
    current.focus({ preventScroll: true });
    void animate(backdrop.current!, [{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
    void animate(current, [{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 360, easing: ease.soft });
    return () => { if (prior instanceof HTMLElement) prior.focus({ preventScroll: true }); };
  }, []);
  return createPortal(<div ref={backdrop} className="sheet-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={sheet} className="sheet" aria-label={label} role="dialog" aria-modal="true" tabIndex={-1}
      onKeyDown={e => {
        if (e.key === "Escape") onClose();
        if (e.key !== "Tab") return;
        const controls = [...e.currentTarget.querySelectorAll<HTMLElement>("button:enabled,textarea,input")];
        if (!controls.length) return;
        if (e.shiftKey && (e.target === e.currentTarget || e.target === controls[0])) {
          e.preventDefault(); controls.at(-1)?.focus();
        } else if (!e.shiftKey && e.target === controls.at(-1)) {
          e.preventDefault(); controls[0]?.focus();
        }
      }}>
      <div className="sheet-grip" />{children}
    </div>
  </div>, document.getElementById("app")!);
}
