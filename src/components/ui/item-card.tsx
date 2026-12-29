import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { LinkArrow } from "./link-arrow";
import styles from "./item-card.module.css";

/** An unfinished item: red, and a link to where it is filled in. */
export function ItemCard({ icon, name, hint, href }: { icon: IconName; name: string; hint: string; href: string }) {
  return (
    <Link className={styles.card} href={href}>
      <span className={styles.badge}>
        <Icon name={icon} />
      </span>
      <span className={styles.text}>
        <strong className={styles.name}>{name}</strong>
        {hint}
      </span>
      <LinkArrow size={22} />
    </Link>
  );
}

/** A finished item and its headline value, with a smaller `note` below it. Put several in one list. */
export function SummaryLine({
  icon,
  name,
  value,
  note,
  href,
  className,
}: {
  className?: string;
  icon?: IconName;
  name: string;
  value: ReactNode;
  note?: ReactNode;
  /** Makes the line a link, for an item that can still be changed. */
  href?: string;
}) {
  const content = (
    <>
      {icon && <Icon name={icon} size={20} />}
      <span className={styles.summaryName}>{name}</span>
      <span className={styles.summaryValue}>
        <strong>{value}</strong>
        {note && <span className={styles.summaryNote}>{note}</span>}
      </span>
      {href && <LinkArrow />}
    </>
  );
  return href ? (
    <Link data-wash className={clsx(styles.summary, className)} href={href}>
      {content}
    </Link>
  ) : (
    <div className={clsx(styles.summary, className)}>{content}</div>
  );
}
