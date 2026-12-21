import type { Ref } from "react";
import { findCategory, MIXED_CATEGORY } from "@whoswiser/shared";
import { columns, ids } from "./topic-posters.json";
import posters from "./topic-posters.webp";

// One cacheable sheet of the models' final poses, even without WebGL.
const rows = Math.ceil(ids.length / columns);
const artwork = new Map(ids.map((id, i) => [id, {
  backgroundImage: `url("${posters}")`,
  backgroundSize: `${columns * 100}% ${rows * 100}%`,
  backgroundPosition: `${i % columns * 100 / (columns - 1)}% ${Math.floor(i / columns) * 100 / (rows - 1)}%`,
}]));

export function subjectId(name: string) {
  return findCategory(name)?.id ?? (name === MIXED_CATEGORY || name === "mixed" ? "mixed" : "unknown");
}

export function subjectIcon(name: string, slot?: Ref<HTMLElement>, ready = false) {
  const id = subjectId(name);
  return <i className="subject-icon" aria-hidden="true" data-ready={ready || undefined}>
    <i data-still={id} style={artwork.get(id) ?? artwork.get("unknown")}/>
    {slot && <i ref={slot}/>}
  </i>;
}
