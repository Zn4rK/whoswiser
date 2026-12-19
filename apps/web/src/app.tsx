import { Fragment, type ReactElement } from "react";
import { flushSync } from "react-dom";
import type { Root } from "react-dom/client";
import type { DuelView, User } from "@whoswiser/shared";
import type { Backend } from "./backend";
import { animate, ease, reducedMotion } from "./ui/motion";
import { Toasts } from "./ui/components";
import { gamePath, publicPath } from "./site";
import { css } from "../styled-system/css";

export type Screen = ReactElement;
export interface Nav {
  kind?: "forward" | "back" | "none";
  duel?: DuelView;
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
export const touchPoint = () => ({ ...lastTouch });

export function currentPath() {
  return __DEMO__ ? location.hash.replace(/^#\/?/, "") : gamePath(location.pathname);
}

/** Browser history for the hosted game, with a file-safe hash in the offline demo only. */
export function startRouter(container: Root, app: Omit<App, "go">, routes: Routes, gate: (app: App) => Screen | null): App {
  let loaded = false;
  let generation = 0;
  const full = Object.assign(app, { go }) as App;
  app.root.addEventListener("pointerdown", event => {
    const box = app.root.getBoundingClientRect();
    lastTouch.x = event.clientX - box.left;
    lastTouch.y = event.clientY - box.top;
  }, { capture: true });

  function go(path: string, nav: Nav = {}) {
    const url = __DEMO__ ? "#/" + path : publicPath(path);
    if (path !== currentPath()) {
      if (nav.kind === "none") history.replaceState(null, "", url);
      else history.pushState(null, "", url);
    }
    void render(nav);
  }

  async function flood(color: string) {
    const { x, y } = lastTouch;
    const overlay = document.createElement("div");
    overlay.className = css({ position: "absolute", inset: "0", zIndex: "30", pointerEvents: "none" });
    overlay.style.backgroundColor = color;
    app.root.append(overlay);
    await animate(overlay, [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(140% at ${x}px ${y}px)` }], { duration: 150, easing: ease.glide });
    return () => overlay.remove();
  }

  async function render(nav: Nav) {
    const key = ++generation;
    const [path = "", search = ""] = currentPath().split("?");
    const clear = nav.flood && !reducedMotion() ? flood(nav.flood) : undefined;
    let screen = gate(full);
    try {
      if (!screen) {
        const match = routes.map(([pattern, route]) => [pattern.exec(path), route] as const).find(([m]) => m);
        if (!match) return go("", { kind: "none" });
        const [args, route] = match;
        screen = await route(full, args!.slice(1).map(decodeURIComponent), new URLSearchParams(search), nav);
      }
    } catch (error) {
      console.error(error);
      if (key !== generation) return;
      screen = <section className={css({ height: "100%", display: "grid", placeContent: "center", gap: "24px", padding: "30px", textAlign: "center" })}>
        <h1>{path.startsWith("join/") ? "Den här inbjudan fungerar inte längre." : "Kunde inte öppna spelet."}</h1>
        <button className="btn" onClick={() => go("", { kind: "none" })}>Till startsidan</button>
      </section>;
    } finally {
      if (clear) (await clear)();
    }
    if (key !== generation) return;
    const swap = () => {
      if (key !== generation) return;
      flushSync(() => container.render(<><Fragment key={key}>{screen}</Fragment><Toasts /></>));
      loaded = true;
    };
    if (clear || nav.kind === "none" || !loaded || reducedMotion() || !document.startViewTransition) swap();
    else {
      document.documentElement.dataset.nav = nav.kind ?? "forward";
      document.startViewTransition(swap);
    }
  }

  addEventListener("popstate", () => void render({ kind: "back" }));
  void render({ kind: "none" });
  return full;
}
