import { mascot } from "./brand";
import { svg } from "./dom";
import { subjectIcon } from "./subjects";

export const tvIcon = svg(<path d="M5 4h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM9 21h6"/>, 2);
export const arrow = svg(<path d="M4 12h16m-7-7 7 7-7 7"/>);
export const phoneIcon = svg(<path d="M8 2h8q3 0 3 3v14q0 3-3 3H8q-3 0-3-3V5q0-3 3-3ZM11 18h2"/>, 2);

// Use the same subject glyphs as the ballot, with independent motion around the mascot.
export function Playroom() {
  return <div className="playroom" aria-hidden="true">
    <div className="glow"/>
    <svg viewBox="0 0 560 480" fill="none" className="orbit">
      <ellipse cx="273" cy="247" rx="270" ry="126" transform="rotate(-23 273 247)"
        stroke="#eee3ff" strokeOpacity=".42" strokeWidth="2.6" strokeDasharray="3 11" strokeLinecap="round"/>
      <g fill="#ffe36c">
        <path d="M127 72 Q130 94 147 96 Q130 100 127 120 Q124 100 107 96 Q124 94 127 72"/>
        <path d="M485 234 Q488 255 504 257 Q488 259 485 280 Q481 259 466 257 Q481 255 485 234"/>
        <circle cx="92" cy="240" r="5"/><circle cx="387" cy="407" r="6"/>
      </g>
      <g fill="#a2ffe1">
        <path d="M350 21 Q352 39 367 41 Q352 44 350 62 Q348 44 333 41 Q348 39 350 21"/>
        <circle cx="44" cy="282" r="6"/><circle cx="433" cy="78" r="4"/>
      </g>
      <g strokeWidth="9" strokeLinecap="round">
        <path d="m93 170 -21 -13m20 37 -30 2M516 290l16 9" stroke="#ff957f"/>
        <path d="m451 369 21 24m-44-11 5 20" stroke="#fddc69"/>
        <path d="M225 426q-7 29-34 25M32 343l9 15" stroke="#84e8cf"/>
      </g>
    </svg>
    <div className="float-tile music">{subjectIcon("musik")}</div>
    <div className="float-tile planet">{subjectIcon("geografi")}</div>
    {mascot()}
    <div className="float-tile crown">{subjectIcon("kungligheter-och-makthavare")}</div>
  </div>;
}

export function ScreenWave() {
  return <svg className="wave" viewBox="0 0 1440 66" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 25 C340 93 680 -44 1110 23 Q1300 57 1440 21 V66 H0Z" fill="var(--colors-cream)" />
  </svg>;
}

export function ModeArt({ mode }: { mode: "sofa" | "duel" | "all" }) {
  return <svg className="mode-art" aria-hidden="true" viewBox="0 0 144 116" stroke="#2b1956" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4.5">
    {mode === "sofa" ? <g transform="rotate(6,72,58)">
      <path d="M32 91v10h12V91m58 0v10h12V91" fill="#362554"/>
      <rect x="22" y="24" width="100" height="62" rx="18" fill="#7945ee"/>
      <path d="M31 43q0-11 14-11h51" stroke="#bca1ff" fill="none" strokeWidth="6"/>
      <path d="M72 41v23" strokeWidth="3.5"/>
      <path d="M35 69h72V58a12 12 0 0 1 24 0v22q0 13-13 13H24Q11 93 11 80V58a12 12 0 0 1 24 0Z" fill="#b994ff"/>
      <path d="M34 79h74" stroke="#7d53df" />
      <path d="M45 37q-4 10-13 13 9 2 13 13 3-11 13-13-10-3-13-13Z" stroke="none" fill="#ffec74"/>
    </g> : mode === "duel" ? <g transform="rotate(-10,72,58)">
      <rect x="18" y="17" width="64" height="79" rx="12" fill="#ff8b89"/>
      <path d="M29 40v-9q0-4 5-4h13" stroke="#ffd4cc" fill="none"/>
      <g transform="rotate(24 97 60)"><rect x="61" y="21" width="62" height="78" rx="12" fill="#fff9ef"/>
        <path d="M95 34 75 62l13-1-2 23 23-32-14 1Z" fill="#ffcd47" strokeWidth="3.4"/>
      </g>
    </g> : <g transform="rotate(9,72,58)">
      <path d="M50 25H22q3 35 33 33m40-33h27q-3 35-33 33" strokeWidth="9" fill="none"/>
      <path d="M50 25H22q3 35 33 33m40-33h27q-3 35-33 33" strokeWidth="3" stroke="#fff4b1" fill="none"/>
      <path d="M40 17h64q-1 48-24 53v12l16 6v9H48v-9l16-6V70Q41 65 40 17Z" fill="#ffab31"/>
      <path d="M51 25q0 31 16 34" fill="none" stroke="#ffe896" strokeWidth="7"/>
      <path d="m72 29 5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1Z" stroke="none" fill="#fff9ef"/>
      <path d="M39 17h66m-56 81h46"/>
    </g>}
  </svg>;
}
