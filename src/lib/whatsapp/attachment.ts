import { and, asc, between, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { readAccount } from "@/lib/auth/session";
import { chosenDesa, openDesa } from "@/lib/data/desa-list";
import { desaAdditions, kelompok, periods, reportEvents, reports, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError } from "@/lib/errors";
import { canSeeFigures, canViewDesa, canViewKelompok, type Viewer } from "@/lib/permissions";
import { parseSeveral, rangeFile, rangeKey, type MonthRange } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { addMonths, compareMonths, monthKey } from "@/lib/time";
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

/** What decides about a PDF: a stored message, or a question to the bot, which is never stored. */
export type PdfOrder = Pick<OutboxRow, "kind" | "key" | "toUserId" | "toPhone" | "reportId" | "periodId">;

/** A report that changes this often while its PDF is made is left for the next try. */
const PRINTS = 3;

/**
 * The PDF that belongs to this message, or null when it may not go out now: the report is not approved, it is about an
 * earlier approval, or the receiver may not open it.
 */
export async function attachmentOf(db: Db, row: PdfOrder): Promise<Attachment | null> {
  const viewer = row.toUserId === null ? null : await readAccount(db, row.toUserId);
  if (!viewer) return null;
  if (row.kind === "own_desa") return desaPdf(db, viewer, row);
  if (row.kind === "own_period") return periodPdf(db, viewer, row);
  if (row.kind === "own_desa_period") return desaPeriodPdf(db, viewer, row);
  return reportPdf(db, viewer, row);
}

async function reportPdf(db: Db, viewer: Viewer, row: PdfOrder): Promise<Attachment | null> {
  if (row.reportId === null) return null;
  const [found] = await db
    .select({ event: reportEvents.id, type: reportEvents.type, report: reports, slug: kelompok.slug, desaId: kelompok.desaId, period: periods })
    .from(reportEvents)
    .innerJoin(reports, eq(reports.id, reportEvents.reportId))
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .where(eq(reportEvents.reportId, row.reportId))
    .orderBy(desc(reportEvents.id))
    .limit(1);
  if (!found || found.type !== "approved" || found.report.status !== "approved") return null;
  if (!row.key.includes(`:event-${found.event}:`) || !canSeeFigures(viewer, { ...found.report, desaId: found.desaId })) return null;
  const month = monthKey(found.period);
  return { path: routes.sheet(found.slug, month), name: `laporan-${found.slug}-${month}.pdf`, version: `${found.event}-${found.report.revision}` };
}

/** The desa a message is about, while this person may open it. One made before there were several desa does not name it: that is the first. */
async function desaOf(db: Db, viewer: Viewer, row: PdfOrder) {
  if (!canViewDesa(viewer)) return null;
  const id = Number(/:desa-(\d+):/.exec(row.key)?.[1]);
  return openDesa(db, viewer, id ? { id } : null).catch((error) => {
    if (error instanceof NotFoundError) return null;
    throw error;
  });
}

async function desaPdf(db: Db, viewer: Viewer, row: PdfOrder): Promise<Attachment | null> {
  const desa = await desaOf(db, viewer, row);
  if (row.periodId === null || !desa) return null;
  const [period] = await db.select().from(periods).where(eq(periods.id, row.periodId));
  const approved = await db
    .select({ id: reports.id, revision: reports.revision, at: reports.approvedAt })
    .from(reports)
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .where(and(eq(reports.periodId, row.periodId), eq(reports.status, "approved"), eq(kelompok.desaId, desa.id), eq(kelompok.active, true)))
    .orderBy(asc(reports.id));
  if (!period || !approved.length) return null;
  const added = await db
    .select({ id: desaAdditions.id, at: desaAdditions.changedAt })
    .from(desaAdditions)
    .where(inArray(desaAdditions.reportId, approved.map((r) => r.id)))
    .orderBy(asc(desaAdditions.id));
  const month = monthKey(period);
  return {
    path: routes.desaReport(month, await chosenDesa(db, viewer, desa)),
    name: `laporan-${desa.slug}-${month}.pdf`,
    version: [versionOf(approved), ...added.map((a) => `added-${a.id}-${a.at?.getTime() ?? 0}`)].join(","),
  };
}

async function periodPdf(db: Db, viewer: Viewer, row: PdfOrder): Promise<Attachment | null> {
  const id = Number(/:kelompok-(\d+):/.exec(row.key)?.[1]);
  const range = rangeOf(row);
  if (!id || !range) return null;
  const [found] = await db.select({ id: kelompok.id, desaId: kelompok.desaId, slug: kelompok.slug }).from(kelompok).where(eq(kelompok.id, id));
  if (!found || !canViewKelompok(viewer, found)) return null;
  const version = await approvedIn(db, range, eq(kelompok.id, id));
  if (!version) return null;
  return { path: routes.period(found.slug, rangeKey(range)), name: `laporan-${found.slug}-${rangeFile(range)}.pdf`, version };
}

async function desaPeriodPdf(db: Db, viewer: Viewer, row: PdfOrder): Promise<Attachment | null> {
  const range = rangeOf(row);
  const desa = await desaOf(db, viewer, row);
  if (!range || !desa) return null;
  const version = await approvedIn(db, range, and(eq(kelompok.desaId, desa.id), eq(kelompok.active, true)));
  if (!version) return null;
  return { path: routes.desaPeriod(rangeKey(range), await chosenDesa(db, viewer, desa)), name: `laporan-${desa.slug}-${rangeFile(range)}.pdf`, version };
}

/** The months a message over several months is about. They are only in its key. */
const rangeOf = (row: PdfOrder) => parseSeveral(/:range-([\d_-]+):/.exec(row.key)?.[1] ?? "");

/**
 * Which approvals stand behind a report over `range`, as its version. The month before counts too, because sensus is
 * compared with it. Null when nothing in the range itself is approved.
 */
async function approvedIn(db: Db, range: MonthRange, which: SQL | undefined): Promise<string | null> {
  const before = addMonths(range.from, -1);
  const number = sql`${periods.year} * 12 + ${periods.month}`;
  const rows = await db
    .select({ id: reports.id, revision: reports.revision, at: reports.approvedAt, year: periods.year, month: periods.month })
    .from(reports)
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .where(and(which, eq(reports.status, "approved"), between(number, before.year * 12 + before.month, range.to.year * 12 + range.to.month)))
    .orderBy(asc(reports.id));
  return rows.some((r) => compareMonths(r, range.from) >= 0) ? versionOf(rows) : null;
}

const versionOf = (approved: { id: number; revision: number; at: Date | null }[]) =>
  approved.map((r) => `${r.id}-${r.revision}-${r.at?.getTime()}`).join(",");

/** Null as well once admin has given the account another number. */
async function sendable(db: Db, row: PdfOrder) {
  const [user] = row.toUserId === null ? [] : await db.select({ phone: users.phone }).from(users).where(eq(users.id, row.toUserId));
  return user?.phone === row.toPhone ? attachmentOf(db, row) : null;
}

/**
 * Makes the PDF, and asks again afterwards whether it may still go out: making it takes seconds, and in that time the
 * report can be taken back, the receiver blocked, or the system locked. The file stays in memory and is never stored.
 */
export async function makePdf(db: Db, row: PdfOrder, print: Print): Promise<OutgoingFile> {
  let before = await sendable(db, row);
  for (let i = 0; before && i < PRINTS; i++) {
    const { path, name, version } = before;
    const bytes = await print(row.toUserId as number, path).catch((error) => {
      throw new NotSentError("no_pdf", String(error));
    });
    if ((await getSettings(db)).systemLocked) throw new NotSentError("locked", "The system was locked meanwhile");
    before = await sendable(db, row);
    if (before?.version === version) return { name, type: "application/pdf", bytes };
  }
  throw before ? new NotSentError("no_pdf", "The report kept changing") : new NotSentError("obsolete", "It may not go out any more");
}
