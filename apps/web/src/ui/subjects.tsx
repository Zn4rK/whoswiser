import { findCategory, MIXED_CATEGORY, type CategoryId } from "@whoswiser/shared";

// Bundle the shared artwork once. Category changes on Cast need no additional requests.
const icons = import.meta.glob<string>("../../../../brand/Categories.xcassets/*.imageset/*.svg", {
  eager: true, import: "default", query: "?inline",
});

export const artwork = (id: CategoryId | "mixed" | "unknown") =>
  icons[`../../../../brand/Categories.xcassets/${id}.imageset/${id}.svg`];

// Only known IDs select images. Names and legacy labels never become URLs or markup.
export function subjectId(name: string) {
  return findCategory(name)?.id ?? (name === MIXED_CATEGORY || name === "mixed" ? "mixed" : "unknown");
}

export function subjectIcon(name: string) {
  const id = subjectId(name);
  return <img className="subject-icon" src={artwork(id) ?? artwork("unknown")}
    width={64} height={64} alt="" aria-hidden="true" draggable={false} />;
}
