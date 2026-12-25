import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import styles from "./rows.module.css";

/** A list of things with lines between them. */
export function Rows({ children }: { children: ReactNode }) {
  return <ul className={styles.rows}>{children}</ul>;
}

/** One line of a `Rows` list. With `href` the whole line is the link. */
export function Row({
  href,
  icon,
  tone,
  name,
  detail,
  alert = false,
  end,
  children,
}: {
  href?: string;
  icon?: IconName;
  /** Red for unfinished, amber for worth a look. Say it in words too. */
  tone?: "danger" | "warn";
  name: ReactNode;
  detail?: ReactNode;
  /** Shows the detail in red. */
  alert?: boolean;
  /** At the right: a count or a tag. */
  end?: ReactNode;
  /** Buttons beside the text, outside the link. */
  children?: ReactNode;
}) {
  const inside = (
    <>
      {icon && (
        <span className={clsx(styles.icon, tone && styles[tone])}>
          <Icon name={icon} />
        </span>
      )}
      <span className={styles.text}>
        <strong className={styles.name}>{name}</strong>
        {detail && <span className={clsx(styles.detail, alert && styles.alert)}>{detail}</span>}
      </span>
      {end && <span className={styles.end}>{end}</span>}
      {href && !children && <Icon name="chevron-right" size={20} />}
    </>
  );
  return (
    <li className={styles.row}>
      {href ? (
        <Link className={clsx(styles.main, styles.link)} href={href}>
          {inside}
        </Link>
      ) : (
        <div className={styles.main}>{inside}</div>
      )}
      {children && <div className={styles.actions}>{children}</div>}
    </li>
  );
}
