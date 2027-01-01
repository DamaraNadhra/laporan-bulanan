"use client";

import clsx from "clsx";
import { useEffect, useLayoutEffect, useRef, type ComponentProps } from "react";
import styles from "./still-list.module.css";

/** The browser keeps the place of a page that scrolls, but not of a part of it. This is that, by address. */
const placeKey = () => `rows ${location.pathname}${location.search}`;

const SCROLL_KEYS = /^(Page(Down|Up)|Arrow(Down|Up)|Home|End| )$/;

/** The page was opened by a reload, or by going back from another site, and not by its address. */
const reopened = () => performance.getEntriesByType("navigation").some((e) => (e as PerformanceNavigationTiming).type !== "navigate");

/** The row that was just chosen, and how far down the list it stood. */
let chosen: { id: number; top: number } | null = null;

/** Where a row stands in the part that scrolls. */
function position(list: HTMLElement, id: number | undefined) {
  const row = list.querySelector(`[data-row="${id}"]`)?.getBoundingClientRect();
  const top = list.getBoundingClientRect().top;
  return row && { top: row.top - top, bottom: row.bottom - top };
}

/** Right before a row (`data-row`) opens a page with the same list beside it. The row then stays where it was. */
export function leaveRow(id: number) {
  const list = document.querySelector<HTMLElement>("[data-still-list]");
  const row = list && position(list, id);
  chosen = row ? { id, top: row.top } : null;
}

/**
 * The long list of a page that stands still (`still` in `AppShell`): only this scrolls. Back, forward and a reload return
 * to what was in view. Where the whole page scrolls, on a phone or a very low screen, the browser does all of this and
 * setting a place here does nothing.
 */
export function StillList({
  label,
  selected,
  from = "",
  className,
  ...props
}: {
  label: string;
  /** The row (`data-row`) that is open beside the list. */
  selected?: number;
  /** What the list shows: the search, the order, the page. Another one starts from its first row. */
  from?: string;
} & ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef<string>(null);
  const returning = useRef(false);

  useLayoutEffect(() => {
    const list = ref.current;
    if (!list || shown.current === from) return;
    const first = shown.current === null;
    shown.current = from;
    const way = document.documentElement.dataset.nav;
    const back = first ? way === "none" || (!way && reopened()) : returning.current;
    returning.current = false;
    const clicked = first && chosen?.id === selected ? chosen : null;
    chosen = null;
    const before = !clicked && back && sessionStorage.getItem(placeKey());
    if (before || !first) {
      list.scrollTop = Number(before || 0);
      return;
    }
    const start = position(list, selected);
    if (clicked && start) list.scrollTop += start.top - clicked.top;
    const row = position(list, selected);
    if (!row) return;
    const head = list.querySelector("thead")?.offsetHeight ?? 0;
    const above = Math.min(0, row.top - head);
    const below = Math.max(0, row.bottom - list.clientHeight);
    if (above || below) list.scrollTop += clicked ? above + below : row.top - list.clientHeight / 2;
  }, [from, selected]);

  useEffect(() => {
    // Before anything has the focus these keys would go to the page, which has nothing to scroll.
    const onKey = (event: KeyboardEvent) => {
      if (event.target === document.body && SCROLL_KEYS.test(event.key)) ref.current?.focus({ preventScroll: true });
    };
    const onHistory = () => {
      returning.current = true;
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onHistory);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onHistory);
    };
  }, []);

  return (
    <div
      {...props}
      ref={ref}
      data-still-list
      role="region"
      aria-label={label}
      tabIndex={-1}
      className={clsx(styles.list, className)}
      onScroll={(event) => sessionStorage.setItem(placeKey(), String(event.currentTarget.scrollTop))}
    />
  );
}
