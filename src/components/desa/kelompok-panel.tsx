"use client";

import type { ReactNode } from "react";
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
            <span>{name}</span>
          </button>
        }
      >
        {children}
      </Sheet>
    </span>
  );
}
