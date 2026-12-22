import { createContext, useContext } from "react";
import type { Language } from "@whoswiser/shared";
import { categoryLabel } from "../../../packages/shared/src/categories";
import { DEFAULT_LANGUAGE } from "./language";

function locale(language: Language) {
  function t<T>(sv: T, en: T): T { return language === "en" ? en : sv; }
  const questions = (n: number) => n + (n === 1 ? t(" fråga", " question") : t(" frågor", " questions"));
  // Labels are for rendering only. Artwork, voting and storage keep the original category keys.
  const category = (name: string) => categoryLabel(name, language);
  const number = new Intl.NumberFormat(language);
  const time = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return { language, t, category, questions, number, time };
}

export const locales = { sv: locale("sv"), en: locale("en") };
export type Localize = typeof locales.sv.t;
export const LanguageContext = createContext<Language>(DEFAULT_LANGUAGE);
export const useLocale = () => locales[useContext(LanguageContext)];

/** A room can switch language after the host connects or a guest makes a choice. */
export function localizeDocument(language: Language) {
  const { t } = locales[language];
  document.documentElement.lang = language;
  document.querySelector('meta[property="og:locale"]')?.setAttribute("content", t("sv_SE", "en_GB"));
  document.querySelector('meta[property="og:image:alt"]')?.setAttribute("content",
    t("En lila uggla med gul fluga", "A purple owl with a yellow bow tie"));
  const description = t("Samla gänget för soffquiz. Skanna QR-koden eller skriv in rumskoden och svara på mobilen.",
    "Join a Couch Quiz. Scan the QR code on the TV or enter the room code to play on your phone.");
  for (const meta of document.querySelectorAll('meta[name="description"], meta[property="og:description"]')) {
    meta.setAttribute("content", description);
  }
}
