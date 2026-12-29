import { absensiSum, change, headcount, sensusTotal } from "./calc";
import { formatNumber, formatPercent } from "./format";
import { isItemDone } from "./progress";
import type { ItemKey, ReportFigures } from "./types";
import type { ReportView } from "@/lib/data/reports";
import { both, indonesian, plural, type Translate } from "@/lib/language";
import { NO_POINTS } from "@/lib/labels";
import { addMonths, monthKey, monthLabel, monthName } from "@/lib/time";

/** An earlier report to compare with, and what to call it: `Februari`, or `Maret 2026` for last year. */
export interface Earlier {
  name: string;
  figures: ReportFigures;
}

/**
 * Last month and the same month last year, from a kelompok's list of reports. Only a month the KI has approved counts,
 * so everyone compares with the same figures.
 */
export function earlierReports(report: Pick<ReportView, "period">, all: ReportView[], t: Translate = indonesian): { previous: Earlier | null; lastYear: Earlier | null } {
  const back = (n: number, name: (r: ReportView) => string): Earlier | null => {
    const r = all.find((x) => x.period.key === monthKey(addMonths(report.period, -n)));
    return r?.status === "approved" && r.figures ? { name: name(r), figures: r.figures } : null;
  };
  return { previous: back(1, (r) => monthName(r.period.month, t)), lastYear: back(12, (r) => monthLabel(r.period, t)) };
}

/** Where a comparison with last month would be. */
export const NO_PREVIOUS = both("Belum ada bulan lalu yang disetujui untuk dibandingkan.", "There is no approved report of last month to compare with.");

/**
 * What stands below absensi when nothing needs a second look. The good news waits until all five figures are there:
 * `calm` says that they give no warning.
 */
export function absensiNote(r: ReportFigures, previous: Earlier | null, calm: boolean, t: Translate = indonesian): string | null {
  const fine = calm && isItemDone(r, "absensi");
  const parts = [fine && absensiSum(r) === 100 && t("Jumlahnya sudah pas.", "They add up to 100%."), previous ? fine && t(`Tidak jauh beda dari ${previous.name}.`, `Not far from ${previous.name}.`) : t(NO_PREVIOUS)];
  return parts.filter(Boolean).join(" ") || null;
}

/** `sensus` is a headcount whose change is also given as a percentage. */
export type FigureKind = "count" | "percent" | "sensus";

export const formatFigure = (kind: FigureKind, n: number, t: Translate = indonesian) => (kind === "percent" ? formatPercent(n, t) : formatNumber(n, t));

/** `80 orang` */
export const peopleText = (n: number, t: Translate = indonesian) => t(`${formatNumber(n, t)} orang`, plural(n, "person", "people", formatNumber(n, t)));
/** `175 jiwa`, for sensus. */
export const soulsText = (n: number, t: Translate = indonesian) => t(`${formatNumber(n, t)} jiwa`, plural(n, "person", "people", formatNumber(n, t)));
/** `4 poin`: the difference between two percentages. */
const percentPoints = (n: number, t: Translate) => t(`${formatPercent(n, t, "")} poin`, plural(n, "point", "points", formatPercent(n, t, "")));

/** ` (0,7%)`. Empty when it was 0 before, which has no percentage. */
function shareText(percent: number | null, t: Translate) {
  if (percent === null) return "";
  return ` (${percent === 0 ? t("<0,1%", "<0.1%") : formatPercent(Math.abs(percent), t)})`;
}

/** `naik 4 poin`, `turun 12`, `naik 1 (0,7%)` for sensus, `sama`. Null when either side has no figure. */
export function changeText(kind: FigureKind, current: number | null, before: number | null | undefined, t: Translate = indonesian): string | null {
  const c = change(current, before);
  if (!c) return null;
  if (c.direction === "same") return t("sama", "the same");
  const size = kind === "percent" ? percentPoints(Math.abs(c.diff), t) : formatNumber(Math.abs(c.diff), t);
  return `${c.direction === "up" ? t("naik", "up") : t("turun", "down")} ${size}${kind === "sensus" ? shareText(c.percent, t) : ""}`;
}

