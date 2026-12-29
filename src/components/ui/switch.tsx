"use client";

import clsx from "clsx";
import { useId, type ComponentProps, type ReactNode } from "react";
import styles from "./switch.module.css";

type Props = Omit<ComponentProps<"input">, "type" | "role" | "className">;

/** The switch alone, for a line that has its own text. `idle` is one that is on but does nothing now, because something above it is off. */
export function SwitchControl({ idle = false, ...props }: Props & { idle?: boolean }) {
  return (
    <span className={clsx(styles.control, idle && styles.idle)}>
      <input type="checkbox" role="switch" className={styles.input} {...props} />
      <span className={styles.track} aria-hidden />
    </span>
  );
}

/** On or off, at once. The whole line can be pressed. In a form it sends its `name` only while it is on. */
export function Switch({ label, detail, ...props }: Props & { label: ReactNode; detail?: ReactNode }) {
  const id = useId();
  return (
    <label className={styles.line}>
      <span className={styles.text}>
        <strong id={`${id}-label`}>{label}</strong>
        {detail && (
          <span id={`${id}-detail`} className={styles.detail}>
            {detail}
          </span>
        )}
      </span>
      <SwitchControl aria-labelledby={`${id}-label`} aria-describedby={detail ? `${id}-detail` : undefined} {...props} />
    </label>
  );
}
