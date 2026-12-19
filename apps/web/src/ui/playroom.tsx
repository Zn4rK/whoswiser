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

// The owl and punctuation drift independently of the painted sky.
export function Playroom() {
  return <div className="playroom" aria-hidden="true">
    <svg viewBox="0 0 560 480" fill="none" className="flight">
      <path d="M22 358c-47-59 31-123 68-86 26 26-41 56-46 6C37 211 221 112 352 115c177 3 227 126 186 182-33 45-59-4-38-11 38-14 40 95-71 101" stroke="white" opacity=".8" strokeWidth="4" strokeDasharray="3 13" strokeLinecap="round"/>
      <g fill="#fff">
        <path d="M171 19q5 24 24 26-19 4-24 26-4-22-24-26 20-2 24-26M524 197q3 19 18 21-15 3-18 20-4-17-19-20 15-2 19-21M119 403q4 21 21 23-17 3-21 22-4-19-21-22 17-2 21-23"/>
        <circle cx="266" cy="12" r="5"/><circle cx="523" cy="338" r="5"/><circle cx="50" cy="205" r="6"/>
      </g>
      <g strokeWidth="8" strokeLinecap="round" stroke="#fff">
        <path d="m43 361 -25 6m39 12-15 23M449 52l16-18m2 38 25-6"/>
      </g>
    </svg>
    <svg viewBox="0 0 104 142" className="question-puff">
      <defs>
        <linearGradient id="lemon" x1="0" x2=".28" y1="0" y2="1">
          <stop stopColor="#fffbb3"/><stop offset=".27" stopColor="#ffe659"/><stop offset=".9" stopColor="#ffae06"/>
        </linearGradient>
        <g id="mark">
          <path d="M19 38C24 5 88 4 85 43 83 65 51 60 51 84" strokeWidth="30" fill="none" strokeLinecap="round"/>
          <circle cx="51" cy="119" r="16" stroke="none"/>
        </g>
      </defs>
      <use href="#mark" fill="#ed7811" stroke="#ed7811" y="6"/>
      <use href="#mark" fill="url(#lemon)" stroke="url(#lemon)"/>
      <path d="M12 33Q17 15 43 11M44 114l2-2" stroke="#fff8d1" strokeWidth="5" strokeLinecap="round" fill="none"/>
    </svg>
    {mascot()}
    <img className="floating-cup" src={trophy} alt="" draggable={false}/>
  </div>;
}

export function ScreenWave() {
  return <svg className="wave" viewBox="0 0 1440 96" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 56Q38 16 108 30Q160-2 226 39Q317 20 376 64Q434 42 478 60Q553 21 624 52Q684 6 773 46Q849 12 925 59Q1000 26 1064 47Q1136-14 1234 36Q1302 3 1351 39Q1394 26 1440 52V96H0Z" fill="#ffffff85"/>
    <path d="M0 46Q45 21 120 58Q216 0 312 51Q393 38 435 70Q523 49 586 76Q641 45 697 64Q778 22 852 61Q914 45 987 69Q1070 18 1156 53Q1245 20 1303 60Q1373 24 1440 44V96H0Z" fill="#fcfbff"/>
  </svg>;
}
