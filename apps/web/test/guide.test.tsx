import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { GuidePage } from "../src/guide";
import { guideInfo, guideLink, guidePath, roomPath } from "../src/site";
import { LanguageContext } from "../src/locale";
import { CommunityRules } from "../src/community";
import { Landing } from "../src/landing";

it.each(["support", "integritet"] as const)("makes /%s readable without an app, account or browser session", guide => {
  const href = "/" + guide;
  expect(guidePath(href)).toBe(guide);
  expect(guidePath(href + "/")).toBe(guide);
  expect(guidePath(href + "/other")).toBeUndefined();
  expect(roomPath(href)).toBeNull();
  const html = renderToStaticMarkup(<GuidePage guide={guide} logo="/logo.svg" owl="/owl.webp"/>);
  expect(html).toContain("<h1>" + guideInfo("en", guide).title + "</h1>");
  expect(html).toContain("Eagerpatch AB");
  expect(html).toContain('href="mailto:support@whoswiser.com"');
  expect(html).toContain('href="/account/delete"');
  expect(html).not.toMatch(/<(form|input|script)\b/);
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) expect(html).toContain('id="' + id + '"');
  for (const page of [<Landing/>, <CommunityRules/>]) {
    expect(renderToStaticMarkup(page).split("<footer>")[1]).toContain('href="' + guideLink("en", guide) + '"');
  }
});

it("explains individual and shared data, reporting, retention and deletion", () => {
  const html = renderToStaticMarkup(<LanguageContext value="sv">
    <GuidePage guide="integritet" logo="/logo.svg" owl="/owl.webp"/>
  </LanguageContext>);
  for (const fact of ["Apple", "Google", "Cloudflare", "enhets-ID", "spårning", "fyra timmar",
    "200 meddelanden", "90 dagar", "moderator", "spelar-ID", "gästprofil", "radera ditt konto"]) {
    expect(html).toContain(fact);
  }
  expect(html).toContain('href="/regler#anmal"');
  for (const path of ["/", "/regler", "/account/delete", "/cast", "/play/ABC456", "/join/ABC45"]) {
    expect(guidePath(path)).toBeUndefined();
  }
});
