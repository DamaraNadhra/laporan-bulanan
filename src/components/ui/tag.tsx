import clsx from "clsx";
import type { ReportState } from "@/lib/report/state";
import styles from "./tag.module.css";

/** `mati`: something that is off, or not there yet, and need not be on. */
export type TagTone = "belum" | "cek" | "ok" | "tunggu" | "mati";

export const STATE_TONE: Record<ReportState, TagTone> = {
  upcoming: "tunggu",
  draft: "belum",
  returned: "cek",
  reopened: "cek",
  submitted: "tunggu",
  approved: "ok",
  closed: "belum",
};

export function Tag({ tone, children }: { tone: TagTone; children: string }) {
  return <span className={clsx(styles.tag, styles[tone])}>{children}</span>;
}
