import clsx from "clsx";
import type { ReportState } from "@/lib/report/state";
import styles from "./tag.module.css";

export type TagTone = "belum" | "cek" | "ok" | "tunggu";

export const STATE_TONE: Record<ReportState, TagTone> = {
  upcoming: "tunggu",
  draft: "belum",
  returned: "cek",
  reopened: "cek",
  submitted: "tunggu",
  approved: "ok",
  locked: "ok",
  closed: "belum",
};

export function Tag({ tone, children }: { tone: TagTone; children: string }) {
  return <span className={clsx(styles.tag, styles[tone])}>{children}</span>;
}
