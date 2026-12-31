import { indonesian, type Translate } from "@/lib/language";
import { ITEM_LABEL, STATE_LABEL, stateLabel } from "@/lib/labels";
import type { ReportView } from "@/lib/data/reports";
import { formatMoment } from "@/lib/time";

export type StepState = "done" | "missing" | "waiting" | "ahead";

/** The eight steps of a row on the status board: six items, the KI, desa. */
export function boardSteps(r: Pick<ReportView, "progress" | "status">): StepState[] {
  const approved = r.status === "approved";
  return [
    ...r.progress.items.map((i): StepState => (i.done ? "done" : "missing")),
    approved ? "done" : r.status === "submitted" ? "waiting" : "ahead",
    approved ? "done" : "ahead",
  ];
}

/** What a row says under the kelompok's name. `missing` is red. */
export function boardStatus(r: ReportView, now: Date, t: Translate = indonesian): { text: string; missing: boolean } {
  const say = (text: string, missing = false) => ({ text, missing });
  if (r.status === "approved" && r.approvedAt) return say(`${t("Masuk", "Arrived")} ${formatMoment(r.approvedAt, r.kelompok.timezone, now, t)}`);
  if (r.state === "submitted" || r.state === "upcoming") return say(t(stateLabel(r)));
  const { missing, done, complete } = r.progress;
  const prefix = r.state === "draft" ? "" : `${t(STATE_LABEL[r.state])}. `;
  if (complete) return say(prefix ? prefix.slice(0, -2) : t("Lengkap, belum dikirim ke KI", "Complete, not sent to the KI yet"), r.state === "closed");
  if (done === 0) return say(`${prefix}${t("Belum diisi", "Not filled in yet")}`, true);
  return say(`${prefix}${t("Belum", "Missing")}: ${missing.map((m) => t(ITEM_LABEL[m]).toLowerCase()).join(", ")}`, true);
}

/** Which kelompok are in, which wait for their KI, and which have not sent anything. Leaves out a group without kelompok. */
export function boardGroups<R extends Pick<ReportView, "status">>(reports: R[]) {
  const of = (key: "approved" | "submitted" | "unsent", state: StepState) => ({ key, state, reports: reports.filter((r) => key === (r.status === "approved" || r.status === "submitted" ? r.status : "unsent")) });
  return [of("approved", "done"), of("submitted", "waiting"), of("unsent", "missing")].filter((g) => g.reports.length > 0);
}
