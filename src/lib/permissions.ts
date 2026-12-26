import { eq, sql, type AnyColumn, type SQL } from "drizzle-orm";
import type { NotulenVisibility, ReportStatus, UserLevel, UserRole } from "@/lib/db/schema";
import type { ReportAction } from "@/lib/report/state";
import { ForbiddenError, NotFoundError } from "@/lib/errors";

/**
 * Every rule about who may see or do what. Server code asks here and nowhere else.
 * Whether something is possible right now (locked, incomplete, closed) is lib/report/state.ts.
 */
export interface Viewer {
  id: number;
  username: string;
  name: string;
  level: UserLevel;
  /** Null for admin. */
  role: UserRole | null;
  /** Set only for level `kelompok`. */
  kelompokId: number | null;
  mustChangePassword: boolean;
}

const ownKelompok = (v: Viewer, kelompokId: number) => v.level === "kelompok" && v.kelompokId === kelompokId;

/** Progress and status of a kelompok. Desa and admin see all, others only their own. */
export function canViewKelompok(v: Viewer, kelompokId: number) {
  return v.level === "desa" || v.level === "admin" || ownKelompok(v, kelompokId);
}

/** Figures, bullets, remarks and photos. Desa sees them only while the report is approved. */
export function canSeeFigures(v: Viewer, report: { kelompokId: number; status: ReportStatus }) {
  return v.level === "admin" || ownKelompok(v, report.kelompokId) || (v.level === "desa" && report.status === "approved");
}

/** Filling in: penerobos, KU and other pengurus of the same kelompok. The KI does not edit. */
export function canEditReport(v: Viewer, kelompokId: number) {
  return ownKelompok(v, kelompokId) && v.role !== "ki";
}

export function canDoReportAction(v: Viewer, action: ReportAction["type"], kelompokId: number) {
  switch (action) {
    case "submit":
    case "pull_back":
      return ownKelompok(v, kelompokId) && v.role === "penerobos";
    case "approve":
    case "return":
      return ownKelompok(v, kelompokId) && v.role === "ki";
    case "reopen":
      return v.level === "admin";
  }
}

/**
 * One photo. Only photos that passed the check are for others, and then for whoever may see the figures.
 * Until then admin sees it, and the person who uploaded it.
 */
export function canSeePhoto(
  v: Viewer,
  photo: { kelompokId: number; status: ReportStatus; moderation: "pending" | "approved" | "rejected" | "failed"; uploadedBy: number; afterApproval: boolean },
) {
  if (photo.moderation === "rejected") return false;
  // It passed after the KI approved, so the KI has not seen it and it is not part of the approved report.
  if (photo.afterApproval && v.level === "desa") return false;
  if (photo.moderation === "approved") return canSeeFigures(v, photo);
  return v.level === "admin" || (ownKelompok(v, photo.kelompokId) && v.id === photo.uploadedBy);
}

/** Deciding about photos the check was unsure of. */
export function canReviewPhotos(v: Viewer) {
  return v.level === "admin";
}

/** Linking the WhatsApp number, the message log with phone numbers, and test messages. */
export function canManageWhatsApp(v: Viewer) {
  return v.level === "admin";
}

/** The status board and combined desa report. */
export function canViewDesa(v: Viewer) {
  return v.level === "desa" || v.level === "admin";
}

/** Deadlines, and closing a month. */
export function canManagePeriods(v: Viewer) {
  return v.level === "admin";
}

/** Creating accounts, resetting passwords, and seeing phone numbers. */
export function canManageAccounts(v: Viewer) {
  return v.level === "admin";
}

export function canManageSettings(v: Viewer) {
  return v.level === "admin";
}

export function canViewNotulen(v: Viewer, visibility: NotulenVisibility) {
  return visibility === "all" || v.level !== "kelompok";
}

export function canUploadNotulen(v: Viewer) {
  return v.level !== "kelompok";
}

/** Desa removes its own uploads, admin any. */
export function canDeleteNotulen(v: Viewer, uploadedBy: number) {
  return v.level === "admin" || (canUploadNotulen(v) && v.id === uploadedBy);
}

/** Adding, changing, ordering, hiding and deleting questions and answers. Everyone signed in reads them. */
export function canManageFaq(v: Viewer) {
  return v.level === "admin";
}

/** The history of everything done in the app, with names. */
export function canViewHistory(v: Viewer) {
  return v.level === "admin";
}

/** Throws ForbiddenError unless `allowed`. */
export function assertAllowed(allowed: boolean): asserts allowed {
  if (!allowed) throw new ForbiddenError("Akun ini tidak boleh melakukan itu.");
}

/** Throws NotFoundError for another kelompok, so its data looks the same as data that does not exist. */
export function assertCanViewKelompok(v: Viewer, kelompokId: number) {
  if (!canViewKelompok(v, kelompokId)) throw new NotFoundError("Tidak ditemukan.");
}

/** For the `where` of any list with a kelompok column. Add it to every such query. */
export function kelompokScope(v: Viewer, column: AnyColumn): SQL | undefined {
  if (v.level === "desa" || v.level === "admin") return undefined;
  return v.kelompokId === null ? sql`false` : eq(column, v.kelompokId);
}

/** For the `where` of notulen lists. */
export function notulenScope(v: Viewer, column: AnyColumn): SQL | undefined {
  return v.level === "kelompok" ? eq(column, "all") : undefined;
}
