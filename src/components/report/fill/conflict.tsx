"use client";

import { useT } from "#use-t";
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
  const t = useT();
  const joint = joined(view.figures[field], view.stored[field]);
  return (
    <section data-appear className={styles.conflict} role="alert">
      <h2>{fieldLabel(field, t)} {t("juga diubah di tempat lain", "was also changed somewhere else")}</h2>
      <dl>
        <dt>{t("Di laporan sekarang", "In the report now")}</dt>
        <dd>{fieldText(field, view.stored[field], t)}</dd>
        <dt>{t("Isian Anda", "What you typed")}</dt>
        <dd>{fieldText(field, view.figures[field], t)}</dd>
      </dl>
      <div className={styles.conflictButtons}>
        {joint && (
          <Button
            onClick={() => {
              queue.set(field, joint);
              queue.resolve(field, "mine");
            }}
          >
            {t("Gabungkan", "Combine")}
          </Button>
        )}
        <Button tone="outline" onClick={() => queue.resolve(field, "stored")}>
          {t("Pakai yang di laporan", "Use the one in the report")}
        </Button>
        <Button tone="outline" onClick={() => queue.resolve(field, "mine")}>
          {t("Pakai isian saya", "Use mine")}
        </Button>
      </div>
    </section>
  );
}
