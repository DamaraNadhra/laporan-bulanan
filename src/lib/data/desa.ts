import type { Db } from "@/lib/db/types";
import type { Desa, Kelompok } from "@/lib/db/schema";
import { assertAllowed, canViewDesa, type Viewer } from "@/lib/permissions";
import { desaTotals, type DesaTotals } from "@/lib/report/calc";
import type { ReportFigures } from "@/lib/report/types";
import { getSettings } from "@/lib/settings";
import { addMonths, compareMonths, monthLabel, monthName, parseMonthKey, type Month } from "@/lib/time";
import { additionsOf, type Addition } from "./desa-additions";
import { openDesa } from "./desa-list";
import { listKelompok } from "./kelompok";
import { getPeriod, type PeriodInfo } from "./periods";
import { listReports, type ReportView } from "./reports";

/** One desa with its kelompok in display order. `desaId` is for admin, who otherwise gets the first desa. NotFoundError for another desa. */
export async function getDesa(db: Db, viewer: Viewer, desaId?: number): Promise<Desa & { kelompok: Kelompok[] }> {
  const desa = await openDesa(db, viewer, desaId === undefined ? null : { id: desaId });
  return { ...desa, kelompok: (await listKelompok(db, viewer)).filter((k) => k.desaId === desa.id) };
}

export interface DesaRow {
  report: ReportView;
  /** Null until the KI has approved, for admin too: these pages and their totals hold approved reports only. */
  figures: ReportFigures | null;
  lastMonth: ReportFigures | null;
  lastYear: ReportFigures | null;
  /** What the desa added after the approval. Not in `figures`, because the kelompok did not write it. */
  additions: Addition[];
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
  slug: string;
  period: PeriodInfo;
  rows: DesaRow[];
  /** How many reports the totals cover. */
  approved: number;
  totals: DesaTotals;
  /** Null when none of the counted kelompok has an approved report then. */
  lastMonth: EarlierTotals | null;
  lastYear: EarlierTotals | null;
}

/** The reports of one desa's kelompok. Admin's lists hold those of every desa. */
export async function listDesaReports(db: Db, viewer: Viewer, desaId: number, month: Month, now = new Date()) {
  return (await listReports(db, viewer, month, now)).filter((r) => r.kelompok.desaId === desaId);
}

const approvedFigures = (r: ReportView | undefined) => (r?.status === "approved" ? r.figures : null);

/** Every kelompok of one desa side by side for one month, with totals. Desa and admin only. `desaId` is for admin, who otherwise gets the first desa. */
export async function getDesaMonth(db: Db, viewer: Viewer, month: Month, now = new Date(), desaId?: number): Promise<DesaMonth> {
  assertAllowed(canViewDesa(viewer));
  const desa = await getDesa(db, viewer, desaId);
  const reports = await listDesaReports(db, viewer, desa.id, month, now);
  const first = parseMonthKey((await getSettings(db)).firstMonth);
  const earlier = async (back: number) => {
    const m = addMonths(month, -back);
    return first && compareMonths(m, first) >= 0 ? listDesaReports(db, viewer, desa.id, m, now) : [];
  };
  const [before, yearBefore] = [await earlier(1), await earlier(12)];

  const additions = await additionsOf(db, viewer, reports.flatMap((r) => (r.id !== null && approvedFigures(r) ? [r.id] : [])));

  const rows = reports.map((report): DesaRow => {
    const same = (list: ReportView[]) => approvedFigures(list.find((r) => r.kelompok.id === report.kelompok.id));
    return { report, figures: approvedFigures(report), lastMonth: same(before), lastYear: same(yearBefore), additions: additions.get(report.id ?? 0) ?? [] };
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
    slug: desa.slug,
    period: await getPeriod(db, month, now),
    rows,
    approved: counted.length,
    totals: desaTotals(counted.map((r) => r.figures).filter((f) => f !== null)),
    lastMonth: compare("lastMonth", monthName(addMonths(month, -1).month)),
    lastYear: compare("lastYear", monthLabel(addMonths(month, -12))),
  };
}
