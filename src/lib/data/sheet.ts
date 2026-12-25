import type { Db } from "@/lib/db/types";
import type { Viewer } from "@/lib/permissions";
import type { Comparison } from "@/lib/report/sheet-text";
import { monthLabel, monthName, type Month } from "@/lib/time";
import { getKelompok } from "./kelompok";
import { getEarlierReport, getReport, type ReportView } from "./reports";

/** What the one-page report shows. */
export interface SheetView {
  report: ReportView;
  lastMonth: Comparison | null;
  lastYear: Comparison | null;
}

/**
 * One kelompok's report with the months it is compared with. Only approved months count, for everyone,
 * so a kelompok and desa always see the same sheet. Throws NotFoundError like `getReport`.
 */
export async function getSheet(db: Db, viewer: Viewer, slug: string, month: Month, now = new Date()): Promise<SheetView> {
  const { id: kelompokId } = await getKelompok(db, viewer, { slug });
  const ref = { kelompokId, month };
  const report = await getReport(db, viewer, ref, now);
  const earlier = async (back: number, label: (m: Month) => string): Promise<Comparison | null> => {
    const r = await getEarlierReport(db, viewer, ref, back, now);
    return r?.status === "approved" && r.figures ? { label: label(r.period), figures: r.figures } : null;
  };
  return {
    report,
    lastMonth: await earlier(1, (m) => monthName(m.month)),
    lastYear: await earlier(12, monthLabel),
  };
}
