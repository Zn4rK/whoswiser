import { createContext, useContext } from "react";
import type { Language } from "@whoswiser/shared";
import { categoryLabel } from "../../../packages/shared/src/categories";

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
export const LanguageContext = createContext<Language>("sv");
export const useLocale = () => locales[useContext(LanguageContext)];
