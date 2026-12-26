"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** The page's text size, from normal (about 11 pt) to the smallest that is still readable on paper (about 7 pt). */
const SCALES = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65];
/** Room for a line breaking differently in print than on screen. */
const SPARE = 6;
/** The text size of a page that does not fit on one sheet anyway. */
const OVER = 0.8;

function fit(page: HTMLElement, smallest: number) {
  // Gives the page its A4 width while measuring, on a phone too, so printing from a phone fits as well.
  page.dataset.paper = "measuring";
  delete page.dataset.tight;
  delete page.dataset.over;
  const height = (page.offsetWidth * 297) / 210 - SPARE;
  for (const scale of SCALES.filter((s) => s >= smallest)) {
    page.style.setProperty("--scale", String(scale));
    if (page.scrollHeight <= height) {
      page.dataset.paper = "done";
      return;
    }
  }
  // The smallest text and still too much: give up white space before going on to a second page.
  page.dataset.tight = "";
  if (page.scrollHeight <= height) {
    page.dataset.paper = "done";
    return;
  }
  delete page.dataset.tight;
  page.style.setProperty("--scale", String(OVER));
  page.dataset.over = "";
  page.dataset.paper = "done";
}

/** Makes the text on an A4 page as large as fits. When even the smallest is too much, it goes on to a next page at a readable size. */
export function FitPage({ className, smallest = 0, children }: { className?: string; smallest?: number; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const page = ref.current;
    if (!page) return;
    fit(page, smallest);
    let current = true;
    document.fonts.ready.then(() => current && fit(page, smallest));
    return () => {
      current = false;
    };
  }, [children, smallest]);
  return (
    <article ref={ref} className={className} data-paper="">
      {children}
    </article>
  );
}
