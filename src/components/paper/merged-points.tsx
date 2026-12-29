import clsx from "clsx";
import { NO_POINTS } from "@/lib/labels";
import type { LabelledPoint } from "@/lib/report/merged-points";
import styles from "./merged-points.module.css";

/** From this many points a list goes in two columns when the page is full. */
const TWO_COLUMNS_FROM = 6;

/** Every point ends with who or when it is from: `Rak sepatu sudah dipasang (Auckland)`. */
export function MergedPoints({ points, wide = false }: { points: LabelledPoint[]; wide?: boolean }) {
  if (points.length === 0) return <p>{NO_POINTS.id}.</p>;
  return (
    <ul className={clsx(styles.points, wide && points.length >= TWO_COLUMNS_FROM && styles.columns)}>
      {points.map((p, i) => (
        <li key={i}>
          {p.text} <span className={styles.from}>({p.label})</span>
        </li>
      ))}
    </ul>
  );
}
