"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import styles from "./desa-board.module.css";

/** Desktop only: the name above a column of the board. It opens that kelompok beside the board. */
export function KelompokPanel({ name, status, label, children }: { name: string; status: string; label: string; children: ReactNode }) {
  return (
    <span className="desk-only">
      <Sheet
        beside
        title={name}
        description={status}
        trigger={
          <button type="button" className={styles.pick} aria-label={label}>
            {name}
            <Icon name="chevron-right" size={18} />
          </button>
        }
      >
        {children}
      </Sheet>
    </span>
  );
}
