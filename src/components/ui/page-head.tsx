import type { ReactNode } from "react";
import styles from "./page-head.module.css";

/** Desktop only: the head of a list, above the thing of that list that is open. */
export function PageHead({ title, lead, children }: { title: string; lead?: string; /** Buttons at the right. */ children?: ReactNode }) {
  return (
    <>
      <div className={styles.titles}>
        <p className={styles.title}>{title}</p>
        {lead && <p className={styles.lead}>{lead}</p>}
      </div>
      {children}
    </>
  );
}
