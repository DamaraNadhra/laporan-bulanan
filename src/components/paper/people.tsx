import clsx from "clsx";
import type { DesaTotals } from "@/lib/report/calc";
import { formatNumber } from "@/lib/report/format";
import styles from "./people.module.css";

/** How many people there are, large, with a bar of who they are. `split` also names the men and women among the adults. */
export function People({ sensus, changes, split = false }: { sensus: NonNullable<DesaTotals["sensus"]>; changes: string[]; split?: boolean }) {
  const parts = [
    {
      name: "Dewasa",
      people: sensus.dewasaLaki + sensus.dewasaWanita,
      look: styles.dewasa,
      detail: split && `${formatNumber(sensus.dewasaLaki)} laki-laki, ${formatNumber(sensus.dewasaWanita)} wanita`,
    },
    { name: "Generus / muda-mudi", people: sensus.generus, look: styles.generus },
    { name: "Balita", people: sensus.balita, look: styles.balita },
  ];
  return (
    <div className={clsx(styles.people, split && styles.split)}>
      <p className={styles.total}>
        <strong>{formatNumber(sensus.total)}</strong>
        <span>
          Total jamaah
          {changes.map((change) => (
            <span key={change} className={styles.change}>
              {change}
            </span>
          ))}
        </span>
      </p>
      <div>
        <div data-grow className={styles.bar} aria-hidden>
          {parts.map((p) => p.people > 0 && <span key={p.name} className={p.look} style={{ flexGrow: p.people }} />)}
        </div>
        <dl className={styles.parts}>
          {parts.map((p) => (
            <div key={p.name}>
              <dt>
                <i className={p.look} aria-hidden />
                <span>
                  {p.name}
                  {p.detail && <span className={styles.detail}>{p.detail}</span>}
                </span>
              </dt>
              <dd>{formatNumber(p.people)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
