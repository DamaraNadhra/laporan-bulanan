import type { Db } from "@/lib/db/types";
import type { Viewer } from "@/lib/permissions";
import { desaSensus, periodFigures, periodTotals, type DesaSensus, type PeriodFigures } from "@/lib/report/period";
import type { DesaTotals } from "@/lib/report/calc";
import type { MonthRange } from "@/lib/report/range";
import { getDesa } from "./desa";
import { getKelompok } from "./kelompok";
import { listKelompokReports, type ReportView } from "./reports";

/** One kelompok's report over several months. */
export interface KelompokPeriod extends PeriodFigures {
  kelompok: ReportView["kelompok"];
  range: MonthRange;
  totals: DesaTotals;
  /** Every month of this kelompok so far, for the period choice. */
  all: ReportView[];
}

/**
 * Only approved reports count, for everyone, so a kelompok and desa always see the same figures.
 * Throws NotFoundError for another kelompok.
 */
export async function getKelompokPeriod(
  db: Db,
  viewer: Viewer,
  ref: { kelompokId: number; range: MonthRange },
  now = new Date(),
): Promise<KelompokPeriod> {
  const kelompok = await getKelompok(db, viewer, { id: ref.kelompokId });
  const all = await listKelompokReports(db, viewer, ref.kelompokId, now);
  const period = periodFigures(ref.range, all, now);
  return { ...period, kelompok, range: ref.range, totals: periodTotals([period]), all };
}

/** All kelompok of a desa over several months. */
export interface DesaPeriod {
  /** `Desa Timur` */
  name: string;
  slug: string;
  range: MonthRange;
  /** In display order. */
  rows: (PeriodFigures & { name: string })[];
  totals: DesaTotals;
  sensus: DesaSensus | null;
}

/** Desa and admin only, and like `getDesaMonth` from approved reports only. `desaId` is for admin, who otherwise gets the first desa. */
export async function getDesaPeriod(db: Db, viewer: Viewer, range: MonthRange, now = new Date(), desaId?: number): Promise<DesaPeriod> {
  const desa = await getDesa(db, viewer, desaId);
  const rows: DesaPeriod["rows"] = [];
  for (const k of desa.kelompok) rows.push({ name: k.name, ...periodFigures(range, await listKelompokReports(db, viewer, k.id, now), now) });
  return { name: desa.name, slug: desa.slug, range, rows, totals: periodTotals(rows), sensus: desaSensus(rows) };
}
