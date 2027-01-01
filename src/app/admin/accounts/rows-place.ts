import { useEffect, useLayoutEffect, useRef, type UIEvent } from "react";

/** The browser keeps the place of a page that scrolls, but not of a part of it. This is that, by address. */
const placeKey = () => `rows ${location.pathname}${location.search}`;

const SCROLL_KEYS = /^(Page(Down|Up)|Arrow(Down|Up)|Home|End| )$/;

/** The row that was just chosen, and how far down the list it stood. */
let chosen: { id: number; top: number } | null = null;

/** Where a row stands in the part that scrolls. */
function position(list: HTMLElement, id: number | undefined) {
  const row = list.querySelector(`[data-row="${id}"]`)?.getBoundingClientRect();
  const top = list.getBoundingClientRect().top;
  return row && { top: row.top - top, bottom: row.bottom - top };
}

/**
 * Every account is a page of its own with the list beside it, so the list starts anew each time. This puts its rows back:
 * a row that was chosen stays where it was, and back, forward and a reload return to what was in view. Where the whole
 * page scrolls, on a phone or a very low screen, the browser does all of this and setting a place here does nothing.
 */
export function useRowsPlace(selected?: number) {
  const rows = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const list = rows.current;
    if (!list) return;
    const from = chosen?.id === selected ? chosen : null;
    chosen = null;
    const way = document.documentElement.dataset.nav;
    const before = !from && (!way || way === "none") && sessionStorage.getItem(placeKey());
    if (before) {
      list.scrollTop = Number(before);
      return;
    }
    const start = position(list, selected);
    if (from && start) list.scrollTop += start.top - from.top;
    const row = position(list, selected);
    if (!row) return;
    const head = list.querySelector("thead")?.offsetHeight ?? 0;
    const above = Math.min(0, row.top - head);
    const below = Math.max(0, row.bottom - list.clientHeight);
    if (above || below) list.scrollTop += from ? above + below : row.top - list.clientHeight / 2;
  }, [selected]);

  useEffect(() => {
    // Before anything has the focus these keys would go to the page, which has nothing to scroll.
    const onKey = (event: KeyboardEvent) => {
      if (event.target === document.body && SCROLL_KEYS.test(event.key)) rows.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return {
    rows,
    keep: (event: UIEvent<HTMLElement>) => sessionStorage.setItem(placeKey(), String(event.currentTarget.scrollTop)),
    /** Right before a row opens its page. */
    leave: (id: number) => {
      const row = rows.current && position(rows.current, id);
      chosen = row ? { id, top: row.top } : null;
    },
    /** Another search or order starts from its first row. */
    toTop: () => rows.current?.scrollTo(0, 0),
  };
}
