"use client";

import { Button } from "@/components/ui/button";
import type { Field, FieldValue } from "@/lib/report/edit";
import { MAX_BULLETS } from "@/lib/report/types";
import { fieldLabel, fieldText } from "../field-text";
import type { SaveQueue, SaveView } from "../save-queue";
import styles from "./fill.module.css";

/** The points of both people, when they fit together. */
function joined(mine: FieldValue, stored: FieldValue) {
  if (typeof mine !== "object" || typeof stored !== "object" || !mine || !stored || mine.none || stored.none) return null;
  const points = [...new Set([...stored.points, ...mine.points])];
  return points.length <= MAX_BULLETS ? { none: false, points } : null;
}

/** Two people changed the same field. Nothing is overwritten until someone chooses. */
export function Conflict({ field, view, queue }: { field: Field; view: SaveView; queue: SaveQueue }) {
  const both = joined(view.figures[field], view.stored[field]);
  return (
    <section data-appear className={styles.conflict} role="alert">
      <h2>{fieldLabel(field)} juga diubah di tempat lain</h2>
      <dl>
        <dt>Di laporan sekarang</dt>
        <dd>{fieldText(field, view.stored[field])}</dd>
        <dt>Isian Anda</dt>
        <dd>{fieldText(field, view.figures[field])}</dd>
      </dl>
      <div className={styles.conflictButtons}>
        {both && (
          <Button
            onClick={() => {
              queue.set(field, both);
              queue.resolve(field, "mine");
            }}
          >
            Gabungkan
          </Button>
        )}
        <Button tone="outline" onClick={() => queue.resolve(field, "stored")}>
          Pakai yang di laporan
        </Button>
        <Button tone="outline" onClick={() => queue.resolve(field, "mine")}>
          Pakai isian saya
        </Button>
      </div>
    </section>
  );
}
