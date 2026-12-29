import { both, indonesian, type Text, type Translate } from "@/lib/language";
import clsx from "clsx";
import { formatFigure } from "@/lib/report/compare";
import { monthIn } from "@/lib/report/range";
import { GRAPH_FIGURES, type GraphKey, type Trend, type TrendMonth } from "@/lib/report/trend";
import { monthName } from "@/lib/time";
import { Draw } from "./draw";
import styles from "./trend.module.css";

export const GRAPH_LABEL: Record<GraphKey, Text> = { hadir: both("Hadir", "Present"), infaq: both("Infaq", "Infaq"), jamaah: both("Jumlah jamaah", "Number of members") };

/** Up to this many months the three graphs fit beside each other. */
const BESIDE_UP_TO = 6;

/** Hadir, infaq and the number of people from month to month: a column for every month, with its figure above it. */
export function TrendGraphs({ trend, t = indonesian }: { trend: Trend; t?: Translate }) {
  const { months, kelompok } = trend;
  const partly = months.some((m) => m.counted > 0 && m.counted < kelompok);
  const empty = months.some((m) => m.counted === 0);
  return (
    <div className={styles.graphs}>
      <Draw className={clsx(styles.figures, months.length > BESIDE_UP_TO && styles.long)}>
        {GRAPH_FIGURES.map(({ key, kind }) => (
          <Columns key={key} t={t} name={t(GRAPH_LABEL[key])} trend={trend} change={trend.changes[key]} pick={(m) => m.values[key]} kind={kind} />
        ))}
      </Draw>
      {(empty || partly) && (
        <p className={styles.note}>
          {[
            empty && t("Kotak putus-putus: belum disetujui KI.", "Dashed box: not approved by the KI yet."),
            partly && t(`Angka seperti 3/${kelompok} berarti laporan 3 dari ${kelompok} kelompok sudah disetujui KI bulan itu. Untuk jumlah jamaah, kelompok lainnya memakai bulan terakhirnya.`, `A figure like 3/${kelompok} means the KI has approved the reports of 3 of the ${kelompok} kelompok for that month. For the number of members, the other kelompok use their last month.`),
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      )}
    </div>
  );
}

function Columns({
  t,
  name,
  trend: { range, months, kelompok },
  change,
  pick,
  kind,
}: {
  t: Translate;
  name: string;
  trend: Trend;
  change: string | null;
  pick: (m: TrendMonth) => number | null;
  kind: "percent" | "sensus";
}) {
  const top = kind === "percent" ? 100 : Math.max(1, ...months.map((m) => pick(m) ?? 0));
  const years = range.from.year !== range.to.year;
  const last = months.findLast((m) => pick(m) !== null);
  return (
    <figure className={styles.figure}>
      <figcaption>
        <strong>{name}</strong>
        {change && <span>{change}</span>}
      </figcaption>
      <ol className={styles.columns} data-kind={kind}>
        {months.map((m, n) => {
          const value = pick(m);
          const partly = m.counted > 0 && m.counted < kelompok;
          return (
            <li key={`${m.month.year}-${m.month.month}`}>
              <span className="unseen">
                {monthIn(range, m.month, t)}: {value === null ? t("belum disetujui KI", "not approved by the KI yet") : `${formatFigure(kind, value, t)}${kind === "sensus" ? ` ${t("jiwa", "people")}` : ""}`}
                {partly && t(`, ${m.counted} dari ${kelompok} kelompok`, `, ${m.counted} of ${kelompok} kelompok`)}
              </span>
              <span className={styles.value} aria-hidden>
                {value === null ? "–" : formatFigure(kind, value, t)}
              </span>
              <span className={styles.room} data-empty={value === null || undefined} aria-hidden>
                {value !== null && <span data-grow="up" className={clsx(styles.column, m === last && styles.last)} style={{ height: `${(value / top) * 100}%`, "--delay": `${Math.min(n, 11) * 28}ms` } as React.CSSProperties} />}
              </span>
              <span className={styles.month} aria-hidden>
                {monthName(m.month.month, t).slice(0, 3)}
                {years && (n === 0 || m.month.month === 1) && <span>{m.month.year}</span>}
                {partly && (
                  <span>
                    {m.counted}/{kelompok}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
