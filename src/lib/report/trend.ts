import { addMonths, compareMonths, type Month } from "@/lib/time";
import { indonesian, type Translate } from "@/lib/language";
import type { ReportView } from "@/lib/data/reports";
import { desaTotals, type DesaTotals } from "./calc";
import { changeFrom, type FigureKind } from "./compare";
import { periodFigures, periodTotals, type PeriodFigures } from "./period";
import { monthIn, monthsOf, type MonthRange } from "./range";

/** The three figures that have a graph. */
export const GRAPH_FIGURES = [
  { key: "hadir", kind: "percent" },
  { key: "infaq", kind: "percent" },
  { key: "jamaah", kind: "sensus" },
] as const satisfies { key: string; kind: FigureKind }[];
export type GraphKey = (typeof GRAPH_FIGURES)[number]["key"];
export type GraphValues = Record<GraphKey, number | null>;

const valuesOf = (t: DesaTotals): GraphValues => ({ hadir: t.absensi?.hadirPct ?? null, infaq: t.infaq?.infaqPct ?? null, jamaah: t.sensus?.total ?? null });

export interface TrendMonth {
  month: Month;
  /** All null when no report of this month is approved. */
  values: GraphValues;
  /** How many kelompok had their report of this month approved. */
  counted: number;
}

export interface Trend {
  range: MonthRange;
  /** One, or all kelompok of a desa. */
  kelompok: number;
  months: TrendMonth[];
  /** From the first month with a figure to the last: `naik 2 poin dari Oktober`. Null when they cover different kelompok. */
  changes: Record<GraphKey, string | null>;
}

/**
 * How the figures moved from month to month, for one kelompok or for a desa. From approved reports only, with percentages weighed
 * like every other total. The number of people takes each kelompok's last approved month so far, like the sensus of the whole
 * period: otherwise a report that is still to come would look like people who left. Months from before this app and months still
 * to begin are left out. Null with fewer than two months to show.
 */
export function trendOf(range: MonthRange, parts: PeriodFigures[], t: Translate = indonesian): Trend | null {
  const covered = new Map<TrendMonth, { month: string; people: string }>();
  const months = monthsOf(range).filter((month) => parts.some((p) => !isOutside(p, month))).map((month): TrendMonth => {
    const same = parts.map((p) => p.months.find((m) => compareMonths(m.month, month) === 0));
    const known = parts.map((p) => p.months.findLast((m) => compareMonths(m.month, month) <= 0));
    const figures = (list: typeof same) => list.flatMap((m) => (m ? [m.figures] : []));
    const counted = figures(same).length;
    const point: TrendMonth = {
      month,
      values: valuesOf({ ...desaTotals(figures(same)), sensus: counted ? desaTotals(figures(known)).sensus : null }),
      counted,
    };
    const who = (list: typeof same) => list.map((m) => (m ? 1 : 0)).join("");
    covered.set(point, { month: who(same), people: who(known) });
    return point;
  });
  const filled = months.filter((m) => m.counted > 0);
  const [first, last] = [filled[0], filled.at(-1)];
  if (!first || !last || first === last) return null;
  const moved = (key: GraphKey, kind: FigureKind, by: "month" | "people") => {
    if (covered.get(first)?.[by] !== covered.get(last)?.[by]) return null;
    return changeFrom(kind, last.values[key], first.values[key], monthIn(range, first.month, t), t);
  };
  return { range, kelompok: parts.length, months, changes: { hadir: moved("hadir", "percent", "month"), infaq: moved("infaq", "percent", "month"), jamaah: moved("jamaah", "sensus", "people") } };
}

const isOutside = ({ missing }: PeriodFigures, month: Month) => [...missing.unknown, ...missing.upcoming].some((m) => compareMonths(m, month) === 0);

const RECENT = 6;

/** The six months up to `month`. `all` is from `listKelompokReports`. */
export function recentTrend(all: ReportView[], { year, month }: Month, now: Date, t: Translate = indonesian): Trend | null {
  const to = { year, month };
  const range = { from: addMonths(to, 1 - RECENT), to };
  return trendOf(range, [periodFigures(range, all, now)], t);
}

export interface KelompokValues {
  name: string;
  /** Null when no report of it counts. */
  values: GraphValues | null;
}

/** The kelompok of a desa beside each other, with what they come to together. Null when fewer than two have an approved report. */
export function compareKelompok(rows: { name: string; totals: DesaTotals | null }[], together: DesaTotals) {
  if (rows.filter((r) => r.totals).length < 2) return null;
  return {
    rows: rows.map(({ name, totals }): KelompokValues => ({ name, values: totals && valuesOf(totals) })),
    desa: valuesOf(together),
  };
}
export type KelompokComparison = NonNullable<ReturnType<typeof compareKelompok>>;

/** The same over several months. */
export const comparePeriods = (rows: (PeriodFigures & { name: string })[]) =>
  compareKelompok(
    rows.map((row) => ({ name: row.name, totals: row.months.length ? periodTotals([row]) : null })),
    periodTotals(rows),
  );
