import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { CATEGORIES, type Language, type RoomView } from "@whoswiser/shared";
import englishTotals from "../../../packages/shared/src/questions/counts.en.json";
import { Landing } from "../src/landing";
import { CommunityRules } from "../src/community";
import { GuidePage } from "../src/guide";
import { guideLink, guidePath } from "../src/site";
import { pageLanguage } from "../src/language";
import { LanguageContext } from "../src/locale";
import { guestPreference, roomLocale } from "../src/room/language";
import { Ballot, MyVote, VoteSummary } from "../src/room/ballot";
import { Board, LanguageChoice, OpenRoomInApp, Stage } from "../src/room/views";

afterEach(() => vi.unstubAllGlobals());

function render(page: ReactNode, language: Language = "en") {
  return renderToStaticMarkup(<LanguageContext value={language}>{page}</LanguageContext>);
}

const lobby: RoomView = {
  code: "ABC234", phase: "lobby", serverNow: 0, index: -1, total: 10, game: 1, question: null,
  you: null, players: [], answered: 0, choice: null, correctChoice: null, yourAnswerCorrect: null,
  language: "sv",
};

it("starts in English even on Swedish devices and remembers only explicit language choices", () => {
  const values = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { setItem: values.set.bind(values), getItem: values.get.bind(values) });
  vi.stubGlobal("navigator", { language: "sv-SE", languages: ["sv-SE", "en"] });
  const visit = (path: string) => {
    vi.stubGlobal("location", new URL(path, "https://whoswiser.com"));
    return pageLanguage();
  };
  for (const path of ["/", "/?lang=fr", "/play/ABC234", "/support", "/integritet", "/regler", "/cast"]) {
    expect(visit(path)).toBe("en");
  }
  expect(values.size).toBe(0);
  expect(visit("/support?lang=sv")).toBe("sv");
  expect(visit("/account/delete#state=test")).toBe("sv");
  expect(visit("/play/ABC234?lang=invalid")).toBe("sv");
  expect(visit("/en/privacy")).toBe("en");
  expect(visit("/sv/support")).toBe("sv");
  expect(visit("/sv/support?lang=en")).toBe("en");
  expect(visit("/")).toBe("en");
  expect(visit("/en/support?lang=sv")).toBe("sv");
  expect(visit("/")).toBe("sv");
  vi.stubGlobal("sessionStorage", undefined);
  expect(visit("/")).toBe("en");
  expect(visit("/?lang=sv")).toBe("sv");
  expect(visit("/sv/integritet")).toBe("sv");
});

it("defaults guests to the site, keeps follow-TV explicit and trusts a reconnected seat", () => {
  const guest = guestPreference(null, "en");
  expect(guest).toBe("en");
  expect(guestPreference("sv", "en")).toBe("sv");
  expect(guestPreference("invalid", "sv")).toBe("sv");
  expect(roomLocale(false, undefined, "sv", "en")).toBe("en");
  expect(roomLocale(false, { ...lobby, language: undefined }, "sv", "en")).toBe("en");
  expect(roomLocale(true, lobby, guest, "en")).toBe("en");
  expect(roomLocale(true, lobby, guestPreference("", "en"), "en")).toBe("sv");
  expect(roomLocale(false, lobby, guest, "en")).toBe("sv");
  expect(roomLocale(false, { ...lobby, language: "en" }, "sv", "sv")).toBe("en");
  expect(roomLocale(true, { ...lobby, you: "Mira", language: "sv" }, "en", "en")).toBe("sv");
  expect(roomLocale(true, { ...lobby, you: "Mira", language: "en" }, "sv", "sv")).toBe("en");
  const choice = render(<LanguageChoice value="en" onChange={() => {}} />);
  expect(choice).toContain("Same as TV");
  expect(choice).toContain('lang="sv"');
  expect(choice).toContain('value="en"');
});

it("localizes vote labels and sort order while keeping canonical identifiers and artwork", () => {
  const mine = { categories: ["Musik"], count: 1 };
  const voting = {
    categories: ["Musik", "Blandat", "Geografi", "Djur", "Vetenskap", "Rymden"], counts: [1, 10],
    maxCount: 20, leaders: [{ category: "Musik", votes: 1 }], voters: 1, mine,
  };
  const html = render(<Ballot voting={voting} submit={() => {}} close={() => {}} />);
  const order = Array.from(html.matchAll(/aria-label="([^"]*)" aria-pressed/g), m => m[1]);
  expect(order).toEqual(["Mixed", "Animals", "Geography", "Music", "Science", "Space"]);
  expect(html).toContain('data-still="musik"');
  expect(render(<MyVote vote={mine}/>)).toContain("1 question<");
  expect(render(<VoteSummary voting={voting} total={2}/>)).toContain("2 questions · 1 voted");
  expect(voting.mine.categories).toEqual(["Musik"]);
});

