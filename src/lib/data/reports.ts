import { and, asc, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import {
  reportBullets,
  reportEvents,
  reports,
  users,
  type Kelompok,
  type ReportEvent,
  type ReportRow,
  type ReportStatus,
  type UserRole,
} from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { ForbiddenError, RuleError } from "@/lib/errors";
import { NO_POINTS, REFUSED_TEXT } from "@/lib/labels";
import { both } from "@/lib/language";
import {
  assertAllowed,
  canDoReportAction,
  canEditReport,
  canSeeFigures,
  decidesNow,
  kelompokScope,
  type Viewer,
} from "@/lib/permissions";
import { mergeEdit, type Bases, type Edit, type Field } from "@/lib/report/edit";
import { progress, type Progress } from "@/lib/report/progress";
import { isEditable, isLate, reportState, transition, type ReportAction, type ReportState, type ReportTimes } from "@/lib/report/state";
import { BULLET_SECTIONS, emptyFigures, EXTRA_ITEM, MAX_BULLET_LENGTH, MAX_BULLETS, type ReportFigures } from "@/lib/report/types";
import { assertUnlocked, getSettings } from "@/lib/settings";
import { addMonths, compareMonths, parseMonthKey, type Month } from "@/lib/time";
import { queueReportNotice } from "@/lib/whatsapp/notices";
import { getKelompok, listKelompok } from "./kelompok";
import { getPeriod, listPeriods, type PeriodInfo } from "./periods";
import { removeSignature, storeSignature } from "./signatures";
import { approvalLine } from "./wakil";

/** A report is named by its kelompok and month. It exists even before anyone has typed anything. */
export interface ReportRef {
  kelompokId: number;
  month: Month;
}

export interface ReportView {
  /** Null until something is saved. */
  id: number | null;
  kelompok: Pick<Kelompok, "id" | "desaId" | "slug" | "name" | "timezone">;
  period: PeriodInfo;
  status: ReportStatus;
  state: ReportState;
  /** Never sent before the deadline, which has passed. */
  late: boolean;
  /** Send this back with "approve" and "return". */
  revision: number;
  progress: Progress;
  /** Null when this person may only see the status: desa, before the KI approves. */
  figures: ReportFigures | null;
  /** The KI's note while a report is returned. Only for the kelompok itself and admin. */
  returnNote: string | null;
  submittedAt: Date | null;
  /** The Wakil KI who has it now, by account. Null while it is with the KI, and for desa. */
  passedTo: number | null;
  approvedAt: Date | null;
  approvedBy: number | null;
}

const NEW_REPORT: ReportTimes = {
  status: "draft",
  revision: 1,
  submittedAt: null,
  approvedAt: null,
  openedAt: null,
  reopenedAt: null,
};

type BulletRow = Pick<typeof reportBullets.$inferSelect, "section" | "body">;

function toFigures(row: ReportRow | undefined, bullets: BulletRow[]): ReportFigures {
  if (!row) return emptyFigures();
  const points = (section: BulletRow["section"]) => bullets.filter((b) => b.section === section).map((b) => b.body);
  return {
    totalJamaah: row.totalJamaah,
    hadirPct: row.hadirPct,
    terlambatPct: row.terlambatPct,
    izinPct: row.izinPct,
    tanpaKeteranganPct: row.tanpaKeteranganPct,
    absensiRemarks: row.absensiRemarks,
    wajibInfaq: row.wajibInfaq,
    infaqPct: row.infaqPct,
    infaqRemarks: row.infaqRemarks,
    dewasaLaki: row.dewasaLaki,
    dewasaWanita: row.dewasaWanita,
    generus: row.generus,
    balita: row.balita,
    sensusRemarks: row.sensusRemarks,
    pembangunan: { none: row.pembangunanNone, points: points("pembangunan") },
    kendala: { none: row.kendalaNone, points: points("kendala") },
    usulan: { none: row.usulanNone, points: points("usulan") },
    lainnya: { none: false, points: points("lainnya") },
  };
}

function toView(
  viewer: Viewer,
  k: Kelompok,
  period: PeriodInfo,
  row: ReportRow | undefined,
  bullets: BulletRow[],
  now: Date,
): ReportView {
  const r = row ?? NEW_REPORT;
  const figures = toFigures(row, bullets);
  const visible = canSeeFigures(viewer, { kelompokId: k.id, desaId: k.desaId, status: r.status });
  return {
    id: row?.id ?? null,
    kelompok: { id: k.id, desaId: k.desaId, slug: k.slug, name: k.name, timezone: k.timezone },
    period,
    status: r.status,
    state: reportState(r, period, now),
    late: isLate(r, period, now),
    revision: r.revision,
    progress: progress(figures),
    figures: visible ? figures : null,
    returnNote: visible && row?.status === "returned" ? row.returnNote : null,
    submittedAt: r.submittedAt,
    passedTo: row?.status === "submitted" && viewer.level !== "desa" ? row.passedTo : null,
    approvedAt: r.approvedAt,
    approvedBy: row?.approvedBy ?? null,
  };
}

const bulletsOf = (db: Db, reportIds: number[]) =>
  db
    .select()
    .from(reportBullets)
    .where(inArray(reportBullets.reportId, reportIds))
    .orderBy(asc(reportBullets.position));

/** One report. Throws NotFoundError for another kelompok or an unknown month. */
export async function getReport(db: Db, viewer: Viewer, ref: ReportRef, now = new Date()): Promise<ReportView> {
  const k = await getKelompok(db, viewer, { id: ref.kelompokId });
  const period = await getPeriod(db, ref.month, now);
  const [row] = await db
    .select()
    .from(reports)
    .where(and(eq(reports.kelompokId, k.id), eq(reports.periodId, period.id)));
  return toView(viewer, k, period, row, row ? await bulletsOf(db, [row.id]) : [], now);
}

/** Every report of a month this person may see, one per active kelompok, in display order. */
export async function listReports(db: Db, viewer: Viewer, month: Month, now = new Date()): Promise<ReportView[]> {
  const period = await getPeriod(db, month, now);
  const all = await listKelompok(db, viewer);
  const rows = await db.select().from(reports).where(eq(reports.periodId, period.id));
  const visible = rows.filter((r) => all.some((k) => k.id === r.kelompokId));
  const bullets = visible.length ? await bulletsOf(db, visible.map((r) => r.id)) : [];
  return all.map((k) => {
    const row = visible.find((r) => r.kelompokId === k.id);
    return toView(viewer, k, period, row, bullets.filter((b) => b.reportId === row?.id), now);
  });
}

/** One kelompok's report of every month so far, oldest first. For the month choice and what waits for the KI. */
export async function listKelompokReports(db: Db, viewer: Viewer, kelompokId: number, now = new Date()): Promise<ReportView[]> {
  const k = await getKelompok(db, viewer, { id: kelompokId });
  const rows = await db.select().from(reports).where(eq(reports.kelompokId, k.id));
  const bullets = rows.length ? await bulletsOf(db, rows.map((r) => r.id)) : [];
  return (await listPeriods(db, now)).map((period) => {
    const row = rows.find((r) => r.periodId === period.id);
    return toView(viewer, k, period, row, bullets.filter((b) => b.reportId === row?.id), now);
  });
}

/** How every report of every month so far stands, newest month first, for the kelompok this person may see. It reads no figures. */
export async function listReportStates(db: Db, viewer: Viewer, now = new Date()) {
  const [all, months, rows] = await Promise.all([
    listKelompok(db, viewer),
    listPeriods(db, now),
    db
      .select({
        id: reports.id,
        kelompokId: reports.kelompokId,
        periodId: reports.periodId,
        status: reports.status,
        revision: reports.revision,
        submittedAt: reports.submittedAt,
        approvedAt: reports.approvedAt,
        openedAt: reports.openedAt,
        reopenedAt: reports.reopenedAt,
        passedTo: reports.passedTo,
      })
      .from(reports)
      .where(kelompokScope(viewer, reports.kelompokId)),
  ]);
  const known = new Map(rows.map((r) => [`${r.kelompokId}-${r.periodId}`, r]));
  return months.toReversed().flatMap((period) =>
    all.map((k) => {
      const row = known.get(`${k.id}-${period.id}`);
      const state = reportState(row ?? NEW_REPORT, period, now);
      return { id: row?.id ?? null, kelompok: k, period, state, passedTo: state === "submitted" && viewer.level !== "desa" ? (row?.passedTo ?? null) : null };
    }),
  );
}

/** The same kelompok's report `back` months earlier, for "v bulan lalu" (1) and "v tahun lalu" (12). Null before the first month. */
export async function getEarlierReport(db: Db, viewer: Viewer, ref: ReportRef, back = 1, now = new Date()) {
  const month = addMonths(ref.month, -back);
  const first = parseMonthKey((await getSettings(db)).firstMonth);
  if (first && compareMonths(month, first) < 0) return null;
  return getReport(db, viewer, { ...ref, month }, now);
}

const count = z.number().int().min(0).max(999_999).nullable();
const percent = z.number().min(0).max(100).multipleOf(0.1).nullable();
const remarks = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .transform((s) => s || null);
const bulletItem = z
  .object({
    none: z.boolean(),
    points: z
      .array(z.string().trim().max(MAX_BULLET_LENGTH))
      .transform((points) => points.filter(Boolean))
      .pipe(z.array(z.string()).max(MAX_BULLETS)),
  })
  .refine((b) => !b.none || b.points.length === 0, `Pilih "${NO_POINTS.id}" atau isi poinnya, jangan dua-duanya.`);

/** Any part of a report, so each item can be saved on its own. */
export const reportPatch = z
  .strictObject({
    totalJamaah: count,
    hadirPct: percent,
    terlambatPct: percent,
    izinPct: percent,
    tanpaKeteranganPct: percent,
    absensiRemarks: remarks,
    wajibInfaq: count,
    infaqPct: percent,
    infaqRemarks: remarks,
    dewasaLaki: count,
    dewasaWanita: count,
    generus: count,
    balita: count,
    sensusRemarks: remarks,
    pembangunan: bulletItem,
    kendala: bulletItem,
    usulan: bulletItem,
    lainnya: bulletItem.refine((b) => !b.none, "Kosongkan saja kalau tidak ada."),
  })
  .partial();
export type ReportPatch = z.input<typeof reportPatch>;

/** The report's row, created if needed and locked until the transaction ends. */
async function lockRow(tx: Db, kelompokId: number, periodId: number): Promise<ReportRow> {
  await tx.insert(reports).values({ kelompokId, periodId }).onConflictDoNothing();
  const [row] = await tx
    .select()
    .from(reports)
    .where(and(eq(reports.kelompokId, kelompokId), eq(reports.periodId, periodId)))
    .for("update");
  if (!row) throw new Error("Report could not be created");
  return row;
}

const NOT_PASSED = both("Laporan ini tidak sedang diteruskan ke Anda. Penerobos bisa meneruskannya kalau KI berhalangan.", "This report has not been passed to you. A penerobos can pass it on when the KI is not available.");

const refuse = (reason: keyof typeof REFUSED_TEXT) => new RuleError(reason, REFUSED_TEXT[reason]);

/** Saves some fields. Only while the report can be edited, and only by those who fill in this kelompok's report. */
export async function saveReport(db: Db, viewer: Viewer, ref: ReportRef, patch: ReportPatch, now = new Date()) {
  const { report } = await writeReport(db, viewer, ref, patch, null, now);
  return report;
}

/**
 * Saves what someone typed without erasing what another person typed meanwhile. `bases` holds, for each field, the
 * values the editor knew about. Fields that hold something else are left alone and returned as `conflicts`.
 */
export async function editReport(db: Db, viewer: Viewer, ref: ReportRef, patch: ReportPatch, bases: Bases, now = new Date()) {
  return writeReport(db, viewer, ref, patch, bases, now);
}

async function writeReport(db: Db, viewer: Viewer, ref: ReportRef, patch: ReportPatch, bases: Bases | null, now: Date) {
  await getKelompok(db, viewer, { id: ref.kelompokId });
  assertAllowed(canEditReport(viewer, ref.kelompokId));
  const edit: Edit = reportPatch.parse(patch);
  const period = await getPeriod(db, ref.month, now);
  let conflicts: Field[] = [];

  if (Object.keys(edit).length) {
    conflicts = await db.transaction(async (tx) => {
      await assertUnlocked(tx, viewer);
      const row = await lockRow(tx, ref.kelompokId, period.id);
      const state = reportState(row, period, now);
      if (!isEditable(state)) throw refuse(state === "closed" || state === "upcoming" ? state : "not_editable");

      const merged = bases
        ? mergeEdit(toFigures(row, await bulletsOf(tx, [row.id])), edit, bases)
        : { write: edit, conflicts: [] };
      const { pembangunan, kendala, usulan, lainnya, ...fields } = merged.write;
      const lists = { pembangunan, kendala, usulan, lainnya };
      if (!Object.keys(merged.write).length) return merged.conflicts;

      await tx
        .update(reports)
        .set({
          ...fields,
          ...(pembangunan && { pembangunanNone: pembangunan.none }),
          ...(kendala && { kendalaNone: kendala.none }),
          ...(usulan && { usulanNone: usulan.none }),
          revision: row.revision + 1,
          updatedBy: viewer.id,
          updatedAt: now,
        })
        .where(eq(reports.id, row.id));

      for (const section of [...BULLET_SECTIONS, EXTRA_ITEM] as const) {
        const list = lists[section];
        if (!list) continue;
        await tx.delete(reportBullets).where(and(eq(reportBullets.reportId, row.id), eq(reportBullets.section, section)));
        if (list.points.length) {
          await tx
            .insert(reportBullets)
            .values(list.points.map((body, i) => ({ reportId: row.id, section, position: i + 1, body })));
        }
      }
      return merged.conflicts;
    });
  }
  return { report: await getReport(db, viewer, ref, now), conflicts };
}

/**
 * Submit, pull back, pass on, approve, return or reopen, with the history row in the same transaction.
 * `also` runs in that transaction too, for example to queue a WhatsApp notice.
 */
export async function changeReport(
  db: Db,
  viewer: Viewer,
  ref: ReportRef,
  action: ReportAction,
  options: { now?: Date; also?: (tx: Db, event: ReportEvent) => Promise<void> } = {},
) {
  const now = options.now ?? new Date();
  await getKelompok(db, viewer, { id: ref.kelompokId });
  if (!canDoReportAction(viewer, action.type, ref.kelompokId)) {
    throw new ForbiddenError();
  }
  const period = await getPeriod(db, ref.month, now);

  await db.transaction(async (tx) => {
    await assertUnlocked(tx, viewer);
    const row = await lockRow(tx, ref.kelompokId, period.id);
    // The answer to the same approval got lost and it was sent again, or the button was pressed twice.
    if (action.type === "approve" && row.status === "approved" && row.approvedBy === viewer.id && row.revision === action.revision) return;
    // The same for passing it on: it must not go one further.
    if (action.type === "pass_on" && row.status === "submitted" && row.passedTo === action.to) return;
    if ((action.type === "approve" || action.type === "return") && !decidesNow(viewer, row)) throw new ForbiddenError(NOT_PASSED);
    const { complete } = progress(toFigures(row, await bulletsOf(tx, [row.id])));
    const nextWakil = action.type === "pass_on" ? (await approvalLine(tx, ref.kelompokId, row.passedTo)).next?.id : null;
    const next = transition(row, period, action, { now, complete, nextWakil });
    if (!next.ok) throw refuse(next.reason);

    await tx
      .update(reports)
      .set({
        ...next.set,
        status: next.status,
        ...(action.type === "submit" && { submittedBy: viewer.id }),
        ...(action.type === "approve" && { approvedBy: viewer.id }),
        ...(action.type === "reopen" && { reopenedBy: viewer.id }),
        updatedBy: viewer.id,
        updatedAt: now,
      })
      .where(eq(reports.id, row.id));
    if (action.type === "approve") {
      await storeSignature(tx, viewer, { reportId: row.id, revision: row.revision, approvedAt: now, signature: action.signature });
    }
    if (action.type === "reopen") await removeSignature(tx, row.id);
    const [event] = await tx
      .insert(reportEvents)
      .values({
        reportId: row.id,
        type: next.event,
        fromStatus: row.status,
        toStatus: next.status,
        revision: row.revision,
        actorId: viewer.id,
        toUserId: action.type === "pass_on" ? action.to : null,
        note: next.note,
        createdAt: now,
      })
      .returning();
    if (event) {
      await queueReportNotice(tx, event, { notify: !("notify" in action) || action.notify !== false });
      await options.also?.(tx, event);
    }
  });
  return getReport(db, viewer, ref, now);
}

/**
 * Changes a part of a report that lives in its own table, such as photos, under the same rules as `saveReport`.
 * The revision goes up, so the KI cannot approve a version without the change.
 */
export async function changeReportPart<T>(
  db: Db,
  viewer: Viewer,
  ref: ReportRef,
  work: (tx: Db, reportId: number) => Promise<T>,
  now = new Date(),
): Promise<T> {
  await getKelompok(db, viewer, { id: ref.kelompokId });
  assertAllowed(canEditReport(viewer, ref.kelompokId));
  const period = await getPeriod(db, ref.month, now);
  return db.transaction(async (tx) => {
    await assertUnlocked(tx, viewer);
    const row = await lockRow(tx, ref.kelompokId, period.id);
    const state = reportState(row, period, now);
    if (!isEditable(state)) throw refuse(state === "closed" || state === "upcoming" ? state : "not_editable");
    const result = await work(tx, row.id);
    await tx
      .update(reports)
      .set({ revision: row.revision + 1, updatedBy: viewer.id, updatedAt: now })
      .where(eq(reports.id, row.id));
    return result;
  });
}

/** Approval and unlock history with who did it, oldest first. Only for the kelompok itself and admin. */
export async function listReportEvents(
  db: Db,
  viewer: Viewer,
  ref: ReportRef,
  now = new Date(),
): Promise<(ReportEvent & { actorName: string; actorRole: UserRole | null; /** Who it was passed to. */ toName: string | null })[]> {
  await getKelompok(db, viewer, { id: ref.kelompokId });
  assertAllowed(viewer.level !== "desa");
  const report = await getReport(db, viewer, ref, now);
  if (report.id === null) return [];
  const receiver = alias(users, "receiver");
  const rows = await db
    .select({ event: reportEvents, actorName: users.name, actorRole: users.role, toName: receiver.name })
    .from(reportEvents)
    .innerJoin(users, eq(users.id, reportEvents.actorId))
    .leftJoin(receiver, eq(receiver.id, reportEvents.toUserId))
    .where(eq(reportEvents.reportId, report.id))
    .orderBy(asc(reportEvents.id));
  return rows.map(({ event, ...actor }) => ({ ...event, ...actor }));
}
