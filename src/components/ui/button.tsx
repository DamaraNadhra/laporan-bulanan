import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps } from "react";
import { Icon, type IconName } from "./icons";
import { LinkBusy } from "./link-arrow";
import styles from "./button.module.css";

interface Look {
  /** `ondark` is for the green ground, `quiet` for a secondary choice. */
  tone?: "primary" | "outline" | "ondark" | "quiet";
  icon?: IconName;
}

export function Button({ tone = "primary", icon, className, children, type = "button", ...props }: ComponentProps<"button"> & Look) {
  return (
    <button type={type} className={clsx(styles.button, styles[tone], className)} {...props}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function ButtonLink({ tone = "primary", icon, className, children, ...props }: ComponentProps<typeof Link> & Look) {
  return (
    <Link className={clsx(styles.button, styles[tone], className)} {...props}>
      {icon && <Icon name={icon} />}
      {children}
      <LinkBusy />
    </Link>
  );
}
