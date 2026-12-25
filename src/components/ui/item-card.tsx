import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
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
      <Icon name="chevron-right" />
    </Link>
  );
}

/** A finished item and its headline value. Put several in one list. */
export function SummaryLine({ icon, name, value }: { icon?: IconName; name: string; value: ReactNode }) {
  return (
    <div className={styles.summary}>
      {icon && <Icon name={icon} size={20} />}
      <span className={styles.summaryName}>{name}</span>
      <strong>{value}</strong>
    </div>
  );
}
