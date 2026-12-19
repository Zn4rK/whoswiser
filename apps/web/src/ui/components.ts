import type { Mark } from "@klokduell/shared";
import { h, icons, svg } from "./dom";
import { animate, ease } from "./motion";
import { avatarTone } from "./theme";

export function avatar(name: string | null, size = 44): HTMLElement {
  if (!name) return h("span.avatar.avatar--ghost", { style: { "--size": `${size}px` }, "aria-hidden": "true" }, "?");
  return h("span.avatar", { style: { "--size": `${size}px`, "--tone": avatarTone(name) }, "aria-hidden": "true" }, name.trim().charAt(0).toUpperCase());
}

const MARK_LABEL = { right: "Rätt", wrong: "Fel" };

export function mark(value: Mark | null): HTMLElement {
  if (!value) return h("span.mark", { role: "img", "aria-label": "Inte spelad" });
  return h(`span.mark.mark--${value}`, { role: "img", "aria-label": MARK_LABEL[value] }, svg(value === "right" ? icons.check : icons.cross, 3.4));
}

export function button(label: string, onclick: (event: MouseEvent) => void, variant: "" | "quiet" | "paper" = "", icon?: string): HTMLButtonElement {
  return h(`button.btn${variant ? `.btn--${variant}` : ""}`, { type: "button", onclick }, icon ? svg(icon) : null, h("span", label));
}

export function iconButton(icon: string, label: string, onclick: () => void): HTMLButtonElement {
  return h("button.icon-btn", { type: "button", "aria-label": label, onclick }, svg(icon));
}

let toastEl: HTMLElement | null = null;

export function toast(message: string): void {
  toastEl?.remove();
  const el = (toastEl = h("div.toast", { role: "status" }, message));
  document.getElementById("app")!.append(el);
  void animate(el, [{ opacity: 0, transform: "translateY(-16px) scale(0.9)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: ease.spring })
    .then(() => animate(el, [{ opacity: 1 }, { opacity: 0 }], { delay: 1500, duration: 260 }))
    .then(() => el.remove());
}

/** A bottom sheet. `onDismiss` runs when it is closed by tapping outside it. */
export function openSheet(content: HTMLElement, onDismiss?: () => void): { close: () => Promise<void> } {
  const sheet = h("div.sheet", { role: "dialog", "aria-modal": "true" }, h("div.sheet-grip"), content);
  const backdrop = h("div.sheet-backdrop", sheet);
  let open = true;
  const close = async () => {
    if (!open) return;
    open = false;
    void animate(backdrop, [{ opacity: 1 }, { opacity: 0 }], { duration: 240 });
    await animate(sheet, [{ transform: "none" }, { transform: "translateY(100%)" }], { duration: 240, easing: ease.in });
    backdrop.remove();
  };
  backdrop.addEventListener("click", (event) => {
    if (event.target !== backdrop) return;
    void close();
    onDismiss?.();
  });
  document.getElementById("app")!.append(backdrop);
  void animate(backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
  void animate(sheet, [{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 620, easing: ease.soft });
  return { close };
}
