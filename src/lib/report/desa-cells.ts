import type { DesaMonth, DesaRow } from "@/lib/data/desa";
import { NO_POINTS } from "@/lib/labels";
import { desaTotals, type DesaTotals } from "./calc";
import { earlierFigure, earlierLine, NO_PREVIOUS, type FigureKind } from "./compare";
import type { BulletSection } from "@/lib/db/schema";
import { EXTRA_ITEM, type ReportFigures } from "./types";

/** What one column shows, for one kelompok or for the total: the figures now and in the months to compare with. */
export interface CellSource {
  now: DesaTotals;
  earlier: { label: string; totals: DesaTotals }[];
  reports: ReportFigures[];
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

export function rowSource(data: DesaMonth, row: DesaRow, figures: ReportFigures): CellSource {
  const earlier = (["lastMonth", "lastYear"] as const).flatMap((key) => {
    const f = row[key];
    const label = data[key]?.label;
    return f && label ? [{ label, totals: ownTotals(f) }] : [];
  });
  return { now: ownTotals(figures), earlier, reports: [figures] };
}

export function totalSource(data: DesaMonth): CellSource {
  const earlier = [data.lastMonth, data.lastYear].flatMap((e) => (e?.totals ? [{ label: e.label, totals: e.totals }] : []));
  return { now: data.totals, earlier, reports: data.rows.map((r) => r.figures).filter((f) => f !== null) };
}

/** `Februari 76%` for each month to compare with, and `Februari: 135, naik 1 (0,7%)` for sensus. */
export function earlierLines(source: CellSource, kind: FigureKind, pick: (t: DesaTotals) => number | null | undefined) {
  return source.earlier.flatMap(({ label, totals }) => {
    const n = pick(totals);
    if (n === null || n === undefined) return [];
    return [kind === "sensus" ? earlierLine(kind, pick(source.now) ?? null, n, label) : earlierFigure(kind, n, label)];
  });
}

/** How many points an item has, or "Belum ada" when every report says so. */
export function pointCount(source: CellSource, section: BulletSection): number | typeof NO_POINTS {
  if (source.reports.every((r) => r[section].none)) return NO_POINTS;
  return source.reports.reduce((n, r) => n + r[section].points.length, 0);
}

/** Whether an approved report has "Laporan lainnya". Without one, desa pages leave the item out. */
export const hasExtra = (data: DesaMonth) => data.rows.some((r) => (r.figures?.[EXTRA_ITEM].points.length ?? 0) > 0);

/** `3 dari 5 kelompok` */
export const coverage = (data: DesaMonth) => `${data.approved} dari ${data.rows.length} kelompok`;

/** What the desa figures cover, as a sentence. */
export function counted(data: DesaMonth) {
  return data.approved === data.rows.length
    ? `Semua ${data.rows.length} kelompok terhitung.`
    : `${coverage(data)} terhitung. Sisanya belum disetujui KI.`;
}

/** Why the total has no comparison: `Total desa tidak dibandingkan dengan Februari: Cairns belum punya laporan Februari.` */
export function comparisonNotes(data: DesaMonth): string[] {
  if (data.approved > 0 && !data.lastMonth) return [NO_PREVIOUS, ...missingNotes([data.lastYear])];
  return missingNotes([data.lastMonth, data.lastYear]);
}

function missingNotes(earlier: DesaMonth["lastMonth"][]) {
  return earlier.flatMap((e) =>
    e && !e.totals
      ? [`Total desa tidak dibandingkan dengan ${e.label}: ${e.missing.join(", ")} tidak punya laporan ${e.label} yang disetujui.`]
      : [],
  );
}
