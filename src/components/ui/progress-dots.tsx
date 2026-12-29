"use client";

import { useT } from "#use-t";
import clsx from "clsx";
import { Fragment, useEffect, useState, type CSSProperties } from "react";
import type { Progress } from "@/lib/report/progress";
import type { ItemKey } from "@/lib/report/types";
import { DrawnCheck } from "./drawn-check";
import styles from "./progress-dots.module.css";

/** What was finished when these dots were last on the screen in this tab, so only what is new since then moves. */
const seen = new Map<string, ItemKey[]>();

const wait = (name: "--delay" | "--after", ms: number) => ({ [name]: `${ms}ms` }) as CSSProperties;

/** The six items as dots with "3/6 selesai". For the green ground. `id` says which report it is. */
export function ProgressDots({ id, progress }: { id: string; progress: Progress }) {
  const t = useT();
  const [before] = useState(() => seen.get(id) ?? null);
  const { items, done, total, complete } = progress;
  useEffect(() => {
    seen.set(
      id,
      items.flatMap((i) => (i.done ? i.key : [])),
    );
  }, [id, items]);

  const isNew = (key: ItemKey) => !before?.includes(key);
  const fresh = items.filter((i) => i.done && isNew(i.key));
  const order = (key: ItemKey) => 180 + fresh.findIndex((i) => i.key === key) * (before ? 110 : 55);
  const last = 180 + fresh.length * (before ? 110 : 55);
  const counts = before !== null && before.length !== done;
  return (
    <div className={styles.wrap}>
      <div className={clsx(styles.dots, before && complete && fresh.length > 0 && styles.all)} style={wait("--after", last + 340)} aria-hidden>
        {items.map((item, i) => {
          const moves = item.done && isNew(item.key);
          return (
            <Fragment key={item.key}>
              {i > 0 && <span className={styles.line} />}
              <span
                key={`${item.key} ${item.done}`}
                className={clsx(styles.dot, !item.done && styles.todo, moves && styles.fresh)}
                style={moves ? wait("--delay", order(item.key)) : undefined}
              >
                {item.done && <DrawnCheck size={16} strokeWidth={3.4} still={!moves} />}
              </span>
            </Fragment>
          );
        })}
      </div>
      <strong className={styles.count}>
        <span className={styles.number} style={wait("--delay", last)}>
          {counts && (
            <span className={styles.was} aria-hidden>
              {before.length}
            </span>
          )}
          <span className={clsx(counts && styles.now)}>{done}</span>
        </span>
        /{total} {t("selesai", "done")}
      </strong>
    </div>
  );
}
