import { useLayoutEffect, type RefObject } from "react";

let last: { left: number; at: number } | null = null;

/**
 * Both desa pages have their own tabs, so the white mark is a new one on each. This lets the new one go on from
 * where the old one was, also when that was still halfway.
 */
export function useCarriedPlace(mark: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = mark.current;
    if (!element) return;
    const from = last && performance.now() - last.at < 100 ? last.left - element.getBoundingClientRect().left : 0;
    last = null;
    if (Math.abs(from) > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      element.animate([{ translate: `${from}px` }, { translate: "0px" }], { duration: 240, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
    }
    return () => {
      last = { left: element.getBoundingClientRect().left, at: performance.now() };
    };
  }, [mark]);
}
