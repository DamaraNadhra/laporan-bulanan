"use client";

import clsx from "clsx";
import Link from "next/link";
import { useId, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { SelectField } from "@/components/ui/select-field";
import { Sheet } from "@/components/ui/sheet";
import { Slide } from "@/components/ui/slide";
import {
  kindOf,
  MAX_MONTHS,
  monthCount,
  monthsOf,
  parseRange,
  PERIOD_KINDS,
  quarters,
  rangeKey,
  rangeMonths,
  semesters,
  shortRangeLabel,
  sinceJanuary,
  type MonthRange,
  type PeriodKind,
} from "@/lib/report/range";
import { compareMonths, monthKey, monthLabel, parseMonthKey, type Month } from "@/lib/time";
import { MonthGrid, YearTurner, yearsOf, type MonthChoice } from "./month-picker";
import monthStyles from "./month-picker.module.css";
import styles from "./period-picker.module.css";

const KIND_LABEL: Record<PeriodKind, string> = {
  bulan: "Bulan",
  kuartal: "Kuartal",
  semester: "Semester",
  "sejak-januari": "Sejak Januari",
  rentang: "Pilih sendiri",
};

export interface PeriodChoice {
  /** Every month so far, oldest first, each leading to its own report. */
  months: MonthChoice[];
  /** The address of a report over several months, up to its range: `/laporan/sydney-1/periode/`. */
  base: string;
  /** What follows the range in that address, such as `?desa=desa-barat`. */
  query?: string;
  /** The month it is now, such as `2026-12`. */
  today: string;
}

const isApproved = (m: MonthChoice) => m.state === "approved" || m.state === "locked";

/** A month, a quarter, a semester, year to date, or any range. Every choice is a link to its report. */
export function PeriodChoices({ choice, current, onPick }: { choice: PeriodChoice; current?: string; onPick?: () => void }) {
  const { months, base, query = "" } = choice;
  const group = useId();
  const years = yearsOf(months);
  const now = parseMonthKey(choice.today) ?? { year: years.at(-1) ?? 0, month: 12 };
  const shown = current ? parseRange(current) : null;
  const month = current ? parseMonthKey(current) : null;
  const [kind, setKind] = useState<PeriodKind>(shown ? kindOf(shown) : month ? "bulan" : "kuartal");
  const [year, setYear] = useState((shown?.to ?? month)?.year ?? years.at(-1) ?? now.year);
  const known = months.flatMap((m) => parseMonthKey(m.key) ?? []);
  const approved = months.filter(isApproved).flatMap((m) => parseMonthKey(m.key) ?? []);
  const withStates = months.some((m) => m.state);

  const line = (name: string, range: MonthRange) => {
    const key = rangeKey(range);
    const inRange = (list: Month[]) => monthsOf(range).filter((m) => list.some((k) => compareMonths(k, m) === 0)).length;
    const text = (
      <>
        <span className={styles.name}>
          <strong>{name}</strong>
          <span>{rangeMonths(range)}</span>
        </span>
        {inRange(known) === 0 ? <span>{compareMonths(range.from, now) > 0 ? "Belum dimulai" : "Tidak ada data"}</span> : withStates && <span>{inRange(approved)} dari {monthCount(range)} disetujui</span>}
      </>
    );
    return (
      <li key={key}>
        {inRange(known) === 0 ? (
          <span className={clsx(styles.period, styles.none)}>{text}</span>
        ) : (
          <Link className={clsx(styles.period, key === current && styles.chosen)} href={base + key + query} data-nav={current && key < current ? "back" : "forward"} aria-current={key === current ? "page" : undefined} onClick={onPick}>
            {text}
          </Link>
        )}
      </li>
    );
  };

  return (
    <div className={styles.choices}>
      <fieldset className={styles.kinds}>
        <legend className={styles.legend}>Jenis periode</legend>
        {PERIOD_KINDS.map((k) => (
          <label key={k} className={styles.kind}>
            <input type="radio" name={group} value={k} checked={kind === k} onChange={() => setKind(k)} />
            {KIND_LABEL[k]}
          </label>
        ))}
      </fieldset>
      <Slide at={PERIOD_KINDS.indexOf(kind)}>
        {kind === "rentang" ? (
          <OwnRange months={months} base={base} query={query} shown={shown} onPick={onPick} />
        ) : (
          <>
            <YearTurner year={year} years={years} onTurn={setYear} />
            <Slide at={year}>
              {kind === "bulan" ? (
                <MonthGrid year={year} current={current ?? ""} months={months} onPick={onPick} />
              ) : (
                <ul className={styles.periods}>
                  {kind === "kuartal" && quarters(year).map((range, i) => line(`Kuartal ${i + 1}`, range))}
                  {kind === "semester" && semesters(year).map((range, i) => line(`Semester ${i + 1}`, range))}
                  {kind === "sejak-januari" && line(year < now.year ? "Setahun penuh" : "Tahun ini", sinceJanuary(year, now, approved))}
                </ul>
              )}
            </Slide>
          </>
        )}
      </Slide>
    </div>
  );
}

/** From one month to another. The second list only holds months that make a range, so nothing can be chosen wrong. */
function OwnRange({ months, base, query, shown, onPick }: Pick<PeriodChoice, "months" | "base" | "query"> & { shown: MonthRange | null; onPick?: () => void }) {
  const has = (key: string | null) => (key && months.some((m) => m.key === key) ? key : null);
  const [from, setFrom] = useState(has(shown && monthKey(shown.from)) ?? months.at(-3)?.key ?? months[0]?.key ?? "");
  const [to, setTo] = useState(has(shown && monthKey(shown.to)) ?? months.at(-1)?.key ?? "");
  const options = (list: MonthChoice[]) => list.map((m) => ({ value: m.key, label: monthLabel(parseMonthKey(m.key) ?? { year: 0, month: 0 }) }));
  const start = months.findIndex((m) => m.key === from);
  const ends = months.slice(start, start + MAX_MONTHS);
  const end = ends.some((m) => m.key === to) ? to : to < from ? from : (ends.at(-1)?.key ?? from);
  const oneMonth = months.find((m) => m.key === from && from === end);
  const range = parseRange(`${from}_${end}`);
  return (
    <div className={styles.own}>
      <SelectField label="Dari bulan" value={from} onChange={(event) => setFrom(event.target.value)} options={options(months)} />
      <SelectField label="Sampai bulan" value={end} onChange={(event) => setTo(event.target.value)} options={options(ends)} />
      {range && (
        <ButtonLink href={oneMonth?.href ?? base + rangeKey(range) + (query ?? "")} onClick={onPick}>
          Buka laporan {oneMonth ? "1 bulan" : `${monthCount(range)} bulan`}
        </ButtonLink>
      )}
    </div>
  );
}

/** The month or range in the green bar of a report. Opens the choice. */
export function PeriodPicker({ choice, current }: { choice: PeriodChoice; current: string }) {
  const [open, setOpen] = useState(false);
  const range = parseRange(current);
  const month = parseMonthKey(current);
  return (
    <Sheet
      title="Pilih periode"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" className={clsx(monthStyles.trigger, styles.trigger)}>
          {range ? shortRangeLabel(range).replaceAll(" ", "\u00a0") : month && monthLabel(month)}
          <Icon name="chevron-down" size={20} />
        </button>
      }
    >
      <PeriodChoices choice={choice} current={current} onPick={() => setOpen(false)} />
    </Sheet>
  );
}
