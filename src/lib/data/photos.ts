import { both } from "@/lib/language";
import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { kelompok, periods, reportPhotos, reports, type ReportRow } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { assertAllowed, canEditReport, canReviewPhotos, canSeePhoto, type Viewer } from "@/lib/permissions";
import { judge, type PhotoCheck, type Reason, type Scores } from "@/lib/photos/check";
import { cleanPhoto } from "@/lib/photos/image";
import { MAX_CAPTION, MAX_PHOTO_BYTES, MAX_PHOTOS } from "@/lib/photos/limits";
import { isEditable } from "@/lib/report/state";
import type { ItemKey } from "@/lib/report/types";
import { assertUnlocked } from "@/lib/settings";
import { deleteFile, openFile, saveFile } from "@/lib/storage";
import { monthLabel } from "@/lib/time";
import { changeReportPart, getReport, type ReportRef } from "./reports";

type PhotoRow = typeof reportPhotos.$inferSelect;

export interface PhotoView {
  id: number;
  /** `held`: admin has to look first. `checking` lasts seconds. `late`: passed after the KI approved, so not in the report yet. */
  state: "approved" | "held" | "checking" | "late";
  name: string;
  caption: string | null;
  /** The item of the report it belongs to, or null for the report as a whole. */
  item: ItemKey | null;
  width: number;
  height: number;
  /** Whether this person may open the picture itself. */
  visible: boolean;
}

/** What happened to an upload. A rejected photo is not kept. */
export type UploadResult = { photo: PhotoView; rejected: null } | { photo: null; rejected: Exclude<Reason, "unavailable"> };

const STATE = { approved: "approved", failed: "held", pending: "checking" } as const;
/** A check that takes longer than this was cut off by a restart. */
const STUCK_MS = 5 * 60_000;

const smallKey = (key: string) => key.replace(/\.jpg$/, "-kecil.jpg");

async function deleteFiles(key: string) {
  await deleteFile(key);
  await deleteFile(smallKey(key));
}

type ReportNow = Pick<ReportRow, "kelompokId" | "status" | "approvedAt"> & { desaId: number };

/** The KI approved the report before this photo passed. It joins the report when the KI approves again. */
const afterApproval = (photo: Pick<PhotoRow, "moderatedAt">, report: Pick<ReportNow, "status" | "approvedAt">) =>
  report.status === "approved" && report.approvedAt !== null && photo.moderatedAt !== null && photo.moderatedAt > report.approvedAt;

function toView(viewer: Viewer, row: PhotoRow, report: ReportNow): PhotoView {
  if (row.moderation === "rejected") throw new Error("A rejected photo is never shown");
  const late = afterApproval(row, report);
  return {
    id: row.id,
    state: late && row.moderation === "approved" ? "late" : STATE[row.moderation],
    name: row.originalName,
    caption: row.caption,
    item: row.item,
    width: row.width ?? 4,
    height: row.height ?? 3,
    visible: canSeePhoto(viewer, { ...report, moderation: row.moderation, uploadedBy: row.uploadedBy, afterApproval: late }),
  };
}

const full = () => new RuleError("too_many", both(`Paling banyak ${MAX_PHOTOS} foto per laporan. Hapus salah satu dulu.`, `At most ${MAX_PHOTOS} photos per report. Delete one first.`));

/** A report's photos in order. Empty for someone who may only see the status. Desa does not hear about photos that are not in the report. */
export async function listPhotos(db: Db, viewer: Viewer, ref: ReportRef, now = new Date()): Promise<PhotoView[]> {
  const report = await getReport(db, viewer, ref, now);
  if (report.id === null || !report.figures) return [];
  const rows = await db
    .select()
    .from(reportPhotos)
    .where(and(eq(reportPhotos.reportId, report.id), viewer.level === "desa" ? eq(reportPhotos.moderation, "approved") : ne(reportPhotos.moderation, "rejected")))
    .orderBy(asc(reportPhotos.position), asc(reportPhotos.id));
  const photos = rows.map((row) => toView(viewer, row, { ...report, kelompokId: ref.kelompokId, desaId: report.kelompok.desaId }));
  return viewer.level === "desa" ? photos.filter((p) => p.state === "approved") : photos;
}

