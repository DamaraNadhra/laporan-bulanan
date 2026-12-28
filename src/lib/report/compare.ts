import { absensiSum, change, headcount, sensusTotal } from "./calc";
import { formatNumber, formatPercent } from "./format";
import { isItemDone } from "./progress";
import type { ItemKey, ReportFigures } from "./types";
import type { ReportView } from "@/lib/data/reports";
import { NO_POINTS } from "@/lib/labels";
import { addMonths, monthKey, monthName } from "@/lib/time";

/** An earlier report to compare with, and what to call it: `Februari`, or `Maret 2026` for last year. */
export interface Earlier {
  name: string;
  figures: ReportFigures;
}

/**
 * Last month and the same month last year, from a kelompok's list of reports. Only a month the KI has approved counts,
 * so everyone compares with the same figures.
 */
export function earlierReports(report: Pick<ReportView, "period">, all: ReportView[]): { previous: Earlier | null; lastYear: Earlier | null } {
  const back = (n: number, name: (r: ReportView) => string): Earlier | null => {
    const r = all.find((x) => x.period.key === monthKey(addMonths(report.period, -n)));
    return r?.status === "approved" && r.figures ? { name: name(r), figures: r.figures } : null;
  };
  return { previous: back(1, (r) => monthName(r.period.month)), lastYear: back(12, (r) => r.period.label) };
}

/** Where a comparison with last month would be. */
export const NO_PREVIOUS = "Belum ada bulan lalu yang disetujui untuk dibandingkan.";

/**
 * What stands below absensi when nothing needs a second look. The good news waits until all five figures are there:
 * `calm` says that they give no warning.
 */
export function absensiNote(r: ReportFigures, previous: Earlier | null, calm: boolean): string | null {
  const fine = calm && isItemDone(r, "absensi");
  const parts = [fine && absensiSum(r) === 100 && "Jumlahnya sudah pas.", previous ? fine && `Tidak jauh beda dari ${previous.name}.` : NO_PREVIOUS];
  return parts.filter(Boolean).join(" ") || null;
}

/** `sensus` is a headcount whose change is also given as a percentage. */
export type FigureKind = "count" | "percent" | "sensus";

export const formatFigure = (kind: FigureKind, n: number) => (kind === "percent" ? formatPercent(n) : formatNumber(n));

/** ` (0,7%)`. Empty when it was 0 before, which has no percentage. */
function shareText(percent: number | null) {
  if (percent === null) return "";
  return ` (${percent === 0 ? "<0,1%" : formatPercent(Math.abs(percent))})`;
}

/** `naik 4 poin`, `turun 12`, `naik 1 (0,7%)` for sensus, `sama`. Null when either side has no figure. */
export function changeText(kind: FigureKind, current: number | null, before: number | null | undefined): string | null {
  const c = change(current, before);
  if (!c) return null;
  if (c.direction === "same") return "sama";
  const size = kind === "percent" ? `${formatPercent(Math.abs(c.diff), "")} poin` : formatNumber(Math.abs(c.diff));
  return `${c.direction === "up" ? "naik" : "turun"} ${size}${kind === "sensus" ? shareText(c.percent) : ""}`;
}

/** `turun dari 76% ke 48%`, or `naik dari 135 ke 175, bertambah 40 jiwa (29,6%)` for sensus. Null when nothing moved. */
export function movedText(kind: FigureKind, current: number | null, before: number | null | undefined): string | null {
  const c = change(current, before);
  if (!c || c.direction === "same") return null;
  const text = `${c.direction === "up" ? "naik" : "turun"} dari ${formatFigure(kind, c.from)} ke ${formatFigure(kind, c.to)}`;
  if (kind !== "sensus") return text;
  return `${text}, ${c.direction === "up" ? "bertambah" : "berkurang"} ${formatNumber(Math.abs(c.diff))} jiwa${shareText(c.percent)}`;
}

/** `naik 1 (0,7%) dari Februari`, `sama seperti Februari`. */
export function changeFrom(kind: FigureKind, current: number | null, before: number | null | undefined, name: string): string | null {
  const text = changeText(kind, current, before);
  return text && `${text} ${text === "sama" ? "seperti" : "dari"} ${name}`;
}

/** `Februari 76%`, or `Desember 2025: 135` to keep a year and a headcount apart. */
export const earlierFigure = (kind: FigureKind, before: number, name: string) =>
  `${name}${kind === "percent" ? "" : ":"} ${formatFigure(kind, before)}`;

/** `Februari: 135, naik 1 (0,7%)`. Without a current figure only `Februari: 135`. */
export function earlierLine(kind: FigureKind, current: number | null, before: number, name: string): string {
  const moved = changeText(kind, current, before);
  return `${earlierFigure(kind, before, name)}${moved ? `, ${moved}` : ""}`;
}

/** `Februari 76%, turun 28 poin`. Without a current figure only `Februari 76%`. Null when there is nothing to compare with. */
export function earlierText(
  kind: FigureKind,
  current: number | null,
  earlier: Earlier | null,
  pick: (figures: ReportFigures) => number | null,
): string | null {
  const before = earlier ? pick(earlier.figures) : null;
  return earlier && before !== null ? earlierLine(kind, current, before, earlier.name) : null;
}

/** The headline of a finished item and a line below it, such as `88%` and `92 orang, naik 4 poin dari Februari`. */
export function itemHeadline(r: ReportFigures, item: ItemKey, previous: Earlier | null): { value: string; note: string | null } | null {
  if (!isItemDone(r, item)) return null;
  const from = (kind: FigureKind, now: number | null, before: number | null | undefined) =>
    previous && changeFrom(kind, now, before, previous.name);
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
        note: from("sensus", total, previous ? sensusTotal(previous.figures) : null),
      };
    }
    default:
      return { value: r[item].none ? NO_POINTS : `${r[item].points.length} poin`, note: null };
  }
}
