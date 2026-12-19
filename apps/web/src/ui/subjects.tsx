import { findCategory, MIXED_CATEGORY, type CategoryId } from "@whoswiser/shared";
import { svg } from "./dom";

/** Original outline glyphs on a 24-unit grid. No emoji/font dependency on Cast. */
const path = (d: string) => <path d={d} />;
const dot = (x: number, y: number, r = 1.35) => <circle cx={x} cy={y} r={r} fill="currentColor" stroke="none"/>;
const world = <circle cx="12" cy="12" r="9.5"/>;

const subjects: Record<CategoryId, React.ReactElement> = {
  geografi: <>{world}{path("M3 12h18 M12 2.5c-5.8 4.7-5.8 14.3 0 19 5.8-4.7 5.8-14.3 0-19Z")}</>,
  "flaggor-och-huvudstader": path("M5 22V4c6-5 9 5 15 0v10c-6 5-9-5-15 0"),
  historia: <>{path("m2 8 10-6 10 6H2Zm3 3v6m4.7-6v6m4.6-6v6m4.7-6v6M3 20.5h18")}{dot(12,5.4,1)}</>,
  "kungligheter-och-makthavare": path("m2 6 5.5 5L12 3l4.5 8L22 6l-2.5 11h-15L2 6ZM6 21h12"),
  vetenskap: path("M9 2h6m-2 0 3 8-5 2-3-8Zm1 10a6 6 0 0 1-2 11M3 16h10m-9 5h16M8 16v4"),
  rymden: <>{path("M6 13C9 6 15 2.5 21 3c.4 6.5-3.1 12-10 15l-5-5Zm2-4H5l-3 5 4-1m9 3v3l-5 3 1-4m-5-1-3 4")}{dot(15,9,2)}</>,
  "teknik-och-uppfinningar": path("M9 17c0-3-4-4-4-8a7 7 0 1 1 14 0c0 4-4 5-4 8H9ZM10 21h4m-2-5v-5l-2-2m2 2 2-2"),
  "kropp-och-knopp": path("M12 5a3 3 0 0 0-6 1 4 4 0 0 0-2 7 4 4 0 0 0 2 6 3.2 3.2 0 0 0 6-1V5Zm0 0a3 3 0 0 1 6 1 4 4 0 0 1 2 7 4 4 0 0 1-2 6 3.2 3.2 0 0 1-6-1M6 6q0 3 2 3m10-3q0 3-2 3m-8 5-2 1m10-1 2 1"),
  djur: <>{dot(3.7,10,2.4)}{dot(8.7,5.2,2.6)}{dot(15.3,5.2,2.6)}{dot(20.3,10,2.4)}<path fill="currentColor" d="M5 17c0-2 4.3-7 7-7s7 5 7 7a3 3 0 0 1-4 3q-3-1-6 0a3 3 0 0 1-4-3Z"/></>,
  "natur-och-vader": path("M5 13a5 5 0 1 1 9-5M9 1.5v1M3 4l1 1m-2 5h1m13-7-1 1M9 21a4 4 0 1 1 1-8 5 5 0 0 1 9 1 3.5 3.5 0 0 1-.5 7Z"),
  "sprak-och-ord": <>{path("M3 10c0-5 4-7 9-7s9 2 9 7-4 8-9 8h-2l-6 4 1-7q-2-2-2-5Z")}{dot(8,10.5)}{dot(12,10.5)}{dot(16,10.5)}</>,
  litteratur: path("M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2Zm0 0v15M6 8l2 .5M6 12l2 .5m8-4 2-.5m-2 4.5 2-.5"),
  "barn-och-unga": <>{path("M5 9a3.6 3.6 0 1 1 5-4h4a3.6 3.6 0 1 1 5 4c4 7 0 12-7 12S1 16 5 9Z")}{dot(8,11)}{dot(16,11)}{dot(12,15,2)}</>,
  "konst-och-design": <>{path("M12 2.5C0 2.5-1 21.5 12 21.5c5 0-1-6 4-6 9 0 6-13-4-13Z")}{dot(7,12)}{dot(9,7.8)}{dot(13.5,7)}{dot(17,10)}</>,
  "mytologi-och-legender": <>{path("M4 20c-1-6 3-12 9-13l1-5 4 5h4l-3 4 2 6-3 2-6-4-2 6M5 14l-3-2 6-2-2-5 5 3")}{dot(15.5,11.3)}</>,
  musik: <>{path("M8 18V6l12-3v12M8 10l12-3")}{dot(5.5,18,3.5)}{dot(17.5,15,3.5)}</>,
  film: <>{path("M3 10h18v10H3Zm0 0L2 6l18-4 1 4L3 10Zm4-5 3 3m3-4 3 3")}<path fill="currentColor" stroke="none" d="M10 12v6l6-3Z"/></>,
  "tv-serier": <><rect x="2" y="7" width="20" height="14" rx="4"/>{path("m7 2 5 5 5-5m-7 14q2 2 4 0")}{dot(8,12.5)}{dot(16,12.5)}</>,
  sport: <>{world}<path fill="currentColor" d="m12 8 4 3-1.6 4.5H9.6L8 11Z"/>{path("M12 3v5m4 3 5-2m-7 6 3 5m-7-5-3 5m1-9L3 9")}</>,
  spel: <>{path("M12 6c-7-3-9 0-10 11 0 4 2.5 4 6-1h8c3.5 5 6 5 6 1-1-11-3-14-10-11ZM6 11h4m-2-2v4")}{dot(15,12)}{dot(18,9.5)}</>,
  "mat-och-dryck": <>{path("M3 21 8 3q11 1 13 13L3 21Zm4-14q8 1 10 10")}{dot(10,12,1.7)}{dot(13,15.5)}{dot(7.5,16)}</>,
  "foretag-och-varumarken": <><rect x="2" y="7" width="20" height="13" rx="3"/>{path("M8 6V3h8v3M2 11q10 5 20 0m-10 1v3")}</>,
  "vardag-och-traditioner": <>{path("M2 22 7 7q6 2 10 10L2 22ZM6 11l7 7m-9-2 4 4m3-15 1-3m7 11 3-1m-7-4 1-2 3 1 1-3")}{dot(21,8.5)}</>,
  "fordon-och-resor": path("M2 9 4 7l9 1 5-5c3-3 6 0 3 3l-5 5 1 9-2 2-4-8-4 4v3l-1 1-4-4 1-1h3l4-4Z"),
};
const die = <><rect x="3" y="3" width="18" height="18" rx="5"/>{dot(8,8)}{dot(16,8)}{dot(12,12)}{dot(8,16)}{dot(16,16)}</>;
const sparkle = path("M12 2q2 9 10 10-8 1-10 10-2-9-10-10 8-1 10-10Z");

// The SVG builder receives only static markup. Never interpolate room data into a path.
export function subjectGlyph(name: string) {
  const subject = findCategory(name);
  return subject ? subjects[subject.id] : name === MIXED_CATEGORY ? die : sparkle;
}

export const subjectIcon = (name: string) =>
  <i className="subject-icon" aria-hidden="true">{svg(subjectGlyph(name), 2)}</i>;
