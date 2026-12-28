"use client";

import { useEffect } from "react";

/** Which way someone goes, so the next page can come in from that side. What each one does is in app/motion.css. */
export type Way = "forward" | "back" | "stay" | "rise" | "land" | "none";

/** For a move that is not a link, right before it. A link says it with `data-nav`, and goes forward without. */
export function heading(way: Way) {
  document.documentElement.dataset.nav = way;
}

/** Follows every link, and the browser's own back and forward. Once, around all pages. */
export function Direction() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element && event.target.closest<HTMLElement>("a[href]");
      if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      document.documentElement.dataset.nav = link.dataset.nav ?? "forward";
    };
    const onHistory = () => heading("none");
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onHistory);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onHistory);
    };
  }, []);
  return null;
}
