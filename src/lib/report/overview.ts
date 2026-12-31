import { canDoReportAction, canEditReport, decidesNow, type Viewer } from "@/lib/permissions";
import type { ReportEvent } from "@/lib/db/schema";
import { formatDateTime, deadlineText, monthLabel, SYDNEY } from "@/lib/time";
import { indonesian, type Translate } from "@/lib/language";
import type { Situation } from "./headline";
import { isEditable, type ReportState } from "./state";

export { reportTitle, type Situation } from "./headline";

export interface Offers {
  /** Fill in, or correct what is filled in. */
  fill: boolean;
  /** "Kirim ke KI" */
  send: boolean;
  /** "Perbaiki" */
  pullBack: boolean;
  /** To the next Wakil KI, when there is one: `ApprovalLine`. */
  passOn: boolean;
  /** "Setujui" and "Kembalikan" */
  review: boolean;
  /** "Buka lagi", by admin */
  reopen: boolean;
}

const NOTHING: Offers = { fill: false, send: false, pullBack: false, passOn: false, review: false, reopen: false };

/** What this person can do with the report right now. `locked` is the system lock, from `lockFor`. The server checks again when they do it. */
export function offers(r: Situation, viewer: Viewer, locked = false): Offers {
  if (locked) return NOTHING;
  const may = (action: "submit" | "pull_back" | "pass_on" | "approve" | "reopen") => canDoReportAction(viewer, action, r.kelompok.id);
  const editable = isEditable(r.state);
  return {
    fill: editable && canEditReport(viewer, r.kelompok.id),
    send: editable && r.progress.complete && may("submit"),
    pullBack: r.state === "submitted" && may("pull_back"),
    passOn: r.state === "submitted" && may("pass_on"),
    review: r.state === "submitted" && may("approve") && decidesNow(viewer, r),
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
