import { formatFigure } from "@/lib/report/compare";
import { GRAPH_FIGURES, type GraphKey, type KelompokComparison } from "@/lib/report/trend";
import { Draw } from "./draw";
import { GRAPH_LABEL } from "./trend";
import styles from "./comparison.module.css";

/** The kelompok of a desa below each other: a bar for hadir, infaq and the number of people, with the figure above it. */
export function KelompokBars({ comparison: { rows, desa } }: { comparison: KelompokComparison }) {
  const most = Math.max(1, ...rows.map((r) => r.values?.jamaah ?? 0));
  const cell = (key: GraphKey, kind: "percent" | "sensus", value: number | null, row: number, total = false) => (
    <td key={key}>
      <div className={styles.cell}>
        <strong>{value === null ? "–" : formatFigure(kind, value)}</strong>
        {value !== null && !(total && kind === "sensus") && (
          <span className={styles.track} data-kind={kind} aria-hidden>
            <span data-grow className={total ? styles.total : styles.bar} style={{ width: `${(value / (kind === "percent" ? 100 : most)) * 100}%`, "--delay": `${row * 40}ms` } as React.CSSProperties} />
            {!total && kind === "percent" && desa[key] !== null && <i style={{ left: `${desa[key]}%` }} />}
          </span>
        )}
      </div>
    </td>
  );
  return (
    <Draw className={styles.graph}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Kelompok</th>
            {GRAPH_FIGURES.map(({ key }) => (
              <th key={key} scope="col">
                {GRAPH_LABEL[key]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ name, values }, n) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {values ? (
                GRAPH_FIGURES.map(({ key, kind }) => cell(key, kind, values[key], n))
              ) : (
                <td colSpan={GRAPH_FIGURES.length} className={styles.absent}>
                  Belum disetujui KI
                </td>
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Desa</th>
            {GRAPH_FIGURES.map(({ key, kind }) => cell(key, kind, desa[key], rows.length, true))}
          </tr>
        </tfoot>
      </table>
      <p className={styles.note}>
        <i aria-hidden /> angka desa
      </p>
    </Draw>
  );
}
