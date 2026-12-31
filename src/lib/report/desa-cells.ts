import type { DesaMonth, DesaRow } from "@/lib/data/desa";
import type { Addition } from "@/lib/data/desa-additions";
import { indonesian, type Translate } from "@/lib/language";
import { desaTotals, type DesaTotals } from "./calc";
import { earlierFigure, earlierLine, NO_PREVIOUS, type FigureKind } from "./compare";
import { addMonths, monthLabel, monthName } from "@/lib/time";
import type { BulletSection } from "@/lib/db/schema";
import { EXTRA_ITEM, type ReportFigures } from "./types";

/** What one column shows, for one kelompok or for the total: the figures now and in the months to compare with. */
export interface CellSource {
  now: DesaTotals;
  earlier: { label: string; totals: DesaTotals }[];
  reports: ReportFigures[];
  /** What the desa added to these reports after they were approved. */
  added: Addition[];
}

/** One report in the shape of the totals, with the percentages as they were typed. */
export function ownTotals(f: ReportFigures): DesaTotals {
  const t = desaTotals([f]);
  const { hadirPct, terlambatPct, izinPct, tanpaKeteranganPct, infaqPct } = f;
  return {
    ...t,
    absensi: t.absensi && { ...t.absensi, hadirPct, terlambatPct, izinPct, tanpaKeteranganPct },
    infaq: t.infaq && { ...t.infaq, infaqPct, tidakInfaqPct: infaqPct === null ? null : Math.round((100 - infaqPct) * 10) / 10 },
  };
}

/** What the months to compare with are called: `Februari`, and `Maret 2026` for last year. */
const earlierName = (data: Pick<DesaMonth, "period">, key: "lastMonth" | "lastYear", t: Translate) =>
  key === "lastMonth" ? monthName(addMonths(data.period, -1).month, t) : monthLabel(addMonths(data.period, -12), t);

export function rowSource(data: DesaMonth, row: DesaRow, figures: ReportFigures, t: Translate = indonesian): CellSource {
  const earlier = (["lastMonth", "lastYear"] as const).flatMap((key) => {
    const f = row[key];
    return f && data[key] ? [{ label: earlierName(data, key, t), totals: ownTotals(f) }] : [];
  });
  return { now: ownTotals(figures), earlier, reports: [figures], added: row.additions };
}

export function totalSource(data: DesaMonth, t: Translate = indonesian): CellSource {
  const earlier = (["lastMonth", "lastYear"] as const).flatMap((key) => {
    const totals = data[key]?.totals;
    return totals ? [{ label: earlierName(data, key, t), totals }] : [];
  });
  return { now: data.totals, earlier, reports: data.rows.map((r) => r.figures).filter((f) => f !== null), added: data.rows.flatMap((r) => r.additions) };
}

/** `Februari 76%` for each month to compare with, and `Februari: 135, naik 1 (0,7%)` for sensus. */
export function earlierLines(source: CellSource, kind: FigureKind, pick: (totals: DesaTotals) => number | null | undefined, t: Translate = indonesian) {
  return source.earlier.flatMap(({ label, totals }) => {
    const n = pick(totals);
    if (n === null || n === undefined) return [];
    return [kind === "sensus" ? earlierLine(kind, pick(source.now) ?? null, n, label, t) : earlierFigure(kind, n, label, t)];
  });
}

/** How many points of an item the desa added. */
export const addedCount = (source: Pick<CellSource, "added">, section: BulletSection) => source.added.filter((a) => a.section === section).length;

/** How many points an item has, with those of the desa, or `"none"` when every report says there are none. */
export function pointCount(source: CellSource, section: BulletSection): number | "none" {
  const added = addedCount(source, section);
  if (added === 0 && source.reports.every((r) => r[section].none)) return "none";
  return source.reports.reduce((n, r) => n + r[section].points.length, added);
}

/** Whether there is "Laporan lainnya" for this kelompok, from itself or from the desa. */
export const hasOwnExtra = ({ figures, additions }: Pick<DesaRow, "figures" | "additions">) =>
  figures !== null && (figures[EXTRA_ITEM].points.length > 0 || addedCount({ added: additions }, EXTRA_ITEM) > 0);

/** The same for the desa. Without any, desa pages leave the item out. */
export const hasExtra = (data: DesaMonth) => data.rows.some(hasOwnExtra);

/** `3 dari 5 kelompok` */
export const coverage = (data: DesaMonth, t: Translate = indonesian) =>
  t(`${data.approved} dari ${data.rows.length} kelompok`, `${data.approved} of ${data.rows.length} kelompok`);

/** What the desa figures cover, as a sentence. */
export function counted(data: DesaMonth, t: Translate = indonesian) {
  return data.approved === data.rows.length
    ? t(`Semua ${data.rows.length} kelompok terhitung.`, `All ${data.rows.length} kelompok are counted.`)
    : t(`${coverage(data, t)} terhitung. Sisanya belum disetujui KI.`, `${coverage(data, t)} are counted. The others are not approved by the KI yet.`);
}

/** Why the total has no comparison: `Total desa tidak dibandingkan dengan Februari: Cairns belum punya laporan Februari.` */
export function comparisonNotes(data: DesaMonth, t: Translate = indonesian): string[] {
  if (data.approved > 0 && !data.lastMonth) return [t(NO_PREVIOUS), ...missingNotes(data, ["lastYear"], t)];
  return missingNotes(data, ["lastMonth", "lastYear"], t);
}

function missingNotes(data: DesaMonth, keys: ("lastMonth" | "lastYear")[], t: Translate) {
  return keys.flatMap((key) => {
    const earlier = data[key];
    if (!earlier || earlier.totals) return [];
    const [label, missing] = [earlierName(data, key, t), earlier.missing.join(", ")];
    return [
      t(
        `Total desa tidak dibandingkan dengan ${label}: ${missing} tidak punya laporan ${label} yang disetujui.`,
        `The desa total is not compared with ${label}: ${missing} has no approved report for ${label}.`,
      ),
    ];
  });
}
