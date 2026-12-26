import { and, asc, desc, eq } from "drizzle-orm";
import { readAccount } from "@/lib/auth/session";
import { kelompok, periods, reportEvents, reports, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { canSeeFigures, canViewDesa, type Viewer } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { monthKey } from "@/lib/time";
import type { OutboxRow } from "./notices";
import { NotSentError, type OutgoingFile } from "./types";

/** Prints one of our pages as this account sees it: `printPageFor` in lib/pdf.ts. */
export type Print = (userId: number, path: string) => Promise<Uint8Array>;

export interface Attachment {
  path: string;
  name: string;
  /** Changes whenever the PDF would show something else, or is no longer approved. */
  version: string;
}

/** A report that changes this often while its PDF is made is left for the next try. */
const PRINTS = 3;

/**
 * The PDF that belongs to this message, or null when it may not go out now: the report is not approved, it is about an
 * earlier approval, or the receiver may not open it.
 */
export async function attachmentOf(db: Db, row: OutboxRow): Promise<Attachment | null> {
  const viewer = row.toUserId === null ? null : await readAccount(db, row.toUserId);
  if (!viewer) return null;
  return row.kind === "own_desa" ? desaPdf(db, viewer, row) : reportPdf(db, viewer, row);
}

async function reportPdf(db: Db, viewer: Viewer, row: OutboxRow): Promise<Attachment | null> {
  if (row.reportId === null) return null;
  const [found] = await db
    .select({ event: reportEvents.id, type: reportEvents.type, report: reports, slug: kelompok.slug, period: periods })
    .from(reportEvents)
    .innerJoin(reports, eq(reports.id, reportEvents.reportId))
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .where(eq(reportEvents.reportId, row.reportId))
    .orderBy(desc(reportEvents.id))
    .limit(1);
  if (!found || found.type !== "approved" || found.report.status !== "approved") return null;
  if (!row.key.includes(`:event-${found.event}:`) || !canSeeFigures(viewer, found.report)) return null;
  const month = monthKey(found.period);
  return { path: routes.sheet(found.slug, month), name: `laporan-${found.slug}-${month}.pdf`, version: `${found.event}-${found.report.revision}` };
}

async function desaPdf(db: Db, viewer: Viewer, row: OutboxRow): Promise<Attachment | null> {
  if (row.periodId === null || !canViewDesa(viewer)) return null;
  const [period] = await db.select().from(periods).where(eq(periods.id, row.periodId));
  const approved = await db
    .select({ id: reports.id, revision: reports.revision, at: reports.approvedAt })
    .from(reports)
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .where(and(eq(reports.periodId, row.periodId), eq(reports.status, "approved"), eq(kelompok.active, true)))
    .orderBy(asc(reports.id));
  if (!period || !approved.length) return null;
  const month = monthKey(period);
  return {
    path: routes.desaReport(month),
    name: `laporan-desa-${month}.pdf`,
    version: approved.map((r) => `${r.id}-${r.revision}-${r.at?.getTime()}`).join(","),
  };
}

/** Null as well once admin has given the account another number. */
async function sendable(db: Db, row: OutboxRow) {
  const [user] = row.toUserId === null ? [] : await db.select({ phone: users.phone }).from(users).where(eq(users.id, row.toUserId));
  return user?.phone === row.toPhone ? attachmentOf(db, row) : null;
}

/**
 * Makes the PDF, and asks again afterwards whether it may still go out: making it takes seconds, and in that time the
 * report can be taken back, or the receiver blocked. The file stays in memory and is never stored.
 */
export async function makePdf(db: Db, row: OutboxRow, print: Print): Promise<OutgoingFile> {
  let before = await sendable(db, row);
  for (let i = 0; before && i < PRINTS; i++) {
    const { path, name, version } = before;
    const bytes = await print(row.toUserId as number, path).catch((error) => {
      throw new NotSentError("no_pdf", String(error));
    });
    before = await sendable(db, row);
    if (before?.version === version) return { name, type: "application/pdf", bytes };
  }
  throw before ? new NotSentError("no_pdf", "The report kept changing") : new NotSentError("obsolete", "It may not go out any more");
}
