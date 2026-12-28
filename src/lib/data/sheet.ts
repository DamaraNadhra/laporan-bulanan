import type { Db } from "@/lib/db/types";
import type { Viewer } from "@/lib/permissions";
import type { Comparison } from "@/lib/report/sheet-text";
import { monthLabel, monthName, type Month } from "@/lib/time";
import { getEarlierReport, getReport, type ReportRef, type ReportView } from "./reports";
import { signatureOf, type SignedBy } from "./signatures";

/** What the one-page report shows. */
export interface SheetView {
  report: ReportView;
  /** Null while it is not approved, and for a report from before the KI signed. */
  signed: SignedBy | null;
  lastMonth: Comparison | null;
  lastYear: Comparison | null;
}

/**
 * One kelompok's report with the months it is compared with. Only approved months count, for everyone,
 * so a kelompok and desa always see the same sheet. Throws NotFoundError like `getReport`.
 */
export async function getSheet(db: Db, viewer: Viewer, ref: ReportRef, now = new Date()): Promise<SheetView> {
  const report = await getReport(db, viewer, ref, now);
  const earlier = async (back: number, label: (m: Month) => string): Promise<Comparison | null> => {
    const r = await getEarlierReport(db, viewer, ref, back, now);
    return r?.status === "approved" && r.figures ? { label: label(r.period), figures: r.figures } : null;
  };
  return {
    report,
    signed: await signatureOf(db, report),
    lastMonth: await earlier(1, (m) => monthName(m.month)),
    lastYear: await earlier(12, monthLabel),
  };
}
