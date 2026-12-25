"use client";

import { Button } from "@/components/ui/button";
import { FIGURE_LABEL, ITEM_LABEL } from "@/lib/labels";
import { FIELD_ITEM, type Field, type FieldValue } from "@/lib/report/edit";
import { formatNumber, formatPercent } from "@/lib/report/format";
import { MAX_BULLETS } from "@/lib/report/types";
import type { SaveQueue, SaveView } from "../save-queue";
import styles from "./fill.module.css";

function label(field: Field) {
  if (field in FIGURE_LABEL) return FIGURE_LABEL[field as keyof typeof FIGURE_LABEL];
  const item = ITEM_LABEL[FIELD_ITEM[field]];
  return field.endsWith("Remarks") ? `Catatan ${item.toLowerCase()}` : item;
}

function show(field: Field, value: FieldValue) {
  if (value === null) return "Kosong";
  if (typeof value === "number") return field.endsWith("Pct") ? formatPercent(value) : formatNumber(value);
  if (typeof value === "string") return value;
  if (value.none) return "Tidak ada";
  return value.points.length ? value.points.map((point, i) => <div key={i}>{point}</div>) : "Kosong";
}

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
    <section className={styles.conflict} role="alert">
      <h2>{label(field)} juga diubah di tempat lain</h2>
      <dl>
        <dt>Di laporan sekarang</dt>
        <dd>{show(field, view.stored[field])}</dd>
        <dt>Isian Anda</dt>
        <dd>{show(field, view.figures[field])}</dd>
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
