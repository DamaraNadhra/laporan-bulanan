import type { ReportView } from "@/lib/data/reports";
import { addMonths, compareMonths, currentMonth, monthLabel, type Month } from "@/lib/time";
import { indonesian, onlyIndonesian, type Translate } from "@/lib/language";
import { desaTotals, type DesaTotals } from "./calc";
import { monthCount, monthIn, monthList, monthsOf, type MonthRange } from "./range";
import type { ReportFigures } from "./types";

export interface MonthFigures {
  month: Month;
  figures: ReportFigures;
}

/** What one kelompok reported over a range of months. Approved reports only. */
export interface PeriodFigures {
  /** Oldest first. */
  months: MonthFigures[];
  /** The month right before the range, to compare sensus with. */
  before: MonthFigures | null;
  missing: MissingMonths;
}

/** The months of the range that do not count. */
export interface MissingMonths {
  /** The KI has not approved them. */
  unapproved: Month[];
  /** Still to begin. */
  upcoming: Month[];
  /** From before the first month in this app. */
  unknown: Month[];
}

/** Sorts one kelompok's reports, from `listKelompokReports`, into what counts for `range` and what is missing. */
export function periodFigures(range: MonthRange, reports: ReportView[], now: Date): PeriodFigures {
  const today = currentMonth(now);
  const find = (month: Month) => reports.find((r) => compareMonths(r.period, month) === 0);
  const approved = (month: Month): MonthFigures | null => {
    const r = find(month);
    return r?.status === "approved" && r.figures ? { month, figures: r.figures } : null;
  };
  const all = monthsOf(range);
  const absent = all.filter((m) => !approved(m));
  return {
    months: all.map(approved).filter((m) => m !== null),
    before: approved(addMonths(range.from, -1)),
    missing: {
      unapproved: absent.filter(find),
      upcoming: absent.filter((m) => !find(m) && compareMonths(m, today) > 0),
      unknown: absent.filter((m) => !find(m) && compareMonths(m, today) <= 0),
    },
  };
}

/**
 * Absensi and infaq add up over the months, each month's percentages weighed by its people. Sensus does not: the same people
 * are counted again every month, so it is the last approved month of each kelompok.
 */
export function periodTotals(parts: PeriodFigures[]): DesaTotals {
  const figures = (list: (MonthFigures | null | undefined)[]) => list.flatMap((m) => (m ? [m.figures] : []));
  return {
    ...desaTotals(figures(parts.flatMap((p) => p.months))),
    sensus: desaTotals(figures(parts.map((p) => p.months.at(-1)))).sensus,
  };
}

/** The kelompok counted in the desa sensus, with what stands behind that total. */
export interface DesaSensus {
  /** The last month any kelompok has. */
  month: Month;
  /** Kelompok whose own last approved month is earlier than that. */
  older: { name: string; month: Month }[];
  /** People in the month before the range. Null when a counted kelompok has no approved report then: the sums would cover different people. */
  before: number | null;
  /** Those kelompok. */
  notBefore: string[];
}

/** Null when no kelompok has an approved report in the range. */
export function desaSensus(rows: (PeriodFigures & { name: string })[]): DesaSensus | null {
  const counted = rows.flatMap((r) => {
    const last = r.months.at(-1);
    return last ? [{ name: r.name, last: last.month, before: r.before }] : [];
  });
  const [first, ...rest] = counted;
  if (!first) return null;
  const month = rest.reduce((latest, r) => (compareMonths(r.last, latest) > 0 ? r.last : latest), first.last);
  const before = counted.flatMap((r) => (r.before ? [r.before.figures] : []));
  const notBefore = counted.filter((r) => !r.before).map((r) => r.name);
  return {
    month,
    older: counted.filter((r) => compareMonths(r.last, month) < 0).map((r) => ({ name: r.name, month: r.last })),
    before: notBefore.length ? null : (desaTotals(before).sensus?.total ?? null),
    notBefore,
  };
}

const names = (list: string[]) => new Intl.ListFormat("id").format(list);

