import { RemoteBackend } from "./remote";
import { safeStorage } from "./storage";
import type { Backend } from "./types";

export type { Backend } from "./types";

/**
 * Demo builds and `VITE_BACKEND=local` run the game in the browser; during
 * development `?backend=local` does too. Everything else talks to the Worker
 * (`VITE_API_URL` overrides the origin).
 *
 * The local backend ships the question bank with its answers, so the condition
 * is resolved at build time and the production bundle never contains it.
 */
export async function createBackend(): Promise<Backend> {
  const storage = safeStorage();
  const local =
    __DEMO__ ||
    import.meta.env.VITE_BACKEND === "local" ||
    (import.meta.env.DEV && new URLSearchParams(location.search).get("backend") === "local");
  if (local) return (await import("./local-entry")).createLocalBackend(storage);
  return new RemoteBackend(storage, import.meta.env.VITE_API_URL ?? "");
}
