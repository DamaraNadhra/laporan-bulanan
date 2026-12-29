import { indonesian, type Translate } from "@/lib/language";
import { addMonths, compareMonths, monthKey, monthLabel, monthName, parseMonthKey, type Month } from "@/lib/time";

/** The months of a report over several months, both ends included. */
export interface MonthRange {
  from: Month;
  to: Month;
}

/** The longest range someone can ask for. */
export const MAX_MONTHS = 24;

export const monthCount = ({ from, to }: MonthRange) => compareMonths(to, from) + 1;

export const monthsOf = (range: MonthRange): Month[] => Array.from({ length: monthCount(range) }, (_, i) => addMonths(range.from, i));

/** `2027-01_2027-03`, as used in addresses. */
export const rangeKey = ({ from, to }: MonthRange) => `${monthKey(from)}_${monthKey(to)}`;

/** Null when it is not a range, runs backwards, or is longer than `MAX_MONTHS`. */
export function parseRange(key: string): MonthRange | null {
  const [a, b, rest] = key.split("_");
  const from = parseMonthKey(a ?? "");
  const to = parseMonthKey(b ?? "");
  if (!from || !to || rest !== undefined) return null;
  const range = { from, to };
  return monthCount(range) >= 1 && monthCount(range) <= MAX_MONTHS ? range : null;
}

/** The same, but null for one month too: that has its own page. */
export function parseSeveral(key: string): MonthRange | null {
  const range = parseRange(key);
  return range && monthCount(range) > 1 ? range : null;
}

/** `2027-01-sampai-2027-03`, as used in the names of files. */
export const rangeFile = (range: MonthRange) => rangeKey(range).replace("_", "-sampai-");

function joined({ from, to }: MonthRange, name: (month: number) => string) {
  if (compareMonths(from, to) === 0) return `${name(to.month)} ${to.year}`;
  return `${name(from.month)}${from.year === to.year ? "" : ` ${from.year}`}–${name(to.month)} ${to.year}`;
}

/** `Januari–Maret 2027`, or `November 2026–Februari 2027`. */
export const rangeLabel = (range: MonthRange, t: Translate = indonesian) => joined(range, (m) => monthName(m, t));

/** `Januari–Maret`, where the year is already there. Only for a range inside one year. */
export const rangeMonths = ({ from, to }: MonthRange, t: Translate = indonesian) =>
  from.month === to.month ? monthName(from.month, t) : `${monthName(from.month, t)}–${monthName(to.month, t)}`;

/** `Jan–Mar 2027`, for the green bar. */
export const shortRangeLabel = (range: MonthRange, t: Translate = indonesian) => joined(range, (m) => monthName(m, t).slice(0, 3));

/** `Des 2026`, for the green bar on a phone. */
export const shortMonthLabel = (month: Month, t: Translate = indonesian) => shortRangeLabel({ from: month, to: month }, t);

/** What a month is called inside a report over `range`: `Februari`, with its year when the range covers two. */
export const monthIn = (range: MonthRange, month: Month, t: Translate = indonesian) =>
  range.from.year === range.to.year ? monthName(month.month, t) : monthLabel(month, t);

/** `Januari, Maret–Mei, dan Juli`: months in a sentence, with three or more in a row taken together. */
export function monthList(range: MonthRange, months: Month[], t: Translate = indonesian): string {
  const runs: [Month, ...Month[]][] = [];
  for (const m of months) {
    const last = runs.at(-1);
    const end = last?.at(-1);
    if (last && end && compareMonths(m, end) === 1) last.push(m);
    else runs.push([m]);
  }
  const parts = runs.flatMap((run) => {
    const names = run.map((m) => monthIn(range, m, t));
    return run.length > 2 ? [`${names[0]}–${names.at(-1)}`] : names;
  });
  return new Intl.ListFormat(t.lang).format(parts);
}

const within = (year: number, from: number, to: number): MonthRange => ({ from: { year, month: from }, to: { year, month: to } });

export const quarters = (year: number) => [1, 4, 7, 10].map((m) => within(year, m, m + 2));
export const semesters = (year: number) => [1, 7].map((m) => within(year, m, m + 5));

/**
 * Year to date: from January to the last month that has ended, or to a later one that is already approved. The month
 * still going on would otherwise always be missing. A past year is all of its twelve months.
 */
export function sinceJanuary(year: number, today: Month, approved: Month[]): MonthRange {
  const ended = compareMonths({ year, month: 12 }, today) < 0 ? 12 : year === today.year ? today.month - 1 : 0;
  return within(year, 1, Math.max(1, ended, ...approved.filter((m) => m.year === year).map((m) => m.month)));
}

export const PERIOD_KINDS = ["bulan", "kuartal", "semester", "sejak-januari", "rentang"] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];

/** Which choice a range belongs to, so the picker opens where someone left it. */
export function kindOf(range: MonthRange): PeriodKind {
  const same = (other: MonthRange) => rangeKey(other) === rangeKey(range);
  if (monthCount(range) === 1) return "bulan";
  if (quarters(range.from.year).some(same)) return "kuartal";
  if (semesters(range.from.year).some(same)) return "semester";
  return range.from.month === 1 && range.to.year === range.from.year ? "sejak-januari" : "rentang";
}
