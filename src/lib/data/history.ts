import { desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { adminEvents, kelompok, periods, reportEvents, reports, users, type ReportEvent } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { fill, lineText, noteText, type Line, type Note } from "@/lib/history-lines";
import { both, indonesian, type Text, type Translate } from "@/lib/language";
import { assertAllowed, canViewHistory, type Viewer } from "@/lib/permissions";
import { monthLabel, type Month } from "@/lib/time";

/** Records something done outside a report, as one of the `LINES` with its names filled in. Never pass a password or phone number. */
export async function record(tx: Db, viewer: Viewer, line: Line, names: (string | number)[] = [], note: string | null = null) {
  await tx.insert(adminEvents).values({ actorId: viewer.id, what: fill(line, names), note });
}

/** One of the app's own `NOTES` below such a line. */
export const note = (template: Note, ...values: (string | number)[]) => fill(template, values);

export interface HistoryEntry {
  key: string;
  at: Date;
  actor: string;
  /** Reads after the name: `menyetujui laporan Sydney 1 Desember 2026` */
  what: string;
  note: string | null;
}

export const EVENT_TEXT: Record<ReportEvent["type"], Text> = {
  submitted: both("mengirim ke KI", "sent it to the KI"),
  pulled_back: both("menarik kembali untuk diperbaiki", "took it back to fix it"),
  returned: both("mengembalikan ke penerobos", "sent it back to the penerobos"),
  approved: both("menyetujui", "approved it"),
  reopened: both("membuka lagi", "reopened it"),
  passed_on: both("meneruskan ke Wakil KI", "passed it to a Wakil KI"),
};

const REPORT_TEXT: Record<ReportEvent["type"], (kelompok: string, month: Month, t: Translate, to: string | null) => string> = {
  submitted: (k, m, t) => t(`mengirim laporan ${k} ${monthLabel(m)} ke KI`, `sent the ${k} report of ${monthLabel(m, t)} to the KI`),
  pulled_back: (k, m, t) => t(`menarik kembali laporan ${k} ${monthLabel(m)} untuk diperbaiki`, `took back the ${k} report of ${monthLabel(m, t)} to fix it`),
  returned: (k, m, t) => t(`mengembalikan laporan ${k} ${monthLabel(m)} ke penerobos`, `sent the ${k} report of ${monthLabel(m, t)} back to the penerobos`),
  approved: (k, m, t) => t(`menyetujui laporan ${k} ${monthLabel(m)}`, `approved the ${k} report of ${monthLabel(m, t)}`),
  reopened: (k, m, t) => t(`membuka lagi laporan ${k} ${monthLabel(m)}`, `reopened the ${k} report of ${monthLabel(m, t)}`),
  passed_on: (k, m, t, to) => t(`meneruskan laporan ${k} ${monthLabel(m)} ke Wakil KI ${to ?? ""}`, `passed the ${k} report of ${monthLabel(m, t)} to the Wakil KI ${to ?? ""}`).trim(),
};

/** Everything anyone did, newest first. */
export async function listHistory(db: Db, viewer: Viewer, page = 1, size = 50, t: Translate = indonesian) {
  assertAllowed(canViewHistory(viewer));
  const upTo = page * size + 1;
  const receiver = alias(users, "receiver");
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
      to: receiver.name,
    })
    .from(reportEvents)
    .innerJoin(users, eq(users.id, reportEvents.actorId))
    .leftJoin(receiver, eq(receiver.id, reportEvents.toUserId))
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
      what: REPORT_TEXT[e.type](e.kelompok, e, t, e.to),
      note: e.note,
    })),
    ...others.map(({ id, ...e }) => ({ key: `a${id}`, ...e, what: lineText(e.what, t), note: noteText(e.what, e.note, t) })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  return { entries: all.slice((page - 1) * size, page * size), more: all.length > page * size };
}
