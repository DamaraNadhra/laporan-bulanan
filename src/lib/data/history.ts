import { desc, eq } from "drizzle-orm";
import { adminEvents, kelompok, periods, reportEvents, reports, users, type ReportEvent } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { assertAllowed, canViewHistory, type Viewer } from "@/lib/permissions";
import { monthLabel } from "@/lib/time";

/** Records something done outside a report. `what` reads after the person's name. Never pass a password or phone number. */
export async function record(tx: Db, viewer: Viewer, what: string, note: string | null = null) {
  await tx.insert(adminEvents).values({ actorId: viewer.id, what, note });
}

export interface HistoryEntry {
  key: string;
  at: Date;
  actor: string;
  /** Reads after the name: `menyetujui laporan Sydney 1 Desember 2026` */
  what: string;
  note: string | null;
}

export const EVENT_TEXT: Record<ReportEvent["type"], string> = {
  submitted: "mengirim ke KI",
  pulled_back: "menarik kembali untuk diperbaiki",
  returned: "mengembalikan ke penerobos",
  approved: "menyetujui",
  reopened: "membuka lagi",
};

const REPORT_TEXT: Record<ReportEvent["type"], (report: string) => string> = {
  submitted: (r) => `mengirim ${r} ke KI`,
  pulled_back: (r) => `menarik kembali ${r} untuk diperbaiki`,
  returned: (r) => `mengembalikan ${r} ke penerobos`,
  approved: (r) => `menyetujui ${r}`,
  reopened: (r) => `membuka lagi ${r}`,
};

/** Everything anyone did, newest first. */
export async function listHistory(db: Db, viewer: Viewer, page = 1, size = 50) {
  assertAllowed(canViewHistory(viewer));
  const upTo = page * size + 1;
  const onReports = await db
    .select({
      id: reportEvents.id,
      at: reportEvents.createdAt,
      actor: users.name,
      type: reportEvents.type,
      note: reportEvents.note,
      kelompok: kelompok.name,
      year: periods.year,
      month: periods.month,
    })
    .from(reportEvents)
    .innerJoin(users, eq(users.id, reportEvents.actorId))
    .innerJoin(reports, eq(reports.id, reportEvents.reportId))
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .orderBy(desc(reportEvents.createdAt), desc(reportEvents.id))
    .limit(upTo);
  const others = await db
    .select({ id: adminEvents.id, at: adminEvents.createdAt, actor: users.name, what: adminEvents.what, note: adminEvents.note })
    .from(adminEvents)
    .innerJoin(users, eq(users.id, adminEvents.actorId))
    .orderBy(desc(adminEvents.createdAt), desc(adminEvents.id))
    .limit(upTo);

  const all: HistoryEntry[] = [
    ...onReports.map((e) => ({
      key: `r${e.id}`,
      at: e.at,
      actor: e.actor,
      what: REPORT_TEXT[e.type](`laporan ${e.kelompok} ${monthLabel(e)}`),
      note: e.note,
    })),
    ...others.map(({ id, ...e }) => ({ key: `a${id}`, ...e })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  return { entries: all.slice((page - 1) * size, page * size), more: all.length > page * size };
}