/** `turun dari 76% ke 48%`, or `naik dari 135 ke 175, bertambah 40 jiwa (29,6%)` for sensus. Null when nothing moved. */
export function movedText(kind: FigureKind, current: number | null, before: number | null | undefined, t: Translate = indonesian): string | null {
  const c = change(current, before);
  if (!c || c.direction === "same") return null;
  const up = c.direction === "up";
  const [from, to] = [formatFigure(kind, c.from, t), formatFigure(kind, c.to, t)];
  const text = t(`${up ? "naik" : "turun"} dari ${from} ke ${to}`, `${up ? "up" : "down"} from ${from} to ${to}`);
  if (kind !== "sensus") return text;
  const people = formatNumber(Math.abs(c.diff), t);
  return `${text}, ${t(`${up ? "bertambah" : "berkurang"} ${people} jiwa`, `${people} ${up ? "more" : "fewer"} ${Math.abs(c.diff) === 1 ? "person" : "people"}`)}${shareText(c.percent, t)}`;
}

/** `naik 1 (0,7%) dari Februari`, `sama seperti Februari`. */
export function changeFrom(kind: FigureKind, current: number | null, before: number | null | undefined, name: string, t: Translate = indonesian): string | null {
  const text = changeText(kind, current, before, t);
  if (!text) return null;
  return change(current, before)?.direction === "same" ? `${text} ${t("seperti", "as")} ${name}` : `${text} ${t("dari", "from")} ${name}`;
}

/** `Februari 76%`, or `Desember 2025: 135` to keep a year and a headcount apart. */
export const earlierFigure = (kind: FigureKind, before: number, name: string, t: Translate = indonesian) =>
  `${name}${kind === "percent" ? "" : ":"} ${formatFigure(kind, before, t)}`;

/** `Februari: 135, naik 1 (0,7%)`. Without a current figure only `Februari: 135`. */
export function earlierLine(kind: FigureKind, current: number | null, before: number, name: string, t: Translate = indonesian): string {
  const moved = changeText(kind, current, before, t);
  return `${earlierFigure(kind, before, name, t)}${moved ? `, ${moved}` : ""}`;
}

/** `Februari 76%, turun 28 poin`. Without a current figure only `Februari 76%`. Null when there is nothing to compare with. */
export function earlierText(
  kind: FigureKind,
  current: number | null,
  earlier: Earlier | null,
  pick: (figures: ReportFigures) => number | null,
  t: Translate = indonesian,
): string | null {
  const before = earlier ? pick(earlier.figures) : null;
  return earlier && before !== null ? earlierLine(kind, current, before, earlier.name, t) : null;
}

/** The headline of a finished item and a line below it, such as `88%` and `92 orang, naik 4 poin dari Februari`. */
export function itemHeadline(r: ReportFigures, item: ItemKey, previous: Earlier | null, t: Translate = indonesian): { value: string; note: string | null } | null {
  if (!isItemDone(r, item)) return null;
  const from = (kind: FigureKind, now: number | null, before: number | null | undefined) =>
    previous && changeFrom(kind, now, before, previous.name, t);
  const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(", ") || null;
  switch (item) {
    case "absensi": {
      const people = peopleText(headcount(r.totalJamaah ?? 0, r.hadirPct ?? 0), t);
      return { value: `${formatPercent(r.hadirPct ?? 0, t)} ${t("hadir", "present")}`, note: join(people, from("percent", r.hadirPct, previous?.figures.hadirPct)) };
    }
    case "infaq": {
      const people = peopleText(headcount(r.wajibInfaq ?? 0, r.infaqPct ?? 0), t);
      return { value: formatPercent(r.infaqPct ?? 0, t), note: join(people, from("percent", r.infaqPct, previous?.figures.infaqPct)) };
    }
    case "sensus": {
      const total = sensusTotal(r);
      return {
        value: soulsText(total ?? 0, t),
        note: from("sensus", total, previous ? sensusTotal(previous.figures) : null),
      };
    }
    default:
      return { value: pointsText(r[item], t), note: null };
  }
}

/** `3 poin`, or that there are none yet. */
export function pointsText({ none, points }: ReportFigures["kendala"], t: Translate) {
  return none ? t(NO_POINTS) : t(`${points.length} poin`, `${points.length} ${points.length === 1 ? "point" : "points"}`);
}