it("keeps the player name and answer texts intact, using English labels and times on both screens", () => {
  const view: RoomView = {
    ...lobby, language: "en", phase: "reveal", index: 0, answered: 1, choice: 1,
    players: [{ name: "Musik", score: 1, choice: 1 }], correctChoice: 1, you: "Musik",
    yourAnswerCorrect: true, yourElapsedMs: 1351,
    question: {
      round: 0, index: 0, total: 10, category: "Historia", topic: "History",
      question: "Which year?", options: ["1900", "1910", "1920", "1930"],
      startsAt: 0, serverNow: 0, timeLimitMs: 20_000,
    },
    details: { explanation: "A historical fact.", difficulty: "medium", source: null },
  };
  for (const tv of [true, false]) {
    const page = render(<Stage room={tv ? { ...view, you: null } : view}
      tv={tv} deadline={0} answer={() => {}} pendingAnswer={null} onTick={() => {}}/>);
    expect(page).toContain("Question 1 of 10");
    expect(page).toContain("Question closed");
    expect(page).toContain('aria-label="History"');
    expect(page).not.toContain('class="sofa-label"');
    expect(page).toContain("A historical fact.");
    expect(page).toContain("Medium");
    if (tv) expect(page).not.toContain("Your time");
    else {
      expect(page).toContain("Musik (you)");
      expect(page).toContain("Your time · 1.4 s");
      expect(page).toContain("Correct! +1 point");
    }
  }
  expect(render(<Board room={{ ...view, phase: "finished" }} tv={false}/>)).toContain("You won!");
});

it("hands only a valid public room code to the app and keeps review rooms isolated", () => {
  vi.stubGlobal("location", new URL("https://whoswiser.com/play/abc234?lang=sv#fragment"));
  const action = <OpenRoomInApp code="abc234"/>;
  expect(render(action)).toContain('href="whoswiser://play/ABC234"');
  expect(render(action)).toContain("Open in app");
  expect(render(action, "sv")).toContain("Öppna i appen");
  for (const code of ["ABC23", "ABC234?ticket=other", "ABC234/next", "ABC01L"]) {
    expect(render(<OpenRoomInApp code={code}/>)).toBe("");
  }
  vi.stubGlobal("location", new URL("https://whoswiser-review.eagerpatch.workers.dev/play/abc234"));
  expect(render(action)).toBe("");
});

it("uses playable English counts on the landing page", () => {
  const html = renderToStaticMarkup(<Landing/>);
  expect(html).toContain('href="?lang=sv">Svenska</a>');
  expect(render(<Landing/>, "sv")).toContain('href="?lang=en">English</a>');
  const count = Object.values(englishTotals).reduce((a, b) => a + b, 0);
  expect(html).toContain(count.toLocaleString("en") + " questions in 24 categories");
  for (const { en } of CATEGORIES) expect(html).toContain(">" + en + "</strong>");
  expect(html).toContain("Join quiz");
  expect(html).toContain("Play Everyone");
});

it("guides both players to the right beta installation without creating a web duel", () => {
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone)" });
  const invite = render(<Landing invite="ABC23"/>);
  expect(invite).toContain("Copy duel code ABC23");
  expect(invite).toContain('href="whoswiser://join/ABC23"');
  expect(invite).toContain("Both players need their own account");
  expect(invite).toContain("Apple or Google");
  expect(invite).toContain("separate beta invitation");
  expect(invite).toContain("apps.apple.com/app/testflight/id899247664");
  expect(invite).toContain('href="?lang=sv"');
  expect(invite).not.toContain("<form");
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14)" });
  const swedish = render(<Landing invite="ABC23"/>, "sv");
  expect(swedish).toContain("Ni behöver varsitt konto");
  expect(swedish).toContain("Kopiera duellkod ABC23");
  expect(swedish).toContain("play.google.com/store/apps/details?id=com.eagerpatch.whoswiser");
  expect(swedish).toContain('href="/sv/support#duell"');
  expect(swedish).not.toContain("TestFlight");
  expect(render(<Landing invalid/>)).not.toContain("whoswiser://join/");
  for (const host of ["whoswiser-review", "whoswiser-play-review"]) {
    vi.stubGlobal("location", new URL("https://" + host + ".eagerpatch.workers.dev/join/ABC23"));
    const demo = render(<Landing invite="ABC23"/>);
    expect(demo).toContain("demo accounts");
    expect(demo).not.toMatch(/whoswiser:\/\/join|play\.google\.com|apps\.apple\.com/);
  }
});

it("preserves help links and section anchors in both sets of standalone guides", () => {
  for (const guide of ["support", "integritet"] as const) {
    const link = guideLink("en", guide);
    expect(guidePath(link)).toBe(guide);
    expect(guidePath(guideLink("sv", guide))).toBe(guide);
    const page = <GuidePage guide={guide} logo="/logo.svg" owl="/owl.webp"/>;
    const html = render(page);
    const ids = (source: string) => Array.from(source.matchAll(/<section id="([^"]+)"/g), m => m[1]);
    expect(ids(html)).toEqual(ids(render(page, "sv")));
    expect(html).toContain('href="mailto:support@whoswiser.com"');
    expect(html).toContain('href="/account/delete"');
    expect(html).toContain(guide === "support" ? "Help and support" : "Privacy policy");
    expect(render(<CommunityRules/>)).toContain('href="' + link + '"');
  }
});