/** What the number of people covers: that it is not a sum, whose is older, and why there is no change to show. */
export function desaSensusNotes(range: MonthRange, { month, older, before, notBefore }: DesaSensus): string[] {
  const from = monthLabel(addMonths(range.from, -1));
  return [
    onlyIndonesian("Jamaah pada bulan terakhir, tidak dijumlah."),
    ...(older.length ? [onlyIndonesian(`${monthIn(range, month)} belum disetujui, jadi memakai bulan terakhirnya: ${names(older.map((o) => `${o.name} (${monthIn(range, o.month)})`))}.`)] : []),
    ...(before === null ? [onlyIndonesian(`Tidak dibandingkan dengan ${from}: ${names(notBefore)} tidak punya laporan yang disetujui.`)] : []),
  ];
}

/** `13 dari 15 laporan terhitung. Belum disetujui KI: Auckland (Januari dan Februari).` Months nobody can have come once, without names. */
export function desaCoverageText(range: MonthRange, rows: (PeriodFigures & { name: string })[]): string {
  const { counted, expected } = desaCoverage(range, rows);
  if (counted === expected) return onlyIndonesian(`Semua ${expected} laporan dari ${rows.length} kelompok terhitung.`);
  const waiting = rows.filter((r) => r.missing.unapproved.length > 0).map((r) => `${r.name} (${monthList(range, r.missing.unapproved)})`);
  const shared = rows[0] ? missingText(range, { ...rows[0].missing, unapproved: [] }) : "";
  return [`${counted} dari ${expected} laporan terhitung.`, waiting.length > 0 && `Belum disetujui KI: ${waiting.join(", ")}.`, shared].filter(Boolean).join(" ");
}

/** One report for every kelompok and month. */
export const desaCoverage = (range: MonthRange, rows: PeriodFigures[]) => ({
  counted: rows.reduce((n, r) => n + r.months.length, 0),
  expected: rows.length * monthCount(range),
});

/** `jumlah 3 bulan`, after the name of figures that are added up. */
export const summed = (months: number) => (months > 1 ? onlyIndonesian(`jumlah ${months} bulan`) : onlyIndonesian(`${months} bulan`));

/** Says that absensi and infaq add up the months, so nobody reads them as that many people. Null when no kelompok has two months. */
export function sumNote(parts: PeriodFigures[], what: "bulan" | "laporan bulanan"): string | null {
  if (parts.every((p) => p.months.length < 2)) return null;
  const count = parts.reduce((n, p) => n + p.months.length, 0);
  return onlyIndonesian(`Absensi dan infaq adalah jumlah ${count} ${what}. Orang yang sama dihitung lagi setiap bulan, jadi ini bukan jumlah orang.`);
}

/** `2 dari 3 bulan` */
export const monthCoverage = (range: MonthRange, { months }: PeriodFigures, t: Translate = indonesian) =>
  t(`${months.length} dari ${monthCount(range)} bulan`, `${months.length} of ${monthCount(range)} months`);

/** `Belum disetujui KI: Februari.` Empty when every month counts. */
export function missingText(range: MonthRange, { unapproved, upcoming, unknown }: MissingMonths, t: Translate = indonesian): string {
  const list = (name: string, months: Month[]) => months.length > 0 && `${name}: ${monthList(range, months, t)}.`;
  return [
    list(t("Belum disetujui KI", "Not approved by the KI yet"), unapproved),
    list(t("Belum dimulai", "Not started yet"), upcoming),
    list(t("Belum memakai aplikasi ini", "Before this app was used"), unknown),
  ]
    .filter(Boolean)
    .join(" ");
}

/** `2 dari 3 bulan terhitung. Belum disetujui KI: Februari.` */
export function coverageText(range: MonthRange, period: PeriodFigures, t: Translate = indonesian): string {
  const all = monthCount(range);
  if (period.months.length === all) return t(`Semua ${all} bulan terhitung.`, `All ${all} months are counted.`);
  return `${monthCoverage(range, period, t)} ${t("terhitung", "counted")}. ${missingText(range, period.missing, t)}`;
}

/** Why sensus has no change to show. */
export const noSensusBefore = (range: MonthRange) =>
  onlyIndonesian(`Tidak ada laporan ${monthLabel(addMonths(range.from, -1))} yang disetujui untuk dibandingkan.`);
