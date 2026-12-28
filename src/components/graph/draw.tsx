"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** A graph draws itself when someone gets to it, not while it is still below the screen. Without this it is simply there. */
export function Draw({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || element.getBoundingClientRect().top < innerHeight * 0.9) return;
    element.dataset.draw = "later";
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        delete element.dataset.draw;
        seen.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    seen.observe(element);
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
