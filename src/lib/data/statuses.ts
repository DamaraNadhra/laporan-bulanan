import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { desa, kelompok, reportEvents, reports, users, type Kelompok, type UserRole } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { canAskStatus, canViewKelompok, desaScope, type Viewer } from "@/lib/permissions";
import { isLate, reportState, type ReportState } from "@/lib/report/state";
import type { Month } from "@/lib/time";
import { getPeriod, type PeriodInfo } from "./periods";

interface Decision {
  at: Date;
  /** Null from before a Wakil KI could decide: then it was the KI. */
  role: UserRole | null;
  name: string;
}

/** How far one report is. Nothing in it comes from the report itself. */
export interface ReportProgress {
  kelompok: Pick<Kelompok, "id" | "desaId" | "slug" | "name" | "timezone">;
  desa: string;
  state: ReportState;
  late: boolean;
  /** The rest is null for a kelompok this person may not open in the app: about that one they hear the state alone. */
  submittedAt: Date | null;
  /** The Wakil KI who has it now. Like the next one not for desa, as in the app. */
  passedTo: string | null;
  returned: Decision | null;
  approved: Decision | null;
}

/** The kelompok whose progress this person may ask the bot about, in display order. */
export async function listAskable(db: Db, viewer: Viewer) {
  const rows = await db
    .select({ id: kelompok.id, desaId: kelompok.desaId, slug: kelompok.slug, name: kelompok.name, timezone: kelompok.timezone, desa: desa.name })
    .from(kelompok)
    .innerJoin(desa, eq(desa.id, kelompok.desaId))
    .where(and(eq(kelompok.active, true), desaScope(viewer, kelompok.desaId)))
    .orderBy(asc(desa.sortOrder), asc(desa.name), asc(kelompok.sortOrder), asc(kelompok.name));
  return rows.filter((k) => canAskStatus(viewer, k));
}

/** One month for the bot. Throws NotFoundError for a month before the first one. */
export async function listProgress(db: Db, viewer: Viewer, month: Month, now = new Date()): Promise<{ period: PeriodInfo; rows: ReportProgress[] }> {
  const period = await getPeriod(db, month, now);
  const all = await listAskable(db, viewer);
  const ids = all.map((k) => k.id);
  const found = await db
    .select({ id: reports.id, kelompokId: reports.kelompokId, status: reports.status, revision: reports.revision, submittedAt: reports.submittedAt, approvedAt: reports.approvedAt, openedAt: reports.openedAt, reopenedAt: reports.reopenedAt, passedTo: users.name })
    .from(reports)
    .leftJoin(users, eq(users.id, reports.passedTo))
    .where(and(eq(reports.periodId, period.id), inArray(reports.kelompokId, ids)));
  const decisions = await db
    .select({ reportId: reportEvents.reportId, type: reportEvents.type, at: reportEvents.createdAt, role: users.role, name: users.name })
    .from(reportEvents)
    .innerJoin(users, eq(users.id, reportEvents.actorId))
    .where(and(inArray(reportEvents.reportId, found.map((r) => r.id)), inArray(reportEvents.type, ["approved", "returned"])))
    .orderBy(desc(reportEvents.id));
  const rows = all.map(({ desa: place, ...k }): ReportProgress => {
    const r = found.find((f) => f.kelompokId === k.id);
    const times = r ?? { status: "draft" as const, revision: 1, submittedAt: null, approvedAt: null, openedAt: null, reopenedAt: null };
    const state = reportState(times, period, now);
    const open = canViewKelompok(viewer, k);
    const inside = open && viewer.level !== "desa";
    const last = (type: "approved" | "returned") => {
      const d = decisions.find((e) => e.reportId === r?.id && e.type === type);
      return d ? { at: d.at, role: d.role, name: d.name } : null;
    };
    return {
      kelompok: k,
      desa: place,
      state,
      late: isLate(times, period, now),
      submittedAt: open ? times.submittedAt : null,
      passedTo: inside && state === "submitted" ? (r?.passedTo ?? null) : null,
      returned: inside && state === "returned" ? last("returned") : null,
      approved: open && state === "approved" ? last("approved") : null,
    };
  });
  return { period, rows };
}
