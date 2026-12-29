"use client";

import { useT } from "#use-t";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { Sheet } from "@/components/ui/sheet";
import type { ComparedFigure } from "./compare";
import styles from "./compare-sheet.module.css";

const Open = createContext<((at: number) => void) | null>(null);

/** Holds the panel with one figure of all kelompok. What is inside can open it. Nothing does when there are no `figures`. */
export function CompareAll({ figures, absent, children }: { figures: ComparedFigure[]; /** The kelompok that are not in it. */ absent: string[]; children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const figure = figures[at];
  const show = (next: number) => {
    setAt(next);
    setOpen(true);
  };
  return (
    <Open value={figures.length ? show : null}>
      {children}
      {figure && (
        <Sheet title={t("Bandingkan kelompok", "Compare kelompok")} open={open} onOpenChange={setOpen}>
          <SelectField label={t("Angka", "Figure")} options={figures.map((f, i) => ({ value: String(i), label: f.label }))} value={String(at)} onChange={(e) => setAt(Number(e.target.value))} />
          <Ranking key={at} figure={figure} absent={absent} />
        </Sheet>
      )}
    </Open>
  );
}

function Ranking({ figure: { desa, mark, rows }, absent }: { figure: ComparedFigure; absent: string[] }) {
  const t = useT();
  return (
    <div className={styles.ranking} style={{ "--rows": rows.length } as React.CSSProperties}>
      <p className={styles.desa}>
        <strong>{t("Total desa", "Desa total")}</strong>
        <strong>{desa.value}</strong>
        {desa.notes.length > 0 && <span className={styles.notes}>{desa.notes.join(" · ")}</span>}
      </p>
      <p className={styles.order}>{t("Dari yang tertinggi", "Highest first")}</p>
      <ol className={styles.rows}>
        {rows.map(({ name, value, notes, bar }, n) => (
          <li key={name}>
            <span className={styles.name}>{name}</span>
            <strong>{value}</strong>
            <span className={styles.track} data-mark={mark !== null || undefined} aria-hidden>
              <span data-grow style={{ width: `${bar}%`, "--delay": `${Math.min(n, 7) * 24}ms` } as React.CSSProperties} />
              {mark !== null && <i style={{ left: `${mark}%` }} />}
            </span>
            {notes.length > 0 && <span className={styles.notes}>{notes.join(" · ")}</span>}
          </li>
        ))}
      </ol>
      {absent.length > 0 && (
        <p className={styles.absent}>
          {t("Belum disetujui KI", "Not approved by the KI yet")}: {absent.join(", ")}
        </p>
      )}
    </div>
  );
}

/** The name of a column. It opens that figure. */
export function CompareHeading({ at, children }: { at: number; children: string }) {
  const t = useT();
  const open = useContext(Open);
  if (!open) return <span>{children}</span>;
  return (
    <button type="button" onClick={() => open(at)} aria-label={t(`Bandingkan ${children}`, `Compare ${children}`)}>
      <span>{children}</span>
    </button>
  );
}

export function CompareButton({ children }: { children: string }) {
  const open = useContext(Open);
  return (
    <Button tone="outline" icon="chart-column" onClick={() => open?.(0)}>
      {children}
    </Button>
  );
}
