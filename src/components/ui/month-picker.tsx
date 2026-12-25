"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "./icons";
import { Sheet } from "./sheet";
import styles from "./month-picker.module.css";

/** The month in the green bar. Opens a list of months, each a link to the same page for that month. */
export function MonthPicker({ label, months }: { label: string; months: { label: string; href: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      title="Pilih bulan"
      trigger={
        <button type="button" className={styles.trigger} aria-label={`Bulan: ${label}. Ganti bulan`}>
          {label}
          <Icon name="chevron-down" size={20} />
        </button>
      }
    >
      <ul className={styles.list}>
        {months.map((m) => (
          <li key={m.href}>
            <Link
              href={m.href}
              className={clsx(styles.month, m.label === label && styles.current)}
              aria-current={m.label === label || undefined}
              onClick={() => setOpen(false)}
            >
              {m.label}
              {m.label === label && <Icon name="check" size={20} />}
            </Link>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
