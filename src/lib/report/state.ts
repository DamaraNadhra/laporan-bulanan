import { isSigned, type Signature } from "./signature";
import type { ReportEvent, ReportRow, ReportStatus } from "@/lib/db/schema";

export type ReportTimes = Pick<
  ReportRow,
  "status" | "revision" | "submittedAt" | "approvedAt" | "openedAt" | "reopenedAt"
>;

/** All moments, so nothing here depends on a timezone. */
export interface PeriodTimes {
  opensAt: Date;
  deadlineAt: Date;
  /** Admin closed the month, or the next month's deadline. */
  closesAt: Date;
}

/**
 * What people see:
 * - `upcoming`: the month has not started
 * - `draft`, `returned`, `reopened`: can be edited
 * - `submitted`: with the KI or the Wakil KI it was passed to, read-only
 * - `approved`: at desa and locked, only admin can open it again
 * - `closed`: never sent, and the month has closed
 */
export type ReportState =
  | "upcoming"
  | "draft"
  | "returned"
  | "reopened"
  | "submitted"
  | "approved"
  | "closed";

const EDITABLE: ReadonlySet<ReportState> = new Set(["draft", "returned", "reopened"]);

/** A closing only stops a report that was already open for editing then. One the KI returned later stays editable. */
function isClosed(r: ReportTimes, p: PeriodTimes, now: Date) {
  return now >= p.closesAt && !(r.openedAt && r.openedAt >= p.closesAt);
}

export function reportState(r: ReportTimes, p: PeriodTimes, now: Date): ReportState {
  if (r.status === "submitted") return "submitted";
  if (r.status === "approved") return "approved";
  if (now < p.opensAt) return "upcoming";
  if (isClosed(r, p, now)) return "closed";
  if (r.status === "returned") return "returned";
  const reopened = r.reopenedAt && (!r.submittedAt || r.reopenedAt > r.submittedAt);
  return reopened ? "reopened" : "draft";
}

export function isEditable(state: ReportState) {
  return EDITABLE.has(state);
}

/** Not with the KI and never sent before the deadline, which has passed. Shown as "Terlambat". */
export function isLate(r: Pick<ReportTimes, "status" | "submittedAt">, p: Pick<PeriodTimes, "deadlineAt">, now: Date) {
  const waiting = r.status === "draft" || r.status === "returned";
  const sentInTime = r.submittedAt !== null && r.submittedAt < p.deadlineAt;
  return waiting && !sentInTime && now >= p.deadlineAt;
}

export type ReportAction =
  /** Penerobos sends it to the KI. With `revision`, only if it is still the version on their screen. */
  | { type: "submit"; revision?: number }
  /** "Perbaiki": penerobos takes it back while it waits for the KI. */
  | { type: "pull_back" }
  /** Penerobos passes it to the next Wakil KI. `to` is the one named on their screen. */
  | { type: "pass_on"; to: number }
  /** `revision` is the version the KI was looking at. Signing it is what approves it. */
  | { type: "approve"; revision: number; signature: Signature }
  /** `notify` is false when the KI chose not to tell the penerobos by WhatsApp. */
  | { type: "return"; revision: number; note: string; notify?: boolean }
  /** Admin opens an approved or closed report. */
  | { type: "reopen"; note?: string; notify?: boolean };

export type RefusedReason =
  | "upcoming"
  | "closed"
  | "incomplete"
  | "not_editable"
  | "not_submitted"
  | "not_pullable"
  | "no_wakil"
  | "other_wakil"
  | "not_locked"
  | "changed"
  | "note_required"
  | "signature_required";

export type Transition =
  | {
      ok: true;
      status: ReportStatus;
      /** Columns to write besides `status`. */
      set: Partial<
        Pick<ReportRow, "submittedAt" | "returnedAt" | "returnNote" | "approvedAt" | "openedAt" | "reopenedAt" | "passedTo">
      >;
      event: ReportEvent["type"];
      note: string | null;
    }
  | { ok: false; reason: RefusedReason };

/** What an action does to a report. Who may do it is decided in lib/permissions.ts. */
export function transition(
  r: ReportTimes,
  p: PeriodTimes,
  action: ReportAction,
  /** `nextWakil` is who comes after the one that has it now, by account. */
  ctx: { now: Date; complete: boolean; nextWakil?: number | null },
): Transition {
  const { now } = ctx;
  const state = reportState(r, p, now);
  const no = (reason: RefusedReason): Transition => ({ ok: false, reason });

  switch (action.type) {
    case "submit":
      if (state === "upcoming" || state === "closed") return no(state);
      if (!isEditable(state)) return no("not_editable");
      if (action.revision !== undefined && action.revision !== r.revision) return no("changed");
      if (!ctx.complete) return no("incomplete");
      return {
        ok: true,
        status: "submitted",
        set: { submittedAt: now, returnNote: null, passedTo: null },
        event: "submitted",
        note: null,
      };

    case "pull_back":
      if (state !== "submitted") return no("not_pullable");
      return {
        ok: true,
        status: "draft",
        set: { openedAt: now },
        event: "pulled_back",
        note: null,
      };

    case "pass_on":
      if (state !== "submitted") return no("not_submitted");
      if (!ctx.nextWakil) return no("no_wakil");
      if (ctx.nextWakil !== action.to) return no("other_wakil");
      return {
        ok: true,
        status: "submitted",
        set: { passedTo: action.to },
        event: "passed_on",
        note: null,
      };

    case "approve":
      if (state !== "submitted") return no("not_submitted");
      if (action.revision !== r.revision) return no("changed");
      if (!ctx.complete) return no("incomplete");
      if (!isSigned(action.signature)) return no("signature_required");
      return {
        ok: true,
        status: "approved",
        set: { approvedAt: now },
        event: "approved",
        note: null,
      };

    case "return": {
      if (state !== "submitted") return no("not_submitted");
      if (action.revision !== r.revision) return no("changed");
      const note = action.note.trim();
      if (!note) return no("note_required");
      return {
        ok: true,
        status: "returned",
        set: { returnedAt: now, returnNote: note, openedAt: now },
        event: "returned",
        note,
      };
    }

    case "reopen":
      if (state !== "approved" && state !== "closed") return no("not_locked");
      return {
        ok: true,
        status: "draft",
        set: { reopenedAt: now, openedAt: now, approvedAt: null },
        event: "reopened",
        note: action.note?.trim() || null,
      };
  }
}
