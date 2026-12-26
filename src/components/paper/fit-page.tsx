"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** The page's text size, from normal to the smallest that is still readable on paper (about 7 pt). */
const SCALES = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65];
/** Room for a line breaking differently in print than on screen. */
const SPARE = 6;

function fit(page: HTMLElement) {
  // Gives the page its A4 width while measuring, on a phone too, so printing from a phone fits as well.
  page.dataset.paper = "measuring";
  delete page.dataset.tight;
  const height = (page.offsetWidth * 297) / 210 - SPARE;
  for (const scale of SCALES) {
    page.style.setProperty("--scale", String(scale));
    if (page.scrollHeight <= height) break;
  }
  // The smallest text and still too much: give up white space before going on to a second page.
  if (page.scrollHeight > height) page.dataset.tight = "";
  page.dataset.paper = "done";
}

/** Makes the text on an A4 page as large as fits. When even the smallest is too much, printing goes on to a next page. */
export function FitPage({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const page = ref.current;
    if (!page) return;
    fit(page);
    let current = true;
    document.fonts.ready.then(() => current && fit(page));
    return () => {
      current = false;
    };
  }, [children]);
  return (
    <article ref={ref} className={className} data-paper="">
      {children}
    </article>
  );
}
