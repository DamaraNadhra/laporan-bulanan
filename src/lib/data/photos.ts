import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { kelompok, periods, reportPhotos, reports } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { assertAllowed, canEditReport, canReviewPhotos, canSeePhoto, type Viewer } from "@/lib/permissions";
import { judge, type PhotoCheck, type Reason, type Scores } from "@/lib/photos/check";
import { cleanPhoto } from "@/lib/photos/image";
import { MAX_CAPTION, MAX_PHOTO_BYTES, MAX_PHOTOS } from "@/lib/photos/limits";
import { isEditable } from "@/lib/report/state";
import type { ItemKey } from "@/lib/report/types";
import { deleteFile, openFile, saveFile } from "@/lib/storage";
import { monthLabel } from "@/lib/time";
import { changeReportPart, getReport, type ReportRef } from "./reports";

type PhotoRow = typeof reportPhotos.$inferSelect;

export interface PhotoView {
  id: number;
  /** `held`: admin has to look first. `checking` lasts seconds. */
  state: "approved" | "held" | "checking";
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

function toView(viewer: Viewer, row: PhotoRow, report: { kelompokId: number; status: "draft" | "submitted" | "returned" | "approved" }): PhotoView {
  if (row.moderation === "rejected") throw new Error("A rejected photo is never shown");
  return {
    id: row.id,
    state: STATE[row.moderation],
    name: row.originalName,
    caption: row.caption,
    item: row.item,
    width: row.width ?? 4,
    height: row.height ?? 3,
    visible: canSeePhoto(viewer, { ...report, moderation: row.moderation, uploadedBy: row.uploadedBy }),
  };
}

const full = () => new RuleError("too_many", `Paling banyak ${MAX_PHOTOS} foto per laporan. Hapus salah satu dulu.`);

/** A report's photos in order. Empty for someone who may only see the status. Desa does not hear about photos still held. */
export async function listPhotos(db: Db, viewer: Viewer, ref: ReportRef, now = new Date()): Promise<PhotoView[]> {
  const report = await getReport(db, viewer, ref, now);
  if (report.id === null || !report.figures) return [];
  const rows = await db
    .select()
    .from(reportPhotos)
    .where(and(eq(reportPhotos.reportId, report.id), viewer.level === "desa" ? eq(reportPhotos.moderation, "approved") : ne(reportPhotos.moderation, "rejected")))
    .orderBy(asc(reportPhotos.position), asc(reportPhotos.id));
  return rows.map((row) => toView(viewer, row, { kelompokId: ref.kelompokId, status: report.status }));
}

/** Cleans, stores and checks one photo. Only while the report can be edited, by those who fill it in. */
export async function addPhoto(
  db: Db,
  viewer: Viewer,
  ref: ReportRef,
  file: { bytes: Uint8Array; name: string },
  { now = new Date(), check }: { now?: Date; check?: PhotoCheck } = {},
): Promise<UploadResult> {
  const report = await getReport(db, viewer, ref, now);
  assertAllowed(canEditReport(viewer, ref.kelompokId));
  if (!isEditable(report.state)) throw new RuleError("not_editable", "Laporan sedang tidak bisa diubah.");
  if (file.bytes.byteLength > MAX_PHOTO_BYTES) throw new RuleError("too_large", "Foto lebih dari 10 MB. Pilih foto yang lebih kecil.");
  if (report.id !== null && (await countPhotos(db, report.id)) >= MAX_PHOTOS) throw full();

  const photo = await cleanPhoto(file.bytes).catch((error) => {
    console.error("A photo could not be read:", String(error));
    throw new RuleError("unreadable", "File ini tidak bisa dibaca sebagai foto. Pakai JPG, PNG, atau HEIC.");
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
  const [checked] = await db
    .update(reportPhotos)
    .set({ moderation: moderation[result], moderationReason: reason, moderationDetail: { scores }, moderatedAt: new Date() })
    .where(and(eq(reportPhotos.id, row.id), eq(reportPhotos.moderation, "pending")))
    .returning();
  if (result === "rejected" && reason && reason !== "unavailable") {
    await deleteFiles(key);
    return { photo: null, rejected: reason };
  }
  return { photo: toView(viewer, checked ?? row, { kelompokId: ref.kelompokId, status: report.status }), rejected: null };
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
  if (text.length > MAX_CAPTION) throw new RuleError("caption_long", `Keterangan paling panjang ${MAX_CAPTION} huruf.`);
  await changeReportPart(
    db,
    viewer,
    ref,
    async (tx, reportId) => {
      const changed = await tx.update(reportPhotos).set({ caption: text || null, item }).where(inReport(reportId, id)).returning({ id: reportPhotos.id });
      if (!changed.length) throw new NotFoundError("Foto tidak ditemukan.");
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
      if (!gone) throw new NotFoundError("Foto tidak ditemukan.");
      return gone.key;
    },
    now,
  );
  await deleteFiles(key);
}

/** The picture itself. Every request asks again whether this person may see it now. */
export async function openPhoto(db: Db, viewer: Viewer, id: number, size: "full" | "small") {
  const [row] = await db
    .select({ photo: reportPhotos, kelompokId: reports.kelompokId, status: reports.status })
    .from(reportPhotos)
    .innerJoin(reports, eq(reports.id, reportPhotos.reportId))
    .where(eq(reportPhotos.id, id));
  const allowed = row && canSeePhoto(viewer, { ...row.photo, kelompokId: row.kelompokId, status: row.status });
  const file = allowed ? await openFile(size === "small" ? smallKey(row.photo.storageKey) : row.photo.storageKey) : null;
  if (!file) throw new NotFoundError("Foto tidak ditemukan.");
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
}

/** For admin: photos that wait for a decision, those that passed by themselves, or those refused by the check. Newest first, waiting ones oldest first. */
export async function listPhotosForReview(db: Db, viewer: Viewer, which: "held" | "approved" | "rejected", limit = 60): Promise<ReviewPhoto[]> {
  assertAllowed(canReviewPhotos(viewer));
  const rows = await db
    .select({ photo: reportPhotos, kelompok, period: periods })
    .from(reportPhotos)
    .innerJoin(reports, eq(reports.id, reportPhotos.reportId))
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .where(eq(reportPhotos.moderation, which === "held" ? "failed" : which))
    .orderBy(which === "held" ? asc(reportPhotos.id) : desc(reportPhotos.id))
    .limit(limit);
  return rows.map(({ photo, kelompok: k, period }) => ({
    id: photo.id,
    name: photo.originalName,
    kelompok: { name: k.name, slug: k.slug, timezone: k.timezone },
    month: { year: period.year, month: period.month, label: monthLabel(period) },
    reason: photo.moderationReason as Reason | null,
    scores: (photo.moderationDetail as { scores?: Scores | null } | null)?.scores ?? null,
    uploadedAt: photo.createdAt,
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
 */
export async function reviewPhoto(db: Db, viewer: Viewer, id: number, accept: boolean, now = new Date()) {
  assertAllowed(canReviewPhotos(viewer));
  const row = await db.transaction(async (tx) => {
    const [changed] = await tx
      .update(reportPhotos)
      .set({
        moderation: accept ? "approved" : "rejected",
        moderatedAt: now,
        moderationDetail: sql`coalesce(${reportPhotos.moderationDetail}, '{}'::jsonb) || jsonb_build_object('decidedBy', ${viewer.id}::int)`,
      })
      .where(and(eq(reportPhotos.id, id), inArray(reportPhotos.moderation, accept ? ["failed"] : ["failed", "approved"])))
      .returning();
    if (!changed) throw new RuleError("decided", "Foto ini sudah diputuskan atau sudah dihapus.");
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
