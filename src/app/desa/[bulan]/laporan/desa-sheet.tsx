import { KelancaranFigures } from "@/components/paper/kelancaran";
import { MergedPoints } from "@/components/paper/merged-points";
import { Missing, Paper, PaperHeading, Papers } from "@/components/paper/paper";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import type { DesaMonth } from "@/lib/data/desa";
import type { DesaTotals } from "@/lib/report/calc";
import { changeFrom } from "@/lib/report/compare";
import { counted, coverage } from "@/lib/report/desa-cells";
import { ITEM_LABEL } from "@/lib/labels";
import { formatNumber } from "@/lib/report/format";
import { mergePoints, type LabelledPoint, type PointSource } from "@/lib/report/merged-points";
import styles from "./desa-sheet.module.css";

/** Up to this many points on the page there is room for the large title. */
const LARGE_UP_TO = 30;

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

/** What the desa sheet shows, for one month or for several. */
export interface DesaSheetContent {
  name: string;
  /** `Maret 2027`, or `Januari–Maret 2027`. */
  period: string;
  /** What counts, and who is missing. */
  lead: string;
  /** `3 dari 5 kelompok` */
  coverage: string;
  totals: DesaTotals;
  /** The month the number of people is from, when that is not the period itself. */
  peopleOf?: string;
  /** How the number of people changed. */
  change: string | null;
  peopleNotes?: string[];
  /** What absensi and infaq add up, when that is more than one month. */
  figuresNote?: string | null;
  /** The reports in the order of their points, each with the name that goes after them. */
  sources: PointSource[];
  /** Shown only over several months: in one month they are in the report per item. */
  remarks?: LabelledPoint[];
}

/** The whole desa on one page, as the client drew it: people, kelancaran, and the points of all kelompok in one list. */
export function DesaPaper({ content }: { content: DesaSheetContent }) {
  const { totals, sources, remarks = [], peopleNotes = [] } = content;
  const points = {
    pembangunan: mergePoints(sources, "pembangunan"),
    kendala: mergePoints(sources, "kendala"),
    usulan: mergePoints(sources, "usulan"),
    lainnya: mergePoints(sources, "lainnya"),
  };
  return (
    <Papers>
      <Paper
        large={Object.values(points).flat().length + remarks.length <= LARGE_UP_TO}
        smallest={0.8}
        title={content.name}
        month={content.period}
        lead={content.lead}
        footer={
          <>
            <span>
              <Icon name="stamp" size="1.25em" />
              {content.coverage} sudah disetujui KI
            </span>
            <span>{content.figuresNote ? "Absensi dan infaq" : "Jumlah orang"} dihitung dari persentase</span>
          </>
        }
      >
        <section>
          <PaperHeading icon={ITEM_ICON.sensus}>{content.peopleOf ? `Jumlah jamaah ${content.peopleOf}` : "Jumlah jamaah"}</PaperHeading>
          {totals.sensus ? <People sensus={totals.sensus} change={content.change} /> : <Missing />}
          {peopleNotes.length > 0 && <p className={styles.note}>{peopleNotes.join(" ")}</p>}
        </section>
        <div className={styles.ruled}>
          <KelancaranFigures totals={totals} />
          {content.figuresNote && <p className={styles.note}>{content.figuresNote}</p>}
        </div>
        {remarks.length > 0 && (
          <section>
            <PaperHeading icon={ITEM_ICON.absensi}>Catatan absensi</PaperHeading>
            <MergedPoints wide points={remarks} />
          </section>
        )}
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

/** One month of the desa. */
export function DesaSheet({ data }: { data: DesaMonth }) {
  const { totals, rows, lastMonth } = data;
  const absent = rows.filter((r) => !r.figures).map((r) => r.report.kelompok.name);
  return (
    <DesaPaper
      content={{
        name: data.name,
        period: data.period.label,
        lead: absent.length ? `${coverage(data)} terhitung. Belum disetujui KI: ${absent.join(", ")}.` : counted(data),
        coverage: coverage(data),
        totals,
        change: totals.sensus && lastMonth && changeFrom("sensus", totals.sensus.total, lastMonth.totals?.sensus?.total, lastMonth.label),
        sources: rows.flatMap((r) => (r.figures ? [{ label: r.report.kelompok.name, figures: r.figures }] : [])),
      }}
    />
  );
}
