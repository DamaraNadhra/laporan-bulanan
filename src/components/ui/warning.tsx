import clsx from "clsx";
import type { ReactNode } from "react";
import { Icon } from "./icons";
import styles from "./warning.module.css";

/** Amber for "Coba cek lagi", which never blocks. `danger` is for something that failed. */
export function Warning({ title = "Coba cek lagi", tone = "warn", children }: { title?: string; tone?: "warn" | "danger"; children: ReactNode }) {
  return (
    <div data-appear className={clsx(styles.box, tone === "danger" && styles.danger)} role={tone === "danger" ? "alert" : "status"}>
      <Icon name="triangle-alert" size={24} />
      <div>
        <strong className={styles.title}>{title}</strong>
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
}
