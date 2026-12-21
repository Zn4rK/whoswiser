import type { ReactNode } from "react";

/** Decorative icons, always paired with visible text or an accessible label. */
export function svg(path: ReactNode, strokeWidth = 2) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>;
}

export const checkIcon = svg(<path d="m4 12 5.5 5.5L20 6.5"/>, 2.4);
export const stopwatchIcon = svg(<><circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 0v4m6.8 1.2 1.4-1.4M12 14l3-3"/></>);
export const lockIcon = svg(<><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></>);
export const crossIcon = svg(<path d="m5.5 5.5 13 13m0-13-13 13"/>, 2.4);
export const arrowUpIcon = svg(<path d="M12 20V4m-7 7 7-7 7 7"/>);
export const arrowOutIcon = svg(<path d="M5 19 19 5M7 5h12v12"/>);
