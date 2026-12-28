"use client";

import { ViewTransition, type ReactNode } from "react";

/** Remembers where a button is, so the green page of `GrowPage` can open from it. Right before going there. */
export function growFrom(element: Element) {
  const { top, right, bottom, left } = element.getBoundingClientRect();
  const edges = [top, innerWidth - right, innerHeight - bottom, left].map((n) => `${Math.max(0, Math.round(n))}px`);
  document.documentElement.style.setProperty("--grow-inset", edges.join(" "));
}

/** The page the button is on. It stays behind the green one while that grows. */
export function PageBehind({ children }: { children: ReactNode }) {
  return (
    <ViewTransition exit={{ "grow-page": "stay-page", default: "none" }} default="none">
      {children}
    </ViewTransition>
  );
}

/**
 * A page that opens out of the button that led to it, with `growFrom` and the transition type `grow-page`.
 * A browser that cannot do this shows the page at once.
 */
export function GrowPage({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={{ "grow-page": "grow-page", default: "none" }} default="none">
      {children}
    </ViewTransition>
  );
}
