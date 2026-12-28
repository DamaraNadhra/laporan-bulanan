import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import styles from "./notice.module.css";

/** Something went well, or is good to know. For problems use `Warning`. */
export function Notice({ title, icon = "circle-check", children }: { title: string; icon?: IconName; children?: ReactNode }) {
  return (
    <div data-appear className={styles.box} role="status">
      <Icon name={icon} size={24} />
      <div>
        <strong className={styles.title}>{title}</strong>
        {children && <div className={styles.body}>{children}</div>}
      </div>
    </div>
  );
}
