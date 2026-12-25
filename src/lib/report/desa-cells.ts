import type { DesaMonth, DesaRow } from "@/lib/data/desa";
import { desaTotals, type DesaTotals } from "./calc";
import { formatNumber, formatPercent } from "./format";
import type { BulletSection } from "@/lib/db/schema";
import type { ReportFigures } from "./types";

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

/** `Februari 76%` for each month to compare with. */
export function earlierLines(source: CellSource, unit: "percent" | "count", pick: (t: DesaTotals) => number | null | undefined) {
  return source.earlier.flatMap(({ label, totals }) => {
    const n = pick(totals);
    return n === null || n === undefined ? [] : [`${label} ${unit === "percent" ? formatPercent(n) : formatNumber(n)}`];
  });
}

/** How many points an item has, or "Tidak ada" when every report says so. */
export function pointCount(source: CellSource, section: BulletSection): number | "Tidak ada" {
  if (source.reports.every((r) => r[section].none)) return "Tidak ada";
  return source.reports.reduce((n, r) => n + r[section].points.length, 0);
}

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
  return [data.lastMonth, data.lastYear].flatMap((e) =>
    e && !e.totals
      ? [`Total desa tidak dibandingkan dengan ${e.label}: ${e.missing.join(", ")} tidak punya laporan ${e.label} yang disetujui.`]
      : [],
  );
}
