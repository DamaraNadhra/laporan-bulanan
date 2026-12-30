import { both } from "@/lib/language";
import { and, eq, isNotNull } from "drizzle-orm";
import { periods, reports } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { assertAllowed, canManageAccounts, getsReportMessages, type Viewer } from "@/lib/permissions";
import { listAccounts } from "./accounts";
import { listKelompok } from "./kelompok";
import { listOpenPeriods, type PeriodInfo } from "./periods";
import { changeReport, getReport, listReports, type ReportRef, type ReportView } from "./reports";

/** Something admin may have to act on, most urgent first. */
export type Attention =
  | { kind: "late"; period: PeriodInfo; reports: ReportView[] }
  | { kind: "reopened"; report: ReportView }
  | { kind: "waiting"; report: ReportView }
  | { kind: "no_kelompok" }
  | { kind: "no_account"; role: "penerobos" | "ki"; kelompok: { id: number; slug: string; name: string } }
  | { kind: "no_phone"; count: number };

/** A KI who has had a report this long is worth a call. */
const WAITING_MS = 24 * 3_600_000;

export async function listAttention(db: Db, viewer: Viewer, now = new Date()): Promise<Attention[]> {
  assertAllowed(canManageAccounts(viewer));
  const all = await listKelompok(db, viewer);
  if (!all.length) return [{ kind: "no_kelompok" }];

  const late: Attention[] = [];
  const waiting: Attention[] = [];
  for (const period of await listOpenPeriods(db, now)) {
    const monthReports = await listReports(db, viewer, period, now);
    // A kelompok added after the deadline could not have made it.
    const existed = new Set(all.filter((k) => k.createdAt < period.deadlineAt).map((k) => k.id));
    const overdue = monthReports.filter((r) => r.late && existed.has(r.kelompok.id));
    if (overdue.length) late.push({ kind: "late", period, reports: overdue });
    for (const report of monthReports) {
      if (report.state === "submitted" && report.submittedAt && now.getTime() - report.submittedAt.getTime() >= WAITING_MS) {
        waiting.push({ kind: "waiting", report });
      }
    }
  }

  // Reopened by admin in a month that is closed for everyone else, so it is in no other list.
  const reopenedRows = await db
    .select({ kelompokId: reports.kelompokId, year: periods.year, month: periods.month })
    .from(reports)
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .where(and(isNotNull(reports.reopenedAt), eq(reports.status, "draft")));
  const reopened: Attention[] = [];
  for (const { kelompokId, year, month } of reopenedRows) {
    const report = await getReport(db, viewer, { kelompokId, month: { year, month } }, now).catch((error) => {
      // From before the first month, so hidden.
      if (error instanceof NotFoundError) return null;
      throw error;
    });
    if (report?.state === "reopened" && !late.some((l) => l.kind === "late" && l.period.id === report.period.id)) {
      reopened.push({ kind: "reopened", report });
    }
  }

  const people = (await listAccounts(db, viewer)).filter((a) => a.active);
  const missing: Attention[] = all.flatMap((k) =>
    (["penerobos", "ki"] as const)
      .filter((role) => !people.some((p) => p.kelompokId === k.id && p.role === role))
      .map((role) => ({ kind: "no_account" as const, role, kelompok: { id: k.id, slug: k.slug, name: k.name } })),
  );
  const noPhone = people.filter((p) => p.level !== "admin" && getsReportMessages(p) && !p.phone).length;
  return [...late, ...reopened, ...waiting, ...missing, ...(noPhone ? [{ kind: "no_phone" as const, count: noPhone }] : [])];
}

/** Opens one kelompok's report again, in any month. Unlike `changeReport`, this insists on a reason for the history. */
export async function reopenReport(db: Db, viewer: Viewer, ref: ReportRef, reason: string, now = new Date(), notify = true) {
  const note = reason.trim();
  if (!note) throw new RuleError("reason_required", both("Tulis dulu alasannya. Alasan ini tersimpan di riwayat laporan.", "Write the reason first. It is kept in the history of the report."));
  if (note.length > 300) throw new RuleError("reason_long", both("Alasannya paling panjang 300 huruf.", "The reason can be 300 letters at most."));
  return changeReport(db, viewer, ref, { type: "reopen", note, notify }, { now });
}
