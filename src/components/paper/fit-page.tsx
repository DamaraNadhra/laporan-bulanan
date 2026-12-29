"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** The page's normal text size, in px on a sheet of 297mm. About 13 pt on paper. */
const NORMAL = 18;
/** The smallest that is still readable on paper: about 7 pt. */
const SMALLEST = 9.5;
/** The text of a page that does not fit on one sheet anyway. */
const OVER = 13;
/** Room for a line breaking differently in print than on screen. */
const SPARE = 6;

/**
 * What a page tries, one after the other, each down to its own smallest text: as drawn, with less white space, with the
 * points in two columns, and as three columns of text. `splits` are shares of the width for the figures, the best looking first.
 */
const LAYOUTS = [
  { name: "roomy", smallest: 15, splits: [0.48, 0.54, 0.42] },
  { name: "tight", smallest: 14, splits: [0.48, 0.54, 0.42] },
  { name: "tight columns", smallest: 12, splits: [0.45, 0.52, 0.38, 0.32] },
  { name: "tight flow", smallest: 0, splits: [0] },
];

function fit(page: HTMLElement, smallest: number) {
  // Gives the page its A4 width while measuring, on a phone too, so printing from a phone fits as well.
  page.dataset.paper = "measuring";
  const height = (page.offsetWidth * 210) / 297 - SPARE;
  const set = (size: number) => page.style.setProperty("--scale", String(size / NORMAL));
  const halves = page.querySelector("[data-halves]") !== null;
  const fits = () => {
    for (const { name, smallest: least, splits } of LAYOUTS) {
      page.dataset.fit = name;
      for (let size = NORMAL; size >= Math.max(least, smallest); size -= 0.5) {
        set(size);
        for (const split of halves ? splits : [0]) {
          page.style.setProperty("--split", String(split));
          if (page.scrollHeight <= height) return true;
        }
      }
    }
    return false;
  };
  if (!fits()) {
    page.dataset.fit = "over";
    set(OVER);
  }
  page.dataset.paper = "done";
}

/** Makes the text on an A4 page as large as fits. When even `smallest` is too much, it goes on to a next page at a readable size. */
export function FitPage({ className, smallest = SMALLEST, children }: { className?: string; smallest?: number; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const page = ref.current;
    if (!page) return;
    fit(page, smallest);
    let current = true;
    document.fonts.ready.then(() => current && fit(page, smallest));
    // Not on the screen yet: nothing can be measured until the window is wide enough to show it.
    const watch = page.offsetWidth ? null : new ResizeObserver(() => {
      if (!page.offsetWidth) return;
      watch?.disconnect();
      fit(page, smallest);
    });
    watch?.observe(page);
    return () => {
      current = false;
      watch?.disconnect();
    };
  }, [children, smallest]);
  return (
    <article ref={ref} className={className} data-paper="">
      {children}
    </article>
  );
}
