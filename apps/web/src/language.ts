import type { Language } from "@whoswiser/shared";

/** App links can override the browser preference. Browser region is not a game setting. */
export function preferredLanguage(languages: readonly string[], override?: string | null): Language {
  if (override === "sv" || override === "en") return override;
  for (const tag of languages) {
    const id = tag.toLowerCase().split(/[-_]/)[0];
    if (id === "sv" || id === "en") return id;
  }
  return "en";
}

/** Keep explicit language choices through navigation and the sign-in callback in this tab. */
export function pageLanguage(): Language {
  const query = new URLSearchParams(location.search).get("lang");
  const explicit = query === "sv" || query === "en" ? query : location.pathname?.startsWith("/en/") ? "en" : null;
  const key = "whoswiser:language";
  let choice: string | null = null;
  try {
    choice = sessionStorage.getItem(key);
    if (explicit) sessionStorage.setItem(key, explicit);
  } catch { /* The current page can still use the app link when storage is disabled. */ }
  return preferredLanguage(navigator.languages?.length ? navigator.languages : [navigator.language], explicit ?? choice);
}
