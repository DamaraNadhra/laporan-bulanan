import type { Viewer } from "@/lib/permissions";
import { indonesian, type Translate } from "@/lib/language";
import { monthLabel, type Month } from "@/lib/time";
import type { Progress } from "./progress";
import type { PeriodTimes, ReportState } from "./state";

/** The parts of a `ReportView` that decide what its page says and offers. */
export interface Situation {
  state: ReportState;
  kelompok: { id: number; name: string; timezone: string };
  period: PeriodTimes & Month;
  progress: Progress;
  submittedAt: Date | null;
  approvedAt: Date | null;
}

/** The page title: where things stand, for this person. */
export function reportTitle(r: Pick<Situation, "state" | "period" | "progress"> & { kelompok: { name: string } }, viewer: Pick<Viewer, "level" | "role">, t: Translate = indonesian): string {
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
