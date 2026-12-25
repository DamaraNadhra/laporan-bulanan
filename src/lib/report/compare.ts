import { change, headcount, sensusTotal } from "./calc";
import { formatNumber, formatPercent } from "./format";
import { isItemDone } from "./progress";
import type { ItemKey, ReportFigures } from "./types";

/** An earlier report to compare with, and what to call it: `Februari`, or `Maret 2026` for last year. */
export interface Earlier {
  name: string;
  figures: ReportFigures;
}

export type FigureKind = "count" | "percent";

export const formatFigure = (kind: FigureKind, n: number) => (kind === "percent" ? formatPercent(n) : formatNumber(n));

/** `naik 4 poin`, `turun 12`, `sama`. Null when either side has no figure. */
export function changeText(kind: FigureKind, current: number | null, before: number | null | undefined): string | null {
  const c = change(current, before);
  if (!c) return null;
  if (c.direction === "same") return "sama";
  const size = kind === "percent" ? `${formatPercent(Math.abs(c.diff), "")} poin` : formatNumber(Math.abs(c.diff));
  return `${c.direction === "up" ? "naik" : "turun"} ${size}`;
}

/** `Februari 76%, turun 28 poin`. Without a current figure only `Februari 76%`. Null when there is nothing to compare with. */
export function earlierText(
  kind: FigureKind,
  current: number | null,
  earlier: Earlier | null,
  pick: (figures: ReportFigures) => number | null,
): string | null {
  const before = earlier ? pick(earlier.figures) : null;
  if (!earlier || before === null) return null;
  const moved = changeText(kind, current, before);
  return `${earlier.name} ${formatFigure(kind, before)}${moved ? `, ${moved}` : ""}`;
}

/** The headline of a finished item and a line below it, such as `88%` and `92 orang, naik 4 poin dari Februari`. */
export function itemHeadline(r: ReportFigures, item: ItemKey, previous: Earlier | null): { value: string; note: string | null } | null {
  if (!isItemDone(r, item)) return null;
  const from = (kind: FigureKind, now: number | null, before: number | null | undefined) => {
    const text = changeText(kind, now, before);
    return text && previous ? `${text}${text === "sama" ? " seperti" : " dari"} ${previous.name}` : null;
  };
  const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(", ") || null;
  switch (item) {
    case "absensi": {
      const people = `${formatNumber(headcount(r.totalJamaah ?? 0, r.hadirPct ?? 0))} orang`;
      return { value: `${formatPercent(r.hadirPct ?? 0)} hadir`, note: join(people, from("percent", r.hadirPct, previous?.figures.hadirPct)) };
    }
    case "infaq": {
      const people = `${formatNumber(headcount(r.wajibInfaq ?? 0, r.infaqPct ?? 0))} orang`;
      return { value: formatPercent(r.infaqPct ?? 0), note: join(people, from("percent", r.infaqPct, previous?.figures.infaqPct)) };
    }
    case "sensus": {
      const total = sensusTotal(r);
      return {
        value: `${formatNumber(total ?? 0)} jiwa`,
        note: from("count", total, previous ? sensusTotal(previous.figures) : null),
      };
    }
    default:
      return { value: r[item].none ? "Tidak ada" : `${r[item].points.length} poin`, note: null };
  }
}
