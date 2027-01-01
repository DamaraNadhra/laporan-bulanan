"use client";

import { useT } from "#use-t";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { Icon } from "@/components/ui/icons";
import type { SearchGroup, SearchRow } from "@/lib/data/search";
import { both, type Text } from "@/lib/language";
import { routes } from "@/lib/routes";
import { MAX_QUERY } from "@/lib/search/match";
import { monthName, parseMonthKey } from "@/lib/time";
import { OPEN_SEARCH } from "./search-button";
import styles from "./search-box.module.css";

/** What the text before typing says: only what this person can find, with examples that do find something. */
export interface SearchHints {
  kind: "kelompok" | "desa" | "admin";
  /** `2026-12` */
  month: string | null;
  /** The name of a kelompok they can look up, for desa and admin. */
  kelompok: string | null;
}

const ASK: Record<SearchHints["kind"], Text> = {
  kelompok: both("Cari laporan, notulen…", "Search reports, notulen…"),
  desa: both("Cari laporan, kelompok…", "Search reports, kelompok…"),
  admin: both("Cari laporan, kelompok, akun…", "Search reports, kelompok, accounts…"),
};

const KINDS: Record<SearchHints["kind"], Text> = {
  kelompok: both("halaman, bulan, laporan dan poinnya, notulen, dan tanya jawab", "pages, months, reports and their points, notulen, and questions"),
  desa: both("halaman, bulan, kelompok, laporan dan poinnya, notulen, dan tanya jawab", "pages, months, kelompok, reports and their points, notulen, and questions"),
  admin: both("halaman, bulan, kelompok, laporan dan poinnya, akun, notulen, dan tanya jawab", "pages, months, kelompok, reports and their points, accounts, notulen, and questions"),
};

const NO_CONNECTION = both("Tidak tersambung. Periksa internet Anda, lalu ketik lagi.", "No connection. Check your internet, then type again.");

/** How long typing has to stop before it asks. */
const WAIT_MS = 150;

/** These have a whole sentence in a row, so where it is from stands below it. */
const LONG: SearchGroup["key"][] = ["faq", "points"];

const idOf = (row: SearchRow) => `search-${row.key}`;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Search in everything this person can open: a box over the page on a desktop, the whole screen on a phone. Opens with
 * Cmd or Ctrl + K and with the buttons in search-button.tsx, at once and without an animation.
 */
