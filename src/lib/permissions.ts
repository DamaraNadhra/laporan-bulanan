import type { Lang } from "@/lib/language";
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
  /** The desa this account belongs to, for a kelompok account that of its kelompok. Null for admin. */
  desaId: number | null;
  mustChangePassword: boolean;
  /** Null until they choose. */
  language?: Lang | null;
}

/** What the rules need to know about a kelompok. */
export interface KelompokPlace {
  id: number;
  desaId: number;
}

/** The roles in a kelompok that approve or return its report. A Wakil KI only does so for a report passed to him: `decidesNow`. */
export const DECIDING_ROLES: UserRole[] = ["ki", "wakil_ki"];

/** Whether this person ever approves or returns the reports of their own kelompok. */
export const decides = (v: Pick<Viewer, "level" | "role">) => v.level === "kelompok" && v.role !== null && DECIDING_ROLES.includes(v.role);

/** Whether this report can be decided by this person: the KI always, a Wakil KI while it is with him. The first to decide settles it. */
export const decidesNow = (v: Pick<Viewer, "level" | "role"> & { id?: number }, report: { passedTo?: number | null }) =>
  decides(v) && (v.role === "ki" || (v.id !== undefined && report.passedTo === v.id));

/** Whether an account gets messages about reports, and so needs a phone number. Nobody in a desa does. */
export const getsReportMessages = (v: Pick<Viewer, "level" | "role">) => v.level === "admin" || decides(v) || (v.level === "kelompok" && v.role === "penerobos");

const ownDesa = (v: Viewer, desaId: number) => v.level === "desa" && v.desaId === desaId;
const ownKelompok = (v: Viewer, kelompokId: number) => v.level === "kelompok" && v.kelompokId === kelompokId;

/** Progress and status of a kelompok. Admin sees all, desa those of its own desa, others only their own. */
export function canViewKelompok(v: Viewer, kelompok: KelompokPlace) {
  return v.level === "admin" || ownDesa(v, kelompok.desaId) || ownKelompok(v, kelompok.id);
}

/**
 * How far a report is, and nothing else of it, when asked through the WhatsApp bot. There a kelompok also hears this about the
 * other kelompok of its own desa; in the app it only sees itself. For lists: `desaScope` on the kelompok's desa.
 */
export function canAskStatus(v: Viewer, kelompok: KelompokPlace) {
  return v.level === "admin" || (v.desaId !== null && v.desaId === kelompok.desaId);
}

/** Figures, bullets, remarks and photos. Desa sees them only while the report is approved. */
export function canSeeFigures(v: Viewer, report: { kelompokId: number; desaId: number; status: ReportStatus }) {
  return v.level === "admin" || ownKelompok(v, report.kelompokId) || (ownDesa(v, report.desaId) && report.status === "approved");
}

/** Filling in: penerobos, KU, PKU and other pengurus of the same kelompok. The KI and Wakil KI do not edit. */
export function canEditReport(v: Viewer, kelompokId: number) {
  return ownKelompok(v, kelompokId) && v.role !== "ki" && v.role !== "wakil_ki";
}

/** What this person's role allows. Whether a Wakil KI has the report now is `decidesNow`. */
export function canDoReportAction(v: Viewer, action: ReportAction["type"], kelompokId: number) {
  switch (action) {
    case "submit":
    case "pull_back":
    case "pass_on":
      return ownKelompok(v, kelompokId) && v.role === "penerobos";
    case "approve":
    case "return":
      return ownKelompok(v, kelompokId) && decides(v);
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
  photo: { kelompokId: number; desaId: number; status: ReportStatus; moderation: "pending" | "approved" | "rejected" | "failed"; uploadedBy: number; afterApproval: boolean },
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

/** The status board and combined desa report. Which desa is `canOpenDesa`. */
export function canViewDesa(v: Viewer) {
  return v.level === "desa" || v.level === "admin";
}

/** One desa's pages. */
export function canOpenDesa(v: Viewer, desaId: number) {
  return v.level === "admin" || ownDesa(v, desaId);
}

/** Deadlines, and closing a month. */
export function canManagePeriods(v: Viewer) {
  return v.level === "admin";
}

/** Creating, blocking and removing accounts, resetting passwords, seeing phone numbers, and adding kelompok and desa. */
export function canManageAccounts(v: Viewer) {
  return v.level === "admin";
}

/**
 * Choosing a new password with a code to the account's own WhatsApp number. Not for admin: whoever holds that phone would
 * hold the whole app.
 */
export function canResetByCode(account: { level: UserLevel; active: boolean; blockedAt: Date | null; phone: string | null }) {
  return account.level !== "admin" && account.active && account.blockedAt === null && account.phone !== null;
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

/** Adding a point to a kelompok's approved report, for the desa's own pages: whoever may upload the notulen. */
export function canAddForDesa(v: Viewer) {
  return canUploadNotulen(v);
}

/** Correcting or removing such a point: whoever added it, and admin. */
export function canChangeAddition(v: Viewer, addedBy: number) {
  return v.level === "admin" || (canAddForDesa(v) && v.id === addedBy);
}

/** Desa removes its own uploads, admin any. */
export function canDeleteNotulen(v: Viewer, uploadedBy: number) {
  return v.level === "admin" || (canUploadNotulen(v) && v.id === uploadedBy);
}

/** Changing anything while admin has locked the system. Everyone can still look. */
export function canChangeWhileLocked(v: Viewer) {
  return v.level === "admin";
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
  if (!allowed) throw new ForbiddenError();
}

/** Throws NotFoundError for another kelompok, so its data looks the same as data that does not exist. */
export function assertCanViewKelompok(v: Viewer, kelompok: KelompokPlace) {
  if (!canViewKelompok(v, kelompok)) throw new NotFoundError();
}

/** For the `where` of any list with a kelompok column. Add it to every such query. */
export function kelompokScope(v: Viewer, column: AnyColumn): SQL | undefined {
  if (v.level === "admin") return undefined;
  if (v.level === "desa") return v.desaId === null ? sql`false` : sql`${column} in (select k.id from kelompok k where k.desa_id = ${v.desaId})`;
  return v.kelompokId === null ? sql`false` : eq(column, v.kelompokId);
}

/** For the `where` of any list with a desa column. Each desa only sees its own. */
export function desaScope(v: Viewer, column: AnyColumn): SQL | undefined {
  if (v.level === "admin") return undefined;
  return v.desaId === null ? sql`false` : eq(column, v.desaId);
}

/** For the `where` of notulen lists, together with `desaScope`. */
export function notulenScope(v: Viewer, column: AnyColumn): SQL | undefined {
  return v.level === "kelompok" ? eq(column, "all") : undefined;
}
