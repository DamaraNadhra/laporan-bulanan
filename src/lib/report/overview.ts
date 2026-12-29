import { canDoReportAction, canEditReport, type Viewer } from "@/lib/permissions";
import type { ReportEvent } from "@/lib/db/schema";
import { formatDateTime, deadlineText, SYDNEY } from "@/lib/time";
import type { Progress } from "./progress";
import { isEditable, type PeriodTimes, type ReportState } from "./state";

/** The parts of a `ReportView` that decide what its page says and offers. */
export interface Situation {
  state: ReportState;
  kelompok: { id: number; name: string; timezone: string };
  period: PeriodTimes & { label: string };
  progress: Progress;
  submittedAt: Date | null;
  approvedAt: Date | null;
}

export interface Offers {
  /** Fill in, or correct what is filled in. */
  fill: boolean;
  /** "Kirim ke KI" */
  send: boolean;
  /** "Perbaiki" */
  pullBack: boolean;
  /** "Setujui" and "Kembalikan" */
  review: boolean;
  /** "Buka lagi", by admin */
  reopen: boolean;
}

const NOTHING: Offers = { fill: false, send: false, pullBack: false, review: false, reopen: false };

/** What this person can do with the report right now. `locked` is the system lock, from `lockFor`. The server checks again when they do it. */
export function offers(r: Situation, viewer: Viewer, locked = false): Offers {
  if (locked) return NOTHING;
  const may = (action: "submit" | "pull_back" | "approve" | "reopen") => canDoReportAction(viewer, action, r.kelompok.id);
  const editable = isEditable(r.state);
  return {
    fill: editable && canEditReport(viewer, r.kelompok.id),
    send: editable && r.progress.complete && may("submit"),
    pullBack: r.state === "submitted" && may("pull_back"),
    review: r.state === "submitted" && may("approve"),
    reopen: (r.state === "approved" || r.state === "closed") && may("reopen"),
  };
}

/**
 * The month a kelompok's home opens on. First a report that can be edited although its month has closed, because admin
 * reopened it or the KI returned it: nothing else would lead there. Then the oldest open month that is not approved yet,
 * then the newest month. `all` is oldest first.
 */
export function reportToShow<T extends Pick<Situation, "state" | "period">>(all: T[], now: Date): T | undefined {
  const open = (r: T) => now < r.period.closesAt;
  return (
    all.find((r) => !open(r) && isEditable(r.state)) ??
    all.find((r) => open(r) && (isEditable(r.state) || r.state === "submitted")) ??
    all.at(-1)
  );
}

/** The page title: where things stand, for this person. */
export function reportTitle(r: Situation, viewer: Viewer): string {
  const { done, total, complete } = r.progress;
  if (viewer.level !== "kelompok") {
    if (r.state === "submitted") return `Laporan ${r.kelompok.name} menunggu KI`;
    if (r.state === "approved") return `Laporan ${r.kelompok.name} sudah disetujui KI`;
    if (r.state === "closed") return `Laporan ${r.kelompok.name} tidak dikirim`;
    return `Laporan ${r.kelompok.name} baru terisi ${done} dari ${total}`;
  }
  const isKi = viewer.role === "ki";
  switch (r.state) {
    case "upcoming":
      return `${r.period.label} belum bisa diisi`;
    case "closed":
      return `${r.period.label} sudah ditutup`;
    case "submitted":
      return isKi ? "Laporan siap Anda periksa" : "Laporan sudah di tangan KI";
    case "approved":
      return isKi ? "Laporan sudah Anda setujui" : "Laporan sudah disetujui KI";
    case "returned":
      return isKi ? "Laporan sedang diperbaiki" : "KI minta laporan diperbaiki";
    case "reopened":
      return isKi ? "Laporan belum dikirim ke Anda" : "Laporan dibuka lagi oleh admin";
    default:
      if (isKi) return "Laporan belum dikirim ke Anda";
      if (done === 0) return `Laporan ${r.period.label} belum diisi`;
      if (!complete) return `Tinggal ${total - done} lagi, lalu kirim`;
      return viewer.role === "penerobos" ? "Semua terisi, tinggal kirim" : "Semua terisi, tunggu dikirim penerobos";
  }
}

/** What a report that admin opened again still needs, and why. `events` is oldest first. */
export function reopenedNotice(state: ReportState, events: Pick<ReportEvent, "type" | "fromStatus" | "note">[]) {
  const last = state === "reopened" && events.findLast((e) => e.type === "reopened");
  if (!last) return null;
  const signed = last.fromStatus === "approved";
  return {
    title: signed ? "Perlu dikirim dan ditandatangani lagi" : "Perlu dikirim ke KI",
    text: signed ? "Persetujuan KI yang lama sudah tidak berlaku." : "Setelah lengkap, laporan dikirim ke KI untuk ditandatangani.",
    reason: last.note,
  };
}

/** The line below the title. */
export function reportLead(r: Situation, now: Date): string {
  const local = (date: Date) => `${formatDateTime(date, r.kelompok.timezone)} waktu setempat`;
  switch (r.state) {
    case "upcoming":
      return `Bisa diisi mulai ${formatDateTime(r.period.opensAt, SYDNEY)} waktu Sydney.`;
    case "closed":
      return "Laporan tidak sempat dikirim dan tidak bisa diubah lagi. Minta admin kalau perlu dibuka.";
    case "submitted":
      return r.submittedAt ? `Terkirim ${local(r.submittedAt)}.` : "";
    case "approved":
      return r.approvedAt ? `Disetujui ${local(r.approvedAt)}. Laporan sudah terkunci, hanya admin yang bisa membukanya.` : "";
    default: {
      if (now >= r.period.closesAt) return `${r.period.label} sudah ditutup, tapi laporan ini masih bisa diperbaiki dan dikirim ke KI.`;
      const text = deadlineText(r.period.deadlineAt, now);
      const extra = now >= r.period.deadlineAt && now < r.period.closesAt;
      return extra ? `${text} Masih bisa dikirim sampai ${formatDateTime(r.period.closesAt, SYDNEY)}.` : text;
    }
  }
}
