import { canDoReportAction, canEditReport, type Viewer } from "@/lib/permissions";
import type { ReportEvent } from "@/lib/db/schema";
import { formatDateTime, deadlineText, monthLabel, SYDNEY, type Month } from "@/lib/time";
import { indonesian, type Translate } from "@/lib/language";
import type { Progress } from "./progress";
import { isEditable, type PeriodTimes, type ReportState } from "./state";

/** The parts of a `ReportView` that decide what its page says and offers. */
export interface Situation {
  state: ReportState;
  kelompok: { id: number; name: string; timezone: string };
  period: PeriodTimes & Month;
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
export function reportTitle(r: Situation, viewer: Viewer, t: Translate = indonesian): string {
  const month = monthLabel(r.period, t);
  const { name } = r.kelompok;
  const { done, total, complete } = r.progress;
  if (viewer.level !== "kelompok") {
    if (r.state === "submitted") return t(`Laporan ${name} menunggu KI`, `The ${name} report is waiting for the KI`);
    if (r.state === "approved") return t(`Laporan ${name} sudah disetujui KI`, `The KI has approved the ${name} report`);
    if (r.state === "closed") return t(`Laporan ${name} tidak dikirim`, `The ${name} report was never sent`);
    return t(`Laporan ${name} baru terisi ${done} dari ${total}`, `The ${name} report has ${done} of ${total} parts filled in`);
  }
  const isKi = viewer.role === "ki";
  switch (r.state) {
    case "upcoming":
      return t(`${month} belum bisa diisi`, `${month} is not open yet`);
    case "closed":
      return t(`${month} sudah ditutup`, `${month} is closed`);
    case "submitted":
      return isKi ? t("Laporan siap Anda periksa", "The report is ready for you to check") : t("Laporan sudah di tangan KI", "The report is with the KI");
    case "approved":
      return isKi ? t("Laporan sudah Anda setujui", "You have approved the report") : t("Laporan sudah disetujui KI", "The KI has approved the report");
    case "returned":
      return isKi ? t("Laporan sedang diperbaiki", "The report is being fixed") : t("KI minta laporan diperbaiki", "The KI asks you to fix the report");
    case "reopened":
      return isKi ? t("Laporan belum dikirim ke Anda", "The report has not been sent to you yet") : t("Laporan dibuka lagi oleh admin", "Admin reopened the report");
    default:
      if (isKi) return t("Laporan belum dikirim ke Anda", "The report has not been sent to you yet");
      if (done === 0) return t(`Laporan ${month} belum diisi`, `The ${month} report is still empty`);
      if (!complete) return t(`Tinggal ${total - done} lagi, lalu kirim`, `Only ${total - done} to go, then send it`);
      return viewer.role === "penerobos" ? t("Semua terisi, tinggal kirim", "All filled in, ready to send") : t("Semua terisi, tunggu dikirim penerobos", "All filled in, the penerobos can send it");
  }
}

/** What a report that admin opened again still needs, and why. `events` is oldest first. */
export function reopenedNotice(state: ReportState, events: Pick<ReportEvent, "type" | "fromStatus" | "note">[], t: Translate = indonesian) {
  const last = state === "reopened" && events.findLast((e) => e.type === "reopened");
  if (!last) return null;
  const signed = last.fromStatus === "approved";
  return {
    title: signed ? t("Perlu dikirim dan ditandatangani lagi", "It has to be sent and signed again") : t("Perlu dikirim ke KI", "It has to be sent to the KI"),
    text: signed ? t("Persetujuan KI yang lama sudah tidak berlaku.", "The earlier approval of the KI no longer counts.") : t("Setelah lengkap, laporan dikirim ke KI untuk ditandatangani.", "Once it is complete, send it to the KI to sign."),
    reason: last.note,
  };
}

/** The line below the title. */
export function reportLead(r: Situation, now: Date, t: Translate = indonesian): string {
  const local = (date: Date) => `${formatDateTime(date, r.kelompok.timezone, t)} ${t("waktu setempat", "local time")}`;
  const sydney = (date: Date) => formatDateTime(date, SYDNEY, t);
  switch (r.state) {
    case "upcoming":
      return t(`Bisa diisi mulai ${sydney(r.period.opensAt)} waktu Sydney.`, `You can fill it in from ${sydney(r.period.opensAt)} Sydney time.`);
    case "closed":
      return t("Laporan tidak sempat dikirim dan tidak bisa diubah lagi. Minta admin kalau perlu dibuka.", "The report was not sent in time and can no longer be changed. Ask admin if it needs to be opened.");
    case "submitted":
      return r.submittedAt ? t(`Terkirim ${local(r.submittedAt)}.`, `Sent ${local(r.submittedAt)}.`) : "";
    case "approved":
      return r.approvedAt ? t(`Disetujui ${local(r.approvedAt)}. Laporan sudah terkunci, hanya admin yang bisa membukanya.`, `Approved ${local(r.approvedAt)}. The report is locked, and only admin can open it.`) : "";
    default: {
      if (now >= r.period.closesAt) {
        const month = monthLabel(r.period, t);
        return t(`${month} sudah ditutup, tapi laporan ini masih bisa diperbaiki dan dikirim ke KI.`, `${month} is closed, but this report can still be fixed and sent to the KI.`);
      }
      const text = deadlineText(r.period.deadlineAt, now, t);
      const extra = now >= r.period.deadlineAt && now < r.period.closesAt;
      return extra ? `${text} ${t(`Masih bisa dikirim sampai ${sydney(r.period.closesAt)}.`, `You can still send it until ${sydney(r.period.closesAt)}.`)}` : text;
    }
  }
}
