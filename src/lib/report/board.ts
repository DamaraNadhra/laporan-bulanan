import { ITEM_LABEL, STATE_LABEL } from "@/lib/labels";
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
export function boardStatus(r: ReportView, now: Date): { text: string; missing: boolean } {
  const say = (text: string, missing = false) => ({ text, missing });
  if (r.status === "approved" && r.approvedAt) return say(`Masuk ${formatMoment(r.approvedAt, r.kelompok.timezone, now)}`);
  if (r.state === "submitted" || r.state === "upcoming") return say(STATE_LABEL[r.state]);
  const { missing, done, complete } = r.progress;
  const prefix = r.state === "draft" ? "" : `${STATE_LABEL[r.state]}. `;
  if (complete) return say(prefix ? prefix.slice(0, -2) : "Lengkap, belum dikirim ke KI", r.state === "closed");
  if (done === 0) return say(`${prefix}Belum diisi`, true);
  return say(`${prefix}Belum: ${missing.map((m) => ITEM_LABEL[m].toLowerCase()).join(", ")}`, true);
}
