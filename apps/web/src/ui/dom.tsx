import type { ReactNode } from "react";

/** Decorative icons, always paired with visible text or an accessible label. */
export function svg(path: ReactNode, strokeWidth = 2.6) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>;
}

export const checkIcon = svg(<path d="m4 12 5.5 5.5L20 6.5"/>, 3.2);
export const crossIcon = svg(<path d="m5.5 5.5 13 13m0-13-13 13"/>, 3.2);
export const arrowUpIcon = svg(<path d="M12 20V4m-7 7 7-7 7 7"/>);
export const arrowOutIcon = svg(<path d="M5 19 19 5M7 5h12v12"/>);