/** Cleans, stores and checks one photo. Only while the report can be edited, by those who fill it in. */
export async function addPhoto(
  db: Db,
  viewer: Viewer,
  ref: ReportRef,
  file: { bytes: Uint8Array; name: string },
  { now: at, check }: { now?: Date; check?: PhotoCheck } = {},
): Promise<UploadResult> {
  const now = at ?? new Date();
  const report = await getReport(db, viewer, ref, now);
  assertAllowed(canEditReport(viewer, ref.kelompokId));
  await assertUnlocked(db, viewer);
  if (!isEditable(report.state)) throw new RuleError("not_editable", both("Laporan sedang tidak bisa diubah.", "The report cannot be changed right now."));
  if (file.bytes.byteLength > MAX_PHOTO_BYTES) throw new RuleError("too_large", both("Foto lebih dari 10 MB. Pilih foto yang lebih kecil.", "The photo is over 10 MB. Choose a smaller one."));
  if (report.id !== null && (await countPhotos(db, report.id)) >= MAX_PHOTOS) throw full();

  const photo = await cleanPhoto(file.bytes).catch((error) => {
    console.error("A photo could not be read:", String(error));
    throw new RuleError("unreadable", both("File ini tidak bisa dibaca sebagai foto. Pakai JPG, PNG, atau HEIC.", "This file cannot be read as a photo. Use JPG, PNG or HEIC."));
  });
  const key = `foto/${randomUUID()}.jpg`;
  await saveFile(key, photo.full);
  await saveFile(smallKey(key), photo.small);

  let row: PhotoRow;
  try {
    row = await changeReportPart(
      db,
      viewer,
      ref,
      async (tx, reportId) => {
        if ((await countPhotos(tx, reportId)) >= MAX_PHOTOS) throw full();
        const [last] = await tx
          .select({ position: sql<number>`coalesce(max(${reportPhotos.position}), 0)`.mapWith(Number) })
          .from(reportPhotos)
          .where(eq(reportPhotos.reportId, reportId));
        const [added] = await tx
          .insert(reportPhotos)
          .values({
            reportId,
            storageKey: key,
            originalName: file.name.trim().slice(0, 200) || "foto",
            contentType: "image/jpeg",
            sizeBytes: photo.full.byteLength,
            width: photo.width,
            height: photo.height,
            position: (last?.position ?? 0) + 1,
            uploadedBy: viewer.id,
            createdAt: now,
          })
          .returning();
        if (!added) throw new Error("The photo could not be stored");
        return added;
      },
      now,
    );
  } catch (error) {
    await deleteFiles(key);
    throw error;
  }

  const { result, reason, scores } = await judge(photo.full, check);
  const moderation = { approved: "approved", held: "failed", rejected: "rejected" } as const;
  // Only from `pending`: the photo may have been removed, or handed to admin, while the check ran.
  const checked = await db.transaction(async (tx) => {
    // The report first, as an approval does, so the two never overlap.
    await tx.select({ id: reports.id }).from(reports).where(eq(reports.id, row.reportId)).for("update");
    const [changed] = await tx
      .update(reportPhotos)
      .set({ moderation: moderation[result], moderationReason: reason, moderationDetail: { scores }, moderatedAt: at ?? new Date() })
      .where(and(eq(reportPhotos.id, row.id), eq(reportPhotos.moderation, "pending")))
      .returning();
    // A KI who has the report open has not seen this photo yet.
    await tx
      .update(reports)
      .set({ revision: sql`${reports.revision} + 1` })
      .where(and(eq(reports.id, row.reportId), eq(reports.status, "submitted")));
    return changed;
  });
  if (result === "rejected" && reason && reason !== "unavailable") {
    await deleteFiles(key);
    return { photo: null, rejected: reason };
  }
  return { photo: toView(viewer, checked ?? row, { ...report, kelompokId: ref.kelompokId, desaId: report.kelompok.desaId }), rejected: null };
}

async function countPhotos(db: Db, reportId: number) {
  const [row] = await db
    .select({ total: count() })
    .from(reportPhotos)
    .where(and(eq(reportPhotos.reportId, reportId), ne(reportPhotos.moderation, "rejected")));
  return row?.total ?? 0;
}

const inReport = (reportId: number, id: number) =>
  and(eq(reportPhotos.id, id), eq(reportPhotos.reportId, reportId), ne(reportPhotos.moderation, "rejected"));

/** What the photo shows, and which item of the report it belongs to. */
export async function describePhoto(
  db: Db,
  viewer: Viewer,
  ref: ReportRef,
  id: number,
  { caption, item }: { caption: string; item: ItemKey | null },
  now = new Date(),
) {
  const text = caption.trim().replace(/\s+/g, " ");
  if (text.length > MAX_CAPTION) throw new RuleError("caption_long", both(`Keterangan paling panjang ${MAX_CAPTION} huruf.`, `A caption can be ${MAX_CAPTION} letters at most.`));
  await changeReportPart(
    db,
    viewer,
    ref,
    async (tx, reportId) => {
      const changed = await tx.update(reportPhotos).set({ caption: text || null, item }).where(inReport(reportId, id)).returning({ id: reportPhotos.id });
      if (!changed.length) throw new NotFoundError(both("Foto tidak ditemukan.", "Photo not found."));
    },
    now,
  );
}

export async function removePhoto(db: Db, viewer: Viewer, ref: ReportRef, id: number, now = new Date()) {
  const key = await changeReportPart(
    db,
    viewer,
    ref,
    async (tx, reportId) => {
      const [gone] = await tx.delete(reportPhotos).where(inReport(reportId, id)).returning({ key: reportPhotos.storageKey });
      if (!gone) throw new NotFoundError(both("Foto tidak ditemukan.", "Photo not found."));
      return gone.key;
    },
    now,
  );
  await deleteFiles(key);
}

