import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CommunityRules } from "../src/community";
import { Landing } from "../src/landing";
import { duelInvite, isRulesPage, roomPath } from "../src/site";

it("links to a dedicated public rules page from the room entrance", () => {
  expect(renderToStaticMarkup(<Landing />)).toMatch(/<footer>.*href="\/regler"/s);
  for (const path of ["/regler", "/regler/"]) {
    expect(isRulesPage(path)).toBe(true);
    expect(duelInvite(path)).toBeUndefined();
    expect(roomPath(path)).toBeNull();
  }
  for (const path of ["/regler/foo", "/account/delete", "/play", "/join/ABC45", "/"]) {
    expect(isRulesPage(path)).toBe(false);
  }
});

it("provides direct links to reporting and retention guidance without a web chat", () => {
  const html = renderToStaticMarkup(<CommunityRules />);
  expect(html).toContain('id="anmal"');
  expect(html).toContain('id="sparas"');
  expect(html).toContain('href="/account/delete"');
  expect(html).toContain('href="whoswiser://home"');
  expect(html).not.toMatch(/<(form|textarea|input)\b/);
});
