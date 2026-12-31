import { TrendGraphs } from "@/components/graph/trend";
import { KelancaranFigures } from "@/components/paper/kelancaran";
import { MergedPoints } from "@/components/paper/merged-points";
import { Halves, Missing, Paper, PaperHeading, Remark } from "@/components/paper/paper";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import type { KelompokPeriod } from "@/lib/data/period-report";
import { FIGURE_LABEL, ITEM_LABEL } from "@/lib/labels";
import { sensusTotal } from "@/lib/report/calc";
import { earlierLine } from "@/lib/report/compare";
import { formatNumber, formatPercent } from "@/lib/report/format";
import { mergePoints } from "@/lib/report/merged-points";
import { coverageText, monthCoverage, noSensusBefore, summed, sumNote } from "@/lib/report/period";
import { monthIn, rangeLabel } from "@/lib/report/range";
import { unrecordedText } from "@/lib/report/sheet-text";
import { trendOf } from "@/lib/report/trend";
import { BULLET_SECTIONS, EXTRA_ITEM, SENSUS_FIELDS, type ReportFigures } from "@/lib/report/types";
import { monthLabel } from "@/lib/time";
import { AbsensiBars, Line } from "../../[month]/sheet/report-sheet";
import sheet from "../../[month]/sheet/report-sheet.module.css";
import styles from "./period-sheet.module.css";

type RemarkField = "absensiRemarks" | "infaqRemarks" | "sensusRemarks";

/** The one-page report over several months: the same parts in the same places, on more pages when the text needs them. */
export function PeriodSheet({ period }: { period: KelompokPeriod }) {
  const { kelompok, range, months, totals, before } = period;
  const { absensi: a, infaq: i, sensus: s } = totals;
  const last = months.at(-1);
  const trend = trendOf(range, [period]);
  const gap = a && unrecordedText(a, true);
  const note = sumNote([period], "bulan");
  const sources = months.map(({ month, figures }) => ({ label: monthIn(range, month), figures }));
  const extra = mergePoints(sources, EXTRA_ITEM);
  const remarks = (field: RemarkField) =>
    sources.map(({ label, figures }: { label: string; figures: ReportFigures }) =>
      figures[field] ? (
        <Remark key={label}>
          <strong>{label}:</strong> {figures[field]}
        </Remark>
      ) : null,
    );
  return (
    <Paper
      large
      smallest={12}
      title={kelompok.name}
      month={rangeLabel(range)}
      lead={coverageText(range, period)}
      footer={
        <>
          <span>
            <Icon name="stamp" size="1.25em" />
            {monthCoverage(range, period)} sudah disetujui
          </span>
          <span>Absensi dan infaq dihitung dari persentase</span>
        </>
      }
    >
      <Halves
        figures={
          <>
            <div>
              <KelancaranFigures totals={totals} />
              {note && <p className={sheet.before}>{note}</p>}
            </div>

            <section>
              <PaperHeading icon={ITEM_ICON.absensi}>{a ? `Absensi, ${summed(a.counted)}` : ITEM_LABEL.absensi.id}</PaperHeading>
              {a ? (
                <AbsensiBars people={[a.hadir, a.terlambat, a.izin, a.tanpaKeterangan]} percent={a} unit={`dari ${formatNumber(a.total)}`} />
              ) : (
                <Missing />
              )}
              {gap && (
                <Remark>
                  <strong>{gap}</strong>
                </Remark>
              )}
              {remarks("absensiRemarks")}
            </section>

            <div className={styles.two}>
              <section>
                <PaperHeading icon={ITEM_ICON.infaq}>{i ? `Infaq, ${summed(i.counted)}` : ITEM_LABEL.infaq.id}</PaperHeading>
                {i ? (
                  <>
                    <Line name="Wajib infaq" value={formatNumber(i.wajib)} />
                    <Line name={`Infaq, ${formatNumber(i.infaq)} dari ${formatNumber(i.wajib)}`} value={formatPercent(i.infaqPct ?? 0)} />
                    <Line name={`Tidak infaq, ${formatNumber(i.tidakInfaq)} dari ${formatNumber(i.wajib)}`} value={formatPercent(i.tidakInfaqPct ?? 0)} />
                  </>
                ) : (
                  <Missing />
                )}
                {remarks("infaqRemarks")}
              </section>
              <section>
                <PaperHeading icon={ITEM_ICON.sensus}>
                  {s && last ? `Sensus ${monthLabel(last.month)}, total ${formatNumber(s.total)} jiwa` : ITEM_LABEL.sensus.id}
                </PaperHeading>
                {s ? (
                  <>
                    {SENSUS_FIELDS.map((field) => (
                      <Line key={field} name={FIGURE_LABEL[field].id} value={formatNumber(s[field])} />
                    ))}
                    <p className={sheet.before}>Jamaah pada bulan terakhir, tidak dijumlah.</p>
                    <p className={styles.change}>
                      {before
                        ? earlierLine("sensus", s.total, sensusTotal(before.figures) ?? 0, `${monthLabel(before.month)}, sebelum periode ini`)
                        : noSensusBefore(range)}
                    </p>
                  </>
                ) : (
                  <Missing />
                )}
                {remarks("sensusRemarks")}
              </section>
            </div>
          </>
        }
        points={
          <>
            {trend && (
              <section>
                <PaperHeading icon="chart-column">Perkembangan per bulan</PaperHeading>
                <TrendGraphs trend={trend} />
              </section>
            )}
            {BULLET_SECTIONS.map((section) => (
              <section key={section}>
                <PaperHeading icon={ITEM_ICON[section]}>{ITEM_LABEL[section].id}</PaperHeading>
                <MergedPoints wide points={mergePoints(sources, section)} />
              </section>
            ))}
            {extra.length > 0 && (
              <section>
                <PaperHeading icon={ITEM_ICON[EXTRA_ITEM]}>{ITEM_LABEL[EXTRA_ITEM].id}</PaperHeading>
                <MergedPoints wide points={extra} />
              </section>
            )}
          </>
        }
      />
    </Paper>
  );
}
