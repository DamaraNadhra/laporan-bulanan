import { kelancaran, type DesaTotals, type Kelancaran } from "@/lib/report/calc";
import { formatNumber, formatPercent } from "@/lib/report/format";
import { Missing } from "./paper";
import styles from "./kelancaran.module.css";

function Figure({ name, value, unit }: { name: string; value: Kelancaran | null; unit: string }) {
  return (
    <div className={styles.figure}>
      <h3>{name}</h3>
      {value ? (
        <p>
          <strong>{value.percent === null ? "–" : formatPercent(value.percent)}</strong>
          <span>
            {formatNumber(value.people)} dari {formatNumber(value.total)}
            {unit}
          </span>
        </p>
      ) : (
        <Missing />
      )}
    </div>
  );
}

/** The two figures the client leads with, for one kelompok or for desa. */
export function KelancaranFigures({ totals }: { totals: DesaTotals }) {
  const { absensi, infaq } = kelancaran(totals);
  return (
    <div className={styles.figures}>
      <Figure name="Kelancaran absensi/sambung" value={absensi} unit=", hadir dan terlambat" />
      <Figure name="Kelancaran infaq" value={infaq} unit=" yang wajib infaq" />
    </div>
  );
}
