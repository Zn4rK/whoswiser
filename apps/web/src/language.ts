import type { Language } from "@whoswiser/shared";
import { guidePath } from "./site";

export const DEFAULT_LANGUAGE: Language = "en";
const isLanguage = (value: unknown): value is Language => value === "sv" || value === "en";

/** App links take priority over translated guide URLs and the current tab's choice. */
export function pageLanguage(): Language {
  const query = new URLSearchParams(location.search).get("lang");
  const prefix = guidePath(location.pathname) ? location.pathname.split("/")[1] : null;
  const explicit = isLanguage(query) ? query : isLanguage(prefix) ? prefix : null;
  const key = "whoswiser:language";
  let choice: string | null = null;
  try {
    if (explicit) sessionStorage.setItem(key, explicit);
    else choice = sessionStorage.getItem(key);
  } catch { /* The current page can still use the app link when storage is disabled. */ }
  return explicit ?? (isLanguage(choice) ? choice : DEFAULT_LANGUAGE);
}
