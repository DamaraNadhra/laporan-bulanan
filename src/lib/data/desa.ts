import type { Db } from "@/lib/db/types";
import type { Kelompok } from "@/lib/db/schema";
import { assertAllowed, canViewDesa, type Viewer } from "@/lib/permissions";
import { desaTotals, type DesaTotals } from "@/lib/report/calc";
import type { ReportFigures } from "@/lib/report/types";
import { getSettings } from "@/lib/settings";
import { addMonths, compareMonths, monthLabel, monthName, parseMonthKey, type Month } from "@/lib/time";
import { listKelompok } from "./kelompok";
import { getPeriod, type PeriodInfo } from "./periods";
import { listReports, type ReportView } from "./reports";

export interface Desa {
  name: string;
  kelompok: Kelompok[];
}

/**
 * The desa this person looks at, with its kelompok in display order. Every desa page takes both from here,
 * so this is the one place to change when there are several desa.
 */
export async function getDesa(db: Db, viewer: Viewer): Promise<Desa> {
  assertAllowed(canViewDesa(viewer));
  return { name: "Desa Timur", kelompok: await listKelompok(db, viewer) };
}

export interface DesaRow {
  report: ReportView;
  /** Null until the KI has approved, for admin too: these pages and their totals hold approved reports only. */
  figures: ReportFigures | null;
  lastMonth: ReportFigures | null;
  lastYear: ReportFigures | null;
}

/** An earlier month to compare the desa total with. */
export interface EarlierTotals {
  /** `Februari`, or `Maret 2026` for last year. */
  label: string;
  /** Null when a kelompok counted this month has no approved report then: the two sums would cover different people. */
  totals: DesaTotals | null;
  /** Those kelompok. */
  missing: string[];
}

export interface DesaMonth {
  /** `Desa Timur` */
  name: string;
  period: PeriodInfo;
  rows: DesaRow[];
  /** How many reports the totals cover. */
  approved: number;
  totals: DesaTotals;
  /** Null when none of the counted kelompok has an approved report then. */
  lastMonth: EarlierTotals | null;
  lastYear: EarlierTotals | null;
}

const approvedFigures = (r: ReportView | undefined) => (r?.status === "approved" ? r.figures : null);

/** Every kelompok side by side for one month, with totals. Desa and admin only. */
export async function getDesaMonth(db: Db, viewer: Viewer, month: Month, now = new Date()): Promise<DesaMonth> {
  assertAllowed(canViewDesa(viewer));
  const desa = await getDesa(db, viewer);
  const reports = (await listReports(db, viewer, month, now)).filter((r) => desa.kelompok.some((k) => k.id === r.kelompok.id));
  const first = parseMonthKey((await getSettings(db)).firstMonth);
  const earlier = async (back: number) => {
    const m = addMonths(month, -back);
    return first && compareMonths(m, first) >= 0 ? listReports(db, viewer, m, now) : [];
  };
  const [before, yearBefore] = [await earlier(1), await earlier(12)];

  const rows = reports.map((report): DesaRow => {
    const same = (list: ReportView[]) => approvedFigures(list.find((r) => r.kelompok.id === report.kelompok.id));
    return { report, figures: approvedFigures(report), lastMonth: same(before), lastYear: same(yearBefore) };
  });
  const counted = rows.filter((r) => r.figures !== null);
  const compare = (key: "lastMonth" | "lastYear", label: string): EarlierTotals | null => {
    const known = counted.map((r) => r[key]).filter((f) => f !== null);
    if (known.length === 0) return null;
    const missing = counted.filter((r) => r[key] === null).map((r) => r.report.kelompok.name);
    return { label, totals: missing.length ? null : desaTotals(known), missing };
  };
  return {
    name: desa.name,
    period: await getPeriod(db, month, now),
    rows,
    approved: counted.length,
    totals: desaTotals(counted.map((r) => r.figures).filter((f) => f !== null)),
    lastMonth: compare("lastMonth", monthName(addMonths(month, -1).month)),
    lastYear: compare("lastYear", monthLabel(addMonths(month, -12))),
  };
}
