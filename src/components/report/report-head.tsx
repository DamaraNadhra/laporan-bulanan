import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import { ProgressDots } from "@/components/ui/progress-dots";
import type { Progress } from "@/lib/report/progress";
import styles from "./report-head.module.css";

/** Desktop only: where the whole report stands, above the item that is open. */
export function ReportHead({ id, title, lead, progress, children }: { id: string; title: string; lead?: ReactNode; progress: Progress; children?: ReactNode }) {
  return (
    <>
      <div className={styles.titles}>
        <p className={styles.title}>{title}</p>
        {lead && (
          <p className={styles.lead}>
            <Icon name="calendar-clock" size={20} />
            {lead}
          </p>
        )}
      </div>
      <div className={styles.progress}>
        <ProgressDots id={id} progress={progress} />
      </div>
      {children}
    </>
  );
}
