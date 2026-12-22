import type { ReactNode } from "react";
import { useLocale } from "../locale";
import { guideLink, type Guide } from "../site";
import { arrowUpIcon } from "./dom";

/** The help and privacy documents also render this navigation at build time. */
export function SiteFooter({ logo, tv, guide }: { logo: ReactNode; tv?: ReactNode; guide?: Guide }) {
  const { t, language } = useLocale();
  const other = language === "sv" ? "en" : "sv";
  return <footer><div className="bound">
    <a href={tv ? "#start" : "/"}>{logo}</a>
    {tv && <a href="/tv">{tv} {t("Visa på tv", "Show on TV")}</a>}
    <a href={guideLink(language, "support")}>Support</a>
    <a href="/regler">{t("Regler för vänner och chatt", "Friends and chat rules")}</a>
    <a href={guideLink(language, "integritet")}>{t("Integritetspolicy", "Privacy policy")}</a>
    <a href="/account/delete">{t("Radera konto", "Delete account")}</a>
    <a lang={other} href={(guide ? guideLink(other, guide) : "") + "?lang=" + other}>{t("English", "Svenska")}</a>
    <a href="#start">{tv ? t("Till rumskoden", "Back to room code") : t("Till toppen", "Back to top")} {arrowUpIcon}</a>
  </div></footer>;
}
