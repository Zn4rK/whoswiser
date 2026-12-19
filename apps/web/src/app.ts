import type { DuelView, User } from "@klokduell/shared";
import type { Backend } from "./backend";
import { animate, ease, reducedMotion } from "./ui/motion";

export interface Screen {
  el: HTMLElement;
  /** Called once the screen is in the document. */
  entered?(): void;
  dispose?(): void;
}

export interface Nav {
  kind?: "forward" | "back" | "none";
  /** A just-picked round is ready to play without fetching the same view again. */
  duel?: DuelView;
  /** Flood the stage with this colour from the last touch point, then cut to the new screen. */
  flood?: string;
}

export interface App {
  backend: Backend;
  user: User;
  root: HTMLElement;
  go(path: string, nav?: Nav): void;
}

export type Route = (app: App, args: string[], query: URLSearchParams, nav: Nav) => Screen | Promise<Screen>;
type Routes = [pattern: RegExp, route: Route][];

const lastTouch = { x: 195, y: 600 };

/** Where the user last touched, relative to the stage: animations start from the thumb. */
export const touchPoint = () => ({ ...lastTouch });

/** Hash router with animated screen changes. `gate` may replace any route (onboarding). */
export function startRouter(app: Omit<App, "go">, routes: Routes, gate: (app: App) => Screen | null): App {
  let current: Screen | null = null;
  let pending: Nav | null = null;
  let token = 0;
  // Not a spread: `user` is a live getter on the object the caller passes in.
  const full = Object.assign(app, { go }) as App;

  app.root.addEventListener(
    "pointerdown",
    (event) => {
      const box = app.root.getBoundingClientRect();
      lastTouch.x = event.clientX - box.left;
      lastTouch.y = event.clientY - box.top;
    },
    { capture: true },
  );

  function go(path: string, nav: Nav = {}): void {
    pending = nav;
    if (location.hash === `#/${path}`) void render();
    else location.hash = `#/${path}`;
  }

  function swap(next: Screen): void {
    current?.dispose?.();
    current?.el.remove();
    app.root.prepend(next.el);
    current = next;
    next.entered?.();
  }

  async function flood(color: string): Promise<() => void> {
    const { x, y } = lastTouch;
    const overlay = document.createElement("div");
    Object.assign(overlay.style, { position: "absolute", inset: "0", zIndex: "30", background: color });
    app.root.append(overlay);
    await animate(overlay, [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(140% at ${x}px ${y}px)` }], { duration: 150, easing: ease.glide });
    return () => overlay.remove();
  }

  async function render(): Promise<void> {
    const mine = ++token;
    const nav = pending ?? { kind: "back" };
    pending = null;
    const [path = "", search = ""] = location.hash.replace(/^#\/?/, "").split("?");
    const clear = nav.flood ? flood(nav.flood) : null;

    let next = gate(full);
    if (!next) {
      const match = routes.map(([pattern, route]) => [pattern.exec(path), route] as const).find(([m]) => m);
      const [found, route] = match ?? [[""], routes[0]![1]];
      try {
        next = await route(full, found!.slice(1).map(decodeURIComponent), new URLSearchParams(search), nav);
      } catch (error) {
        console.error(error);
        void clear?.then((remove) => remove());
        if (path !== "") go("", { kind: "back" });
        return;
      }
    }
    if (mine !== token) return void clear?.then((remove) => remove());

    const screen = next;
    if (clear) {
      const remove = await clear;
      if (mine === token) swap(screen);
      remove();
    } else if (nav.kind === "none" || !current || reducedMotion() || !document.startViewTransition) {
      swap(screen);
      if (nav.kind !== "none") void animate(screen.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
    } else {
      document.documentElement.dataset.nav = nav.kind ?? "forward";
      document.startViewTransition(() => swap(screen));
    }
  }

  addEventListener("hashchange", () => void render());
  void render();
  return full;
}
