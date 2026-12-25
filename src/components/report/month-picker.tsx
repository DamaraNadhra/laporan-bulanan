"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { isEditable, type ReportState } from "@/lib/report/state";
import { monthLabel, monthName, parseMonthKey } from "@/lib/time";
import styles from "./month-picker.module.css";

export interface MonthChoice {
  /** `2026-12` */
  key: string;
  href: string;
  /** Left out where the month is all there is to say, as on the desa pages. */
  state?: ReportState;
  /** `4/6` */
  progress?: string;
}

function status({ state, progress }: MonthChoice) {
  if (state === "submitted") return "Di KI";
  if (state === "approved" || state === "locked") return "Disetujui";
  if (state === "closed") return "Ditutup";
  return progress;
}

/** The month in the green bar. Opens every month so far, one year at a time. */
export function MonthPicker({ current, months }: { current: string; months: MonthChoice[] }) {
  const chosen = parseMonthKey(current);
  const years = [...new Set(months.map((m) => Number(m.key.slice(0, 4))))];
  const [year, setYear] = useState(chosen?.year ?? years.at(-1) ?? 0);
  const [open, setOpen] = useState(false);
  if (!chosen) return null;

  const turn = (to: number, label: string, icon: "chevron-left" | "chevron-right") => (
    <button type="button" className={styles.turn} disabled={!years.includes(to)} onClick={() => setYear(to)} aria-label={`${label}, ${to}`}>
      <Icon name={icon} />
    </button>
  );
  return (
    <Sheet
      title="Pilih bulan"
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setYear(chosen.year);
      }}
      trigger={
        <button type="button" className={styles.trigger}>
          {monthLabel(chosen)}
          <Icon name="chevron-down" size={20} />
        </button>
      }
    >
      <div className={styles.year}>
        {turn(year - 1, "Tahun sebelumnya", "chevron-left")}
        <strong aria-live="polite">{year}</strong>
        {turn(year + 1, "Tahun berikutnya", "chevron-right")}
      </div>
      <ul className={styles.months}>
        {Array.from({ length: 12 }, (_, i) => {
          const choice = months.find((m) => m.key === `${year}-${String(i + 1).padStart(2, "0")}`);
          const name = <strong>{monthName(i + 1)}</strong>;
          if (!choice) {
            return (
              <li key={i} className={clsx(styles.month, styles.none)}>
                {name}
              </li>
            );
          }
          return (
            <li key={i}>
              <Link
                className={clsx(styles.month, choice.key === current && styles.chosen)}
                href={choice.href}
                aria-current={choice.key === current ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {name}
                <span className={clsx(choice.state && isEditable(choice.state) && styles.open)}>{status(choice)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
