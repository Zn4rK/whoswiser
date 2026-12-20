import { Owl } from "./owl";
import { svg } from "./dom";
import sofa from "../../../../brand/sofa.webp";
import duel from "../../../../brand/duel.webp";
import trophy from "../../../../brand/trophy.webp";

export const tvIcon = svg(<path d="M5 4h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM9 21h6"/>, 2);
export const arrow = svg(<path d="M4 12h16m-7-7 7 7-7 7"/>);
export const phoneIcon = svg(<path d="M8 2h8q3 0 3 3v14q0 3-3 3H8q-3 0-3-3V5q0-3 3-3ZM11 18h2"/>, 2);

const art = { sofa, duel, all: trophy };

export function ModeArt({ mode }: { mode: keyof typeof art }) {
  return <img className="mode-art" src={art[mode]} alt="" draggable={false}/>;
}

// The same folded paper as a live question, with two mode cards behind it.
export function Playroom({ interactive = false }: { interactive?: boolean }) {
  return <div className="playroom">
    <svg aria-hidden="true" viewBox="0 0 560 480" fill="none" stroke="var(--colors-rim)" strokeWidth="2" strokeLinejoin="round">
      <rect x="76" y="79" width="298" height="350" rx="36" transform="rotate(-17 220 278)" fill="var(--colors-lagoon)"/>
      <rect x="193" y="82" width="298" height="346" rx="36" transform="rotate(16 342 278)" fill="var(--colors-butter)"/>
      <g transform="rotate(-4 280 245)">
        <path d="M148 57H400L450 107V385Q450 423 412 423H148Q110 423 110 385V95Q110 57 148 57Z" fill="var(--colors-mist)"/>
        <path d="M400 57V89Q400 107 418 107H450Z" fill="var(--colors-rim)" stroke="none"/>
        <path d="m429 303 18 42 45 12-43 19-12 44-19-42-44-13 42-18Z" fill="var(--colors-gold)"/>
        <g transform="rotate(-12 135 81)" fill="var(--colors-violet)" stroke="none">
          <path d="M95 56c3-44 82-47 82 0 0 25-27 27-27 42h-25c0-30 26-28 26-42 0-15-28-14-30 4Z"/>
          <circle cx="137" cy="122" r="13"/>
        </g>
      </g>
    </svg>
    <Owl interactive={interactive} />
  </div>;
}
