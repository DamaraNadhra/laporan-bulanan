"use client";

import { inBoth, type Text } from "@/lib/language";
import { useT } from "#use-t";
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { DrawnCheck } from "@/components/ui/drawn-check";
import { Icon } from "@/components/ui/icons";
import { sameValue, tidy } from "@/lib/report/edit";
import { splitPoints } from "@/lib/report/points";
import { MAX_BULLET_LENGTH, MAX_BULLETS, type BulletItem } from "@/lib/report/types";
import styles from "./fill.module.css";

interface Row {
  id: number;
  text: string;
}

const toRows = (points: string[]): Row[] => (points.length ? points : [""]).map((text, id) => ({ id, text }));
const texts = (rows: Row[]): BulletItem => ({ none: false, points: rows.map((r) => r.text) });

/** The id of the line that says one point or the tick is required. */
export const POINTS_RULE = "wajib-poin";

/** Up to five points. Enter starts a new one, and a pasted list becomes one point per line. Without `noneLabel` there is no "Belum ada", and nothing is required. */
export function PointsPanel({
  value,
  onChange,
  noneLabel,
  todo,
}: {
  value: BulletItem;
  onChange: (value: BulletItem) => void;
  noneLabel: string | null;
  /** No point and no tick yet. */
  todo: boolean;
}) {
  const t = useT();
  const rule = noneLabel ? POINTS_RULE : undefined;
  const [rows, setRows] = useState<Row[]>(() => toRows(value.points));
  const [seen, setSeen] = useState(value);
  const [notice, setNotice] = useState<Text | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const list = useRef<HTMLUListElement>(null);

  // Follow a change made elsewhere. An empty point someone just started is not a difference.
  if (!sameValue(value, seen)) {
    setSeen(value);
    if (!value.none && !sameValue(value, tidy(texts(rows)))) setRows(toRows(value.points));
  }

  useEffect(() => {
    const el = focus === null ? null : list.current?.querySelector<HTMLTextAreaElement>(`[data-row="${focus}"]`);
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, [focus]);

  const write = (next: Row[], focusOn?: Row) => {
    const kept = next.length ? next : toRows([]);
    setRows(kept);
    if (focusOn) setFocus(focusOn.id);
    onChange(texts(kept));
  };
  const newRows = (lines: string[]): Row[] => {
    const first = Math.max(...rows.map((r) => r.id)) + 1;
    return lines.map((text, i) => ({ id: first + i, text }));
  };

  /** Puts lines in the place of the point at `at`, as far as there is room. */
  const spread = (at: number, lines: string[]) => {
    const room = MAX_BULLETS - rows.length + 1;
    const split = splitPoints(lines, room);
    setNotice(split.notice === null ? null : inBoth((t) => splitPoints(lines, room, t).notice ?? ""));
    const fresh = newRows(split.points);
    write([...rows.slice(0, at), ...fresh, ...rows.slice(at + 1)], fresh.at(-1));
  };
  const add = (after = rows.length - 1) => {
    if (rows.length >= MAX_BULLETS) return;
    const fresh = newRows([""]);
    write([...rows.slice(0, after + 1), ...fresh, ...rows.slice(after + 1)], fresh[0]);
  };
  const remove = (at: number) => {
    setNotice(null);
    write(
      rows.filter((_, i) => i !== at),
      rows[at - 1] ?? rows[at + 1],
    );
  };

  const onType = (at: number, typed: string) => {
    // Some phone keyboards send no Enter key, only the line break.
    if (typed.includes("\n") && rows.length < MAX_BULLETS) return spread(at, typed.split("\n"));
    const text = typed.replace(/\n/g, " ");
    setNotice(null);
    write(rows.map((r, i) => (i === at ? { ...r, text } : r)));
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>, at: number) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (e.currentTarget.value.trim()) add(at);
    }
    if (e.key === "Backspace" && !e.currentTarget.value && rows.length > 1) {
      e.preventDefault();
      remove(at);
    }
  };
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>, at: number) => {
    const lines = e.clipboardData
      .getData("text")
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, "").trim())
      .filter(Boolean);
    if (lines.length < 2) return;
    e.preventDefault();
    const { value: text, selectionStart, selectionEnd } = e.currentTarget;
    lines[0] = text.slice(0, selectionStart) + lines[0];
    lines[lines.length - 1] += text.slice(selectionEnd);
    spread(at, lines);
  };

  return (
    <div className={styles.panel} data-todo={todo || undefined}>
      {!value.none && (
        <>
          <ul className={styles.points} ref={list}>
            {rows.map((r, i) => (
              <li key={r.id} className={styles.point}>
                <div className={styles.pointText}>
                  <div className={styles.grow} data-text={r.text}>
                    <textarea
                      rows={1}
                      data-row={r.id}
                      aria-label={t(`Poin ${i + 1}`, `Point ${i + 1}`)}
                      aria-describedby={i === 0 ? rule : undefined}
                      placeholder={todo && i === 0 ? t("Tulis poin pertama", "Write the first point") : undefined}
                      enterKeyHint="enter"
                      maxLength={MAX_BULLET_LENGTH}
                      value={r.text}
                      onChange={(e) => onType(i, e.target.value)}
                      onKeyDown={(e) => onKey(e, i)}
                      onPaste={(e) => onPaste(e, i)}
                      onBlur={() => setFocus(null)}
                    />
                  </div>
                  {r.text.length > MAX_BULLET_LENGTH - 40 && (
                    <span className={styles.small}>
                      {t(`${r.text.length} dari ${MAX_BULLET_LENGTH} huruf`, `${r.text.length} of ${MAX_BULLET_LENGTH} letters`)}
                    </span>
                  )}
                </div>
                {(rows.length > 1 || r.text) && (
                  <button type="button" className={styles.remove} onClick={() => remove(i)} aria-label={t(`Hapus poin ${i + 1}`, `Delete point ${i + 1}`)}>
                    <Icon name="x" size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {rows.length < MAX_BULLETS ? (
            <button type="button" className={styles.add} onClick={() => add()}>
              <Icon name="plus" size={20} />
              {t("Tambah poin", "Add a point")}
            </button>
          ) : (
            <p className={styles.small}>{t(`Sudah ${MAX_BULLETS} poin, itu batasnya.`, `There are ${MAX_BULLETS} points, that is the limit.`)}</p>
          )}
          {notice && (
            <p className={styles.fine} role="status">
              {t(notice)}
            </p>
          )}
        </>
      )}
      {noneLabel && (
        <button
          type="button"
          role="checkbox"
          aria-checked={value.none}
          aria-describedby={rule}
          className={styles.none}
          onClick={() => onChange(value.none ? texts(rows) : { none: true, points: [] })}
        >
          <span className={styles.box}>
            <DrawnCheck size={20} strokeWidth={3} on={value.none} />
          </span>
          <span>
            {noneLabel}
            {value.none && <span className={styles.small}>{t("Dihitung selesai.", "This counts as done.")}</span>}
          </span>
        </button>
      )}
    </div>
  );
}
