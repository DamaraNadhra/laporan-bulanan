import clsx from "clsx";
import type { LabelledPoint } from "@/lib/report/merged-points";
import styles from "./merged-points.module.css";

/** From this many points a full-width list goes in two columns. */
const TWO_COLUMNS_FROM = 6;

/** Every point ends with who or when it is from: `Pemasangan lampu di area parkir (Auckland)`. */
export function MergedPoints({ points, wide = false }: { points: LabelledPoint[]; wide?: boolean }) {
  if (points.length === 0) return <p>Tidak ada</p>;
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
