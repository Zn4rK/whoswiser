import { Owl, Piece } from "./owl";
import { svg } from "./dom";
import sofa from "../../../../brand/play-sofa.webp";
import duel from "../../../../brand/play-duel.webp";
import trophy from "../../../../brand/play-trophy.webp";

export const tvIcon = svg(<path d="M5 4h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM9 21h6"/>, 2);
export const arrow = svg(<path d="M4 12h16m-7-7 7 7-7 7"/>);
export const phoneIcon = svg(<path d="M8 2h8q3 0 3 3v14q0 3-3 3H8q-3 0-3-3V5q0-3 3-3ZM11 18h2"/>, 2);

const art = { sofa, duel, all: trophy };

export function ModeArt({ mode }: { mode: keyof typeof art }) {
  return <span className="mode-art">
    <Piece src={art[mode]} clip={mode === "all" ? "trophy" : mode}
      delay={mode === "sofa" ? 350 : mode === "duel" ? 2000 : 3650}/>
  </span>;
}

/** A compact version of the home cards, used when entering a room or opening an invitation. */
export function FeatureHeading({ mode, title, detail }: {
  mode: "sofa" | "duel"; title: string; detail?: string;
}) {
  return <div className={"feature-heading mode-" + mode}>
    <div><h1>{title}</h1>{detail && <span>{detail}</span>}</div>
    <ModeArt mode={mode}/>
  </div>;
}

export function Playroom({ interactive = false }: { interactive?: boolean }) {
  return <div className="playroom">
    <Owl interactive={interactive} />
  </div>;
}
