"use client";

import { useLinkStatus } from "next/link";
import { Icon } from "./icons";
import styles from "./link-busy.module.css";

/** The arrow at the end of a link. It keeps moving while a page takes long to come. */
export function LinkArrow({ size = 20 }: { size?: number }) {
  const { pending } = useLinkStatus();
  return (
    <span className={styles.arrow} data-busy={pending || undefined}>
      <Icon name="chevron-right" size={size} />
    </span>
  );
}

/** The same for a link that looks like a button: a line runs along its foot. */
export function LinkBusy() {
  const { pending } = useLinkStatus();
  return pending && <span className={styles.line} aria-hidden />;
}
