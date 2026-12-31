import { KelompokBars } from "@/components/graph/comparison";
import { TrendGraphs } from "@/components/graph/trend";
import { KelancaranFigures } from "@/components/paper/kelancaran";
import { MergedPoints } from "@/components/paper/merged-points";
import { Halves, Missing, Paper, PaperHeading, Papers } from "@/components/paper/paper";
import { People } from "@/components/paper/people";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import type { DesaMonth } from "@/lib/data/desa";
import type { DesaTotals } from "@/lib/report/calc";
import { changeFrom } from "@/lib/report/compare";
import { counted, coverage } from "@/lib/report/desa-cells";
import { ADDED_BY_DESA, ITEM_LABEL } from "@/lib/labels";
import type { BulletSection } from "@/lib/db/schema";
import { mergePoints, type LabelledPoint, type PointSource } from "@/lib/report/merged-points";
import type { KelompokComparison, Trend } from "@/lib/report/trend";
import { BULLET_SECTIONS, EXTRA_ITEM } from "@/lib/report/types";
import styles from "./desa-sheet.module.css";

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
  /** What the desa added to them after the approval, below the points of the reports. Only for one month. */
  added?: (LabelledPoint & { section: BulletSection })[];
  /** Shown only over several months: in one month they are in the report per item. */
  remarks?: LabelledPoint[];
  /** Only over several months too: one month has to fit on one page, and has its comparison below the board. */
  trend?: Trend | null;
  comparison?: KelompokComparison | null;
}

/** The whole desa on one page, as the client drew it: people, kelancaran, and the points of all kelompok in one list. */
export function DesaPaper({ content }: { content: DesaSheetContent }) {
  const { totals, sources, added = [], remarks = [], peopleNotes = [] } = content;
  const pointsOf = (section: BulletSection) => [...mergePoints(sources, section), ...added.filter((a) => a.section === section)];
  const extra = pointsOf(EXTRA_ITEM);
  return (
    <Papers>
      <Paper
        large
        smallest={12}
        title={content.name}
        month={content.period}
        lead={content.lead}
        footer={
          <>
            <span>
              <Icon name="stamp" size="1.25em" />
              {content.coverage} sudah disetujui
            </span>
            <span>{content.figuresNote ? "Absensi dan infaq" : "Jumlah orang"} dihitung dari persentase</span>
          </>
        }
      >
        <Halves
          figures={
            <>
              <section>
                <PaperHeading icon={ITEM_ICON.sensus}>{content.peopleOf ? `Jumlah jamaah ${content.peopleOf}` : "Jumlah jamaah"}</PaperHeading>
                {totals.sensus ? <People sensus={totals.sensus} changes={content.change ? [content.change] : []} /> : <Missing />}
                {peopleNotes.length > 0 && <p className={styles.note}>{peopleNotes.join(" ")}</p>}
              </section>
              <div className={styles.ruled}>
                <KelancaranFigures totals={totals} />
                {content.figuresNote && <p className={styles.note}>{content.figuresNote}</p>}
              </div>
              {content.trend && (
                <section>
                  <PaperHeading icon="chart-column">Perkembangan per bulan</PaperHeading>
                  <TrendGraphs trend={content.trend} />
                </section>
              )}
              {content.comparison && (
                <section>
                  <PaperHeading icon="chart-column">Perbandingan kelompok</PaperHeading>
                  <KelompokBars comparison={content.comparison} />
                </section>
              )}
            </>
          }
          points={
            <>
              {remarks.length > 0 && (
                <section>
                  <PaperHeading icon={ITEM_ICON.absensi}>Catatan absensi</PaperHeading>
                  <MergedPoints wide points={remarks} />
                </section>
              )}
              {BULLET_SECTIONS.map((section) => (
                <section key={section}>
                  <PaperHeading icon={ITEM_ICON[section]}>{ITEM_LABEL[section].id}</PaperHeading>
                  <MergedPoints wide points={pointsOf(section)} />
                </section>
              ))}
              {extra.length > 0 && (
                <section>
                  <PaperHeading icon={ITEM_ICON[EXTRA_ITEM]}>{ITEM_LABEL[EXTRA_ITEM].id}</PaperHeading>
                  <MergedPoints wide points={extra} />
                </section>
              )}
              {added.length > 0 && <p className={styles.addedNote}>{ADDED_NOTE}</p>}
            </>
          }
        />
      </Paper>
    </Papers>
  );
}

/** Below points of the desa, wherever they stand beside those of a report. */
export const ADDED_NOTE = `Poin bertanda “${ADDED_BY_DESA}” ditulis desa sesudahnya, bukan bagian dari laporan yang disetujui.`;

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
        added: rows.flatMap((r) => r.additions.map(({ section, text }) => ({ section, text, label: `${r.report.kelompok.name}, ${ADDED_BY_DESA}` }))),
      }}
    />
  );
}
