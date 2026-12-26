import clsx from "clsx";
import { KelancaranFigures } from "@/components/paper/kelancaran";
import { Missing, Paper, PaperHeading, Papers } from "@/components/paper/paper";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import type { DesaMonth } from "@/lib/data/desa";
import type { DesaTotals } from "@/lib/report/calc";
import { changeFrom } from "@/lib/report/compare";
import { counted, coverage } from "@/lib/report/desa-cells";
import { ITEM_LABEL } from "@/lib/labels";
import { formatNumber } from "@/lib/report/format";
import { mergePoints, type LabelledPoint } from "@/lib/report/merged-points";
import styles from "./desa-sheet.module.css";

/** From this many points a full-width list goes in two columns. */
const TWO_COLUMNS_FROM = 6;
/** Up to this many points on the page there is room for the large title. */
const LARGE_UP_TO = 30;

/** Every point ends with who it is from: `Pemasangan lampu di area parkir (Auckland)`. */
function MergedPoints({ points, wide = false }: { points: LabelledPoint[]; wide?: boolean }) {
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

function People({ sensus, change }: { sensus: NonNullable<DesaTotals["sensus"]>; change: string | null }) {
  const parts = [
    { name: "Dewasa", people: sensus.dewasaLaki + sensus.dewasaWanita, look: styles.dewasa },
    { name: "Generus / muda-mudi", people: sensus.generus, look: styles.generus },
    { name: "Balita", people: sensus.balita, look: styles.balita },
  ];
  return (
    <div className={styles.people}>
      <p className={styles.total}>
        <strong>{formatNumber(sensus.total)}</strong>
        <span>
          Total jamaah
          {change && <span className={styles.change}>{change}</span>}
        </span>
      </p>
      <div>
        <div className={styles.bar} aria-hidden>
          {parts.map((p) => p.people > 0 && <span key={p.name} className={p.look} style={{ flexGrow: p.people }} />)}
        </div>
        <dl className={styles.parts}>
          {parts.map((p) => (
            <div key={p.name}>
              <dt>
                <i className={p.look} aria-hidden />
                {p.name}
              </dt>
              <dd>{formatNumber(p.people)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/** The whole desa on one page, as the client drew it: people, kelancaran, and the points of all kelompok in one list. */
export function DesaSheet({ data }: { data: DesaMonth }) {
  const { totals, rows, lastMonth } = data;
  const sources = rows.flatMap((r) => (r.figures ? [{ label: r.report.kelompok.name, figures: r.figures }] : []));
  const absent = rows.filter((r) => !r.figures).map((r) => r.report.kelompok.name);
  const points = {
    pembangunan: mergePoints(sources, "pembangunan"),
    kendala: mergePoints(sources, "kendala"),
    usulan: mergePoints(sources, "usulan"),
    lainnya: mergePoints(sources, "lainnya"),
  };
  return (
    <Papers>
      <Paper
        large={Object.values(points).flat().length <= LARGE_UP_TO}
        smallest={0.8}
        title={data.name}
        month={data.period.label}
        lead={absent.length ? `${coverage(data)} terhitung. Belum disetujui KI: ${absent.join(", ")}.` : counted(data)}
        footer={
          <>
            <span>
              <Icon name="stamp" size="1.25em" />
              {coverage(data)} sudah disetujui KI
            </span>
            <span>Jumlah orang dihitung dari persentase</span>
          </>
        }
      >
        <section>
          <PaperHeading icon={ITEM_ICON.sensus}>Jumlah jamaah</PaperHeading>
          {totals.sensus ? (
            <People
              sensus={totals.sensus}
              change={lastMonth && changeFrom("sensus", totals.sensus.total, lastMonth.totals?.sensus?.total, lastMonth.label)}
            />
          ) : (
            <Missing />
          )}
        </section>
        <div className={styles.ruled}>
          <KelancaranFigures totals={totals} />
        </div>
        <section>
          <PaperHeading icon={ITEM_ICON.pembangunan}>Update pembangunan</PaperHeading>
          <MergedPoints wide points={points.pembangunan} />
        </section>
        <div className={styles.two}>
          <section>
            <PaperHeading icon={ITEM_ICON.kendala}>Kendala</PaperHeading>
            <MergedPoints points={points.kendala} />
          </section>
          <section>
            <PaperHeading icon={ITEM_ICON.usulan}>Usulan / pertanyaan</PaperHeading>
            <MergedPoints points={points.usulan} />
          </section>
        </div>
        {points.lainnya.length > 0 && (
          <section>
            <PaperHeading icon={ITEM_ICON.lainnya}>{ITEM_LABEL.lainnya}</PaperHeading>
            <MergedPoints wide points={points.lainnya} />
          </section>
        )}
      </Paper>
    </Papers>
  );
}
