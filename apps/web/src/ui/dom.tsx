import type { ReactNode } from "react";

/** Decorative icons, always paired with visible text or an accessible label. */
export function svg(path: ReactNode, strokeWidth = 2.6) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>;
}
