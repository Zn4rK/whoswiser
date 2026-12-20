import { mascot } from "./brand";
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

// A fan of quiz cards. All the decoration sits on the outer corners.
export function Playroom() {
  return <div className="playroom" aria-hidden="true">
    <svg viewBox="0 0 560 480" fill="none" strokeLinejoin="round" strokeLinecap="round">
      <g transform="rotate(-17 220 278)">
        <rect x="76" y="79" width="298" height="350" rx="32" fill="#D4F5E9" stroke="#90D9BF" strokeWidth="3"/>
        <path d="M98 346v39q0 20 20 20h42" stroke="#4EC99E" strokeWidth="12"/>
      </g>
      <g transform="rotate(16 342 278)">
        <rect x="193" y="82" width="298" height="346" rx="32" fill="#FFE5D4" stroke="#FFBE91" strokeWidth="3"/>
        <path d="M467 145v-20q0-20-20-20h-34" stroke="#FFA66B" strokeWidth="12"/>
      </g>
      <g transform="rotate(-4 280 245)">
        <rect x="118" y="67" width="340" height="366" rx="38" fill="#B5A3FF"/>
        <rect x="110" y="57" width="340" height="366" rx="38" fill="white" stroke="#6540E8" strokeWidth="4"/>
        <rect x="124" y="71" width="312" height="338" rx="26" fill="#E9E2FF"/>
        <path d="m429 303 18 42 45 12-43 19-12 44-19-42-44-13 42-18Z" fill="#FFCF4A" stroke="white" strokeWidth="7"/>
        <g transform="rotate(-12 135 81)" stroke="#6540E8" fill="#FFF9EF" strokeWidth="5">
          <path d="M95 56c3-44 82-47 82 0 0 25-27 27-27 42h-25c0-30 26-28 26-42 0-15-28-14-30 4Z"/>
          <circle cx="137" cy="122" r="13"/>
        </g>
      </g>
    </svg>
    {mascot()}
  </div>;
}