export function SearchBox({ hints }: { hints: SearchHints }) {
  const t = useT();
  const path = usePathname();
  const box = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<{ query: string; groups: SearchGroup[] } | null>(null);
  const [failed, setFailed] = useState<Text | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  /** Enter was pressed for this text before its answer was there. */
  const enteredFor = useRef<string | null>(null);

  const query = text.trim();
  const groups = failed ? [] : (answer?.groups ?? []);
  const rows = groups.flatMap((g) => g.rows);
  const current = rows.find((r) => r.key === chosen) ?? rows[0];
  const close = () => box.current?.close();

  useEffect(() => {
    const open = () => {
      // Not over another panel: a signature or a choice may be half done there.
      if (box.current?.open || document.querySelector("[role=dialog][data-open], [role=alertdialog][data-open]")) return;
      box.current?.showModal();
      // In the tap itself, or an iPhone shows no keyboard.
      field.current?.focus();
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (event.repeat) return;
      if (box.current?.open) box.current.close();
      else open();
    };
    window.addEventListener(OPEN_SEARCH, open);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_SEARCH, open);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Also when the browser itself goes back.
  useEffect(() => box.current?.close(), [path]);

  useEffect(() => {
    if (!query) return;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        const response = await fetch(routes.search, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }), signal: stop.signal });
        const body = await response.json();
        if (stop.signal.aborted) return;
        setFailed(response.ok ? null : body.error);
        if (response.ok) setAnswer({ query, groups: body.groups });
      } catch {
        if (!stop.signal.aborted) setFailed(NO_CONNECTION);
      }
    }, WAIT_MS);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [query]);

  useEffect(() => {
    if (!answer || enteredFor.current !== answer.query) return;
    enteredFor.current = null;
    const first = answer.groups[0]?.rows[0];
    if (first) document.getElementById(idOf(first))?.click();
  }, [answer]);

  const type = (next: string) => {
    setText(next);
    setChosen(null);
    enteredFor.current = null;
    if (!next.trim()) {
      setAnswer(null);
      setFailed(null);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!current) return;
      const next = rows[(rows.indexOf(current) + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length];
      if (!next) return;
      setChosen(next.key);
      document.getElementById(idOf(next))?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (answer?.query !== query) enteredFor.current = query;
      else if (current) document.getElementById(idOf(current))?.click();
    }
  };

  /** Pressing and letting go beside the box closes it. Selecting text in the field and letting go there does not. */
  const pressedBeside = useRef(false);
  const onBeside = (event: MouseEvent) => {
    if (event.type === "mousedown") pressedBeside.current = event.target === box.current;
    else if (pressedBeside.current && event.target === box.current) close();
  };

  const month = hints.month && parseMonthKey(hints.month);
  const shortMonth = month && `${monthName(month.month, t).slice(0, 3).toLowerCase()} ${month.year}`;
  const examples = [
    shortMonth && { words: shortMonth, finds: t("laporan dan notulen bulan itu", "reports and notulen of that month") },
    hints.kelompok && {
      words: hints.kelompok.toLowerCase(),
      finds: hints.kind === "admin" ? t("kelompoknya, laporannya, dan akunnya", "the kelompok, its reports and its accounts") : t("kelompoknya dan laporannya", "the kelompok and its reports"),
    },
    { words: t("kata sandi", "password"), finds: t("halaman dan tanya jawab", "pages and questions") },
  ].filter((e) => !!e);
  const kinds = t(KINDS[hints.kind]);

  return (
    <dialog
      ref={box}
      data-search
      className={styles.box}
      aria-label={t("Cari", "Search")}
      onMouseDown={onBeside}
      onClick={onBeside}
      onClose={() => type("")}
    >
      <div className={styles.inside}>
        <div className={styles.head}>
          <Icon name="search" size={20} />
          <input
            ref={field}
            className={styles.field}
            value={text}
            onChange={(event) => type(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t(ASK[hints.kind])}
            aria-label={t("Cari", "Search")}
            maxLength={MAX_QUERY}
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls="search-results"
            aria-activedescendant={current && idOf(current)}
            aria-autocomplete="list"
            enterKeyHint="go"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          <button type="button" className={styles.close} onClick={close}>
            {t("Tutup", "Close")}
          </button>
        </div>

        {/* On a phone the keyboard makes room for whoever goes through the results. */}
        <div className={styles.body} onTouchMove={() => field.current?.blur()}>
          <div id="search-results" role="listbox" aria-label={t("Hasil", "Results")}>
            {groups.map((g) => (
              <div key={g.key} role="group" aria-label={g.name} className={clsx(styles.group, LONG.includes(g.key) && styles.long)}>
                <p className={styles.kind} aria-hidden>
                  <span>{g.name}</span>
                  {g.total > g.rows.length && <span>{t(`${g.rows.length} dari ${g.total}`, `${g.rows.length} of ${g.total}`)}</span>}
                </p>
                {g.rows.map((row) => (
                  <Row key={row.key} row={row} active={row === current} onPoint={() => row !== current && setChosen(row.key)} onOpen={close} />
                ))}
              </div>
            ))}
          </div>
          {failed ? (
            <p className={styles.text} role="alert">
              {t(failed)}
            </p>
          ) : !answer ? (
            <div className={styles.text}>
              <p>{capital(kinds)}.</p>
              <dl className={styles.examples}>
                {examples.map(({ words, finds }) => (
                  <div key={words}>
                    <dt>{words}</dt>
                    <dd>{finds}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            rows.length === 0 && (
              <div className={styles.text}>
                <p className={styles.none}>{t(`Tidak ada yang cocok dengan “${answer.query}”`, `Nothing matches “${answer.query}”`)}</p>
                <p>{t(`Coba kata lain atau lebih pendek. Yang dicari: ${kinds}.`, `Try another word or a shorter one. This searches ${kinds}.`)}</p>
              </div>
            )
          )}
        </div>
        <p role="status" className="unseen">
          {answer && !failed && (rows.length ? t(`${rows.length} hasil`, `${rows.length} results`) : t("Tidak ada hasil", "No results"))}
        </p>

        <div className={styles.keys} aria-hidden>
          {rows.length > 0 && (
            <>
              <span>
                <kbd>Enter</kbd> {t("buka", "open")}
              </span>
              <span>
                <kbd>↑</kbd> <kbd>↓</kbd> {t("pilih", "choose")}
              </span>
            </>
          )}
          <span>
            <kbd>Esc</kbd> {t("tutup", "close")}
          </span>
        </div>
      </div>
    </dialog>
  );
}

function Row({ row, active, onPoint, onOpen }: { row: SearchRow; active: boolean; onPoint: () => void; onOpen: () => void }) {
  const inside = (
    <>
      <Icon name={row.icon} size={20} />
      <span className={styles.words}>
        <strong>{row.name}</strong>
        {row.detail && <span>{row.detail}</span>}
      </span>
      {row.end && <span className={styles.end}>{row.end}</span>}
      <span className={styles.enter}>
        <Icon name="enter" size={18} />
      </span>
    </>
  );
  const props = {
    id: idOf(row),
    role: "option",
    "aria-selected": active,
    tabIndex: -1,
    className: styles.row,
    onMouseMove: onPoint,
    // The field keeps the focus, and with it the keys.
    onMouseDown: (event: MouseEvent) => event.preventDefault(),
    onClick: (event: MouseEvent) => {
      if (!event.metaKey && !event.ctrlKey && !event.shiftKey) onOpen();
    },
  } as const;
  return row.file ? (
    <a {...props} href={row.href} target="_blank" rel="noopener">
      {inside}
    </a>
  ) : (
    // The rows change with every letter, so they do not load ahead.
    <Link {...props} href={row.href} prefetch={false}>
      {inside}
    </Link>
  );
}
