"use client";

import type { Translate } from "@/lib/language";
import { useT } from "#use-t";
import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { Slide } from "@/components/ui/slide";
import { isEditable, type ReportState } from "@/lib/report/state";
import { monthName, parseMonthKey } from "@/lib/time";
import { BarMonth } from "./bar-month";
import styles from "./month-picker.module.css";

export interface MonthChoice {
  /** `2026-12` */
  key: string;
  href: string;
  /** Left out where the month is all there is to say, as on the desa pages. */
  state?: ReportState;
  /** It waits for a Wakil KI. */
  passed?: boolean;
  /** `4/6` */
  progress?: string;
}

function status({ state, passed, progress }: MonthChoice, t: Translate) {
  if (state === "submitted") return passed ? t("Di Wakil KI", "With the Wakil KI") : t("Di KI", "With the KI");
  if (state === "approved") return t("Disetujui", "Approved");
  if (state === "closed") return t("Ditutup", "Closed");
  return progress;
}

/** One year, with the way to the years beside it. */
export function YearTurner({ year, years, onTurn }: { year: number; years: number[]; onTurn: (year: number) => void }) {
  const t = useT();
  const turn = (to: number, label: string, icon: "chevron-left" | "chevron-right") => (
    <button type="button" className={styles.turn} disabled={!years.includes(to)} onClick={() => onTurn(to)} aria-label={`${label}, ${to}`}>
      <Icon name={icon} />
    </button>
  );
  return (
    <div className={styles.year}>
      {turn(year - 1, t("Tahun sebelumnya", "Previous year"), "chevron-left")}
      <strong aria-live="polite">{year}</strong>
      {turn(year + 1, t("Tahun berikutnya", "Next year"), "chevron-right")}
    </div>
  );
}

/** The twelve months of a year. Only months that have begun lead somewhere. */
export function MonthGrid({ year, current, months, onPick }: { year: number; current: string; months: MonthChoice[]; onPick?: () => void }) {
  const t = useT();
  return (
    <ul className={styles.months}>
      {Array.from({ length: 12 }, (_, i) => {
        const choice = months.find((m) => m.key === `${year}-${String(i + 1).padStart(2, "0")}`);
        const name = <strong>{monthName(i + 1, t)}</strong>;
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
              onClick={onPick}
              data-nav={choice.key < current ? "back" : "forward"}
            >
              {name}
              <span className={clsx(choice.state && isEditable(choice.state) && styles.open)}>{status(choice, t)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export const yearsOf = (months: MonthChoice[]) => [...new Set(months.map((m) => Number(m.key.slice(0, 4))))];

/** The month in the green bar. Opens every month so far, one year at a time. */
export function MonthPicker({ current, months }: { current: string; months: MonthChoice[] }) {
  const t = useT();
  const chosen = parseMonthKey(current);
  const years = yearsOf(months);
  const [year, setYear] = useState(chosen?.year ?? years.at(-1) ?? 0);
  const [open, setOpen] = useState(false);
  if (!chosen) return null;
  return (
    <Sheet
      title={t("Pilih bulan", "Choose a month")}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setYear(chosen.year);
      }}
      trigger={
        <button type="button" className={styles.trigger}>
          <BarMonth month={chosen} />
          <Icon name="chevron-down" size={20} />
        </button>
      }
    >
      <YearTurner year={year} years={years} onTurn={setYear} />
      <Slide at={year}>
        <MonthGrid year={year} current={current} months={months} onPick={() => setOpen(false)} />
      </Slide>
    </Sheet>
  );
}
