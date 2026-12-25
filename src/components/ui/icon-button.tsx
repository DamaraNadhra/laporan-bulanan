import clsx from "clsx";
import type { ComponentProps } from "react";
import { Icon, type IconName } from "./icons";
import styles from "./icon-button.module.css";

/** A 44px button with only an icon. `label` says what it does, for screen readers and on hover. */
export function IconButton({ icon, label, className, type = "button", ...props }: ComponentProps<"button"> & { icon: IconName; label: string }) {
  return (
    <button type={type} className={clsx(styles.button, className)} aria-label={label} title={label} {...props}>
      <Icon name={icon} />
    </button>
  );
}

/** The same look for a plain link, such as a download. */
export function IconLink({ icon, label, className, ...props }: ComponentProps<"a"> & { icon: IconName; label: string }) {
  return (
    <a className={clsx(styles.button, className)} aria-label={label} title={label} {...props}>
      <Icon name={icon} />
    </a>
  );
}