/** The picture itself. Every request asks again whether this person may see it now. */
export async function openPhoto(db: Db, viewer: Viewer, id: number, size: "full" | "small") {
  const [row] = await db
    .select({ photo: reportPhotos, report: { kelompokId: reports.kelompokId, desaId: kelompok.desaId, status: reports.status, approvedAt: reports.approvedAt } })
    .from(reportPhotos)
    .innerJoin(reports, eq(reports.id, reportPhotos.reportId))
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .where(eq(reportPhotos.id, id));
  const allowed = row && canSeePhoto(viewer, { ...row.photo, ...row.report, afterApproval: afterApproval(row.photo, row.report) });
  const file = allowed ? await openFile(size === "small" ? smallKey(row.photo.storageKey) : row.photo.storageKey) : null;
  if (!file) throw new NotFoundError(both("Foto tidak ditemukan.", "Photo not found."));
  return file;
}

export interface ReviewPhoto {
  id: number;
  name: string;
  kelompok: { name: string; slug: string; timezone: string };
  month: { year: number; month: number; label: string };
  reason: Reason | null;
  scores: Scores | null;
  uploadedAt: Date;
  /** The KI already approved the report without it. */
  waitsForKi: boolean;
}

/** For admin: photos that wait for a decision, those that passed by themselves, or those refused by the check. Newest first, waiting ones oldest first. */
export async function listPhotosForReview(db: Db, viewer: Viewer, which: "held" | "approved" | "rejected", limit = 60): Promise<ReviewPhoto[]> {
  assertAllowed(canReviewPhotos(viewer));
  const rows = await db
    .select({ photo: reportPhotos, report: reports, kelompok, period: periods })
    .from(reportPhotos)
    .innerJoin(reports, eq(reports.id, reportPhotos.reportId))
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .where(eq(reportPhotos.moderation, which === "held" ? "failed" : which))
    .orderBy(which === "held" ? asc(reportPhotos.id) : desc(reportPhotos.id))
    .limit(limit);
  return rows.map(({ photo, report, kelompok: k, period }) => ({
    id: photo.id,
    name: photo.originalName,
    kelompok: { name: k.name, slug: k.slug, timezone: k.timezone },
    month: { year: period.year, month: period.month, label: monthLabel(period) },
    reason: photo.moderationReason as Reason | null,
    scores: (photo.moderationDetail as { scores?: Scores | null } | null)?.scores ?? null,
    uploadedAt: photo.createdAt,
    waitsForKi: report.status === "approved" && (photo.moderation === "failed" || (photo.moderation === "approved" && afterApproval(photo, report))),
  }));
}

/** For admin's home: how many photos wait. */
export async function countHeldPhotos(db: Db, viewer: Viewer) {
  assertAllowed(canReviewPhotos(viewer));
  const [row] = await db.select({ total: count() }).from(reportPhotos).where(eq(reportPhotos.moderation, "failed"));
  return row?.total ?? 0;
}

/**
 * Admin lets a held photo through, or refuses it. A photo that passed by itself can still be refused.
 * The report's revision goes up, so a KI who is looking at the report right now sees the new photo before approving.
 * In a report the KI has already approved, it stays out until the KI approves again: see `afterApproval`.
 */
export async function reviewPhoto(db: Db, viewer: Viewer, id: number, accept: boolean, now?: Date) {
  assertAllowed(canReviewPhotos(viewer));
  const row = await db.transaction(async (tx) => {
    // The report first, as an approval does. The time is read after that, so it is right about which came first.
    await tx
      .select({ id: reports.id })
      .from(reports)
      .where(inArray(reports.id, tx.select({ id: reportPhotos.reportId }).from(reportPhotos).where(eq(reportPhotos.id, id))))
      .for("update");
    const [changed] = await tx
      .update(reportPhotos)
      .set({
        moderation: accept ? "approved" : "rejected",
        moderatedAt: now ?? new Date(),
        moderationDetail: sql`coalesce(${reportPhotos.moderationDetail}, '{}'::jsonb) || jsonb_build_object('decidedBy', ${viewer.id}::int)`,
      })
      .where(and(eq(reportPhotos.id, id), inArray(reportPhotos.moderation, accept ? ["failed"] : ["failed", "approved"])))
      .returning();
    if (!changed) throw new RuleError("decided", both("Foto ini sudah diputuskan atau sudah dihapus.", "This photo has already been decided on or deleted."));
    await tx.update(reports).set({ revision: sql`${reports.revision} + 1` }).where(eq(reports.id, changed.reportId));
    return changed;
  });
  if (!accept) await deleteFiles(row.storageKey);
}

/** A photo whose check was cut off by a restart goes to admin, like any check that could not run. */
export async function recoverPhotos(db: Db, now = new Date()) {
  await db
    .update(reportPhotos)
    .set({ moderation: "failed", moderationReason: "unavailable", moderatedAt: now })
    .where(and(eq(reportPhotos.moderation, "pending"), lt(reportPhotos.createdAt, new Date(now.getTime() - STUCK_MS))));
}
