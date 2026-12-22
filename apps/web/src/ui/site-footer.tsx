import type { ReactNode } from "react";
import { arrowUpIcon } from "./dom";

/** The help and privacy documents also render this navigation at build time. */
export function SiteFooter({ logo, tv }: { logo: ReactNode; tv?: ReactNode }) {
  return <footer><div className="bound">
    <a href={tv ? "#start" : "/"}>{logo}</a>
    {tv && <a href="/tv">{tv} Visa på tv</a>}
    <a href="/support">Support</a>
    <a href="/regler">Regler för vänner och chatt</a>
    <a href="/integritet">Integritetspolicy</a>
    <a href="/account/delete">Radera konto</a>
    <a href="#start">{tv ? "Till rumskoden" : "Till toppen"} {arrowUpIcon}</a>
  </div></footer>;
}
