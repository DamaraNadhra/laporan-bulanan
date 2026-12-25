import { KelancaranFigures } from "@/components/paper/kelancaran";
import { MergedPoints } from "@/components/paper/merged-points";
import { Missing, Paper, PaperHeading, Remark } from "@/components/paper/paper";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import type { KelompokPeriod } from "@/lib/data/period-report";
import { FIGURE_LABEL, ITEM_LABEL } from "@/lib/labels";
import { sensusTotal } from "@/lib/report/calc";
import { earlierLine } from "@/lib/report/compare";
import { formatNumber, formatPercent } from "@/lib/report/format";
import { mergePoints } from "@/lib/report/merged-points";
import { coverageText, monthCoverage, noSensusBefore, recorded } from "@/lib/report/period";
import { monthIn, rangeLabel } from "@/lib/report/range";
import { unrecordedText } from "@/lib/report/sheet-text";
import { BULLET_SECTIONS, SENSUS_FIELDS, type ReportFigures } from "@/lib/report/types";
import { monthLabel } from "@/lib/time";
import { AbsensiBars, Line } from "../../[bulan]/lembar/report-sheet";
import sheet from "../../[bulan]/lembar/report-sheet.module.css";
import styles from "./period-sheet.module.css";

type RemarkField = "absensiRemarks" | "infaqRemarks" | "sensusRemarks";

/** The one-page report over several months: the same parts in the same places, on more pages when the text needs them. */
export function PeriodSheet({ period }: { period: KelompokPeriod }) {
  const { kelompok, range, months, totals, before } = period;
  const { absensi: a, infaq: i, sensus: s } = totals;
  const last = months.at(-1);
  const gap = a && unrecordedText(recorded(a));
  const sources = months.map(({ month, figures }) => ({ label: monthIn(range, month), figures }));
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
      smallest={0.8}
      title={kelompok.name}
      month={rangeLabel(range)}
      lead={coverageText(range, period)}
      footer={
        <>
          <span>
            <Icon name="stamp" size="1.25em" />
            {monthCoverage(range, period)} disetujui KI
          </span>
          <span>Jumlah orang dihitung dari persentase</span>
        </>
      }
    >
      <KelancaranFigures totals={totals} />

      <section>
        <PaperHeading icon={ITEM_ICON.absensi}>
          {a ? `Absensi, jumlah ${formatNumber(a.total)} jamaah dalam ${a.counted} bulan` : ITEM_LABEL.absensi}
        </PaperHeading>
        {a ? (
          <>
            <AbsensiBars people={[a.hadir, a.terlambat, a.izin, a.tanpaKeterangan]} percent={a} />
            <p className={sheet.before}>Orang yang sama terhitung lagi setiap bulan.</p>
          </>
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

      <div className={sheet.two}>
        <section>
          <PaperHeading icon={ITEM_ICON.infaq}>{i ? `Infaq, jumlah ${i.counted} bulan` : ITEM_LABEL.infaq}</PaperHeading>
          {i ? (
            <>
              <Line name="Wajib infaq" value={`${formatNumber(i.wajib)} orang`} />
              <Line name={`Infaq, ${formatNumber(i.infaq)} orang`} value={formatPercent(i.infaqPct ?? 0)} />
              <Line name={`Tidak infaq, ${formatNumber(i.tidakInfaq)} orang`} value={formatPercent(i.tidakInfaqPct ?? 0)} />
            </>
          ) : (
            <Missing />
          )}
          {remarks("infaqRemarks")}
        </section>
        <section>
          <PaperHeading icon={ITEM_ICON.sensus}>
            {s && last ? `Sensus ${monthLabel(last.month)}, total ${formatNumber(s.total)} jiwa` : ITEM_LABEL.sensus}
          </PaperHeading>
          {s ? (
            <>
              {SENSUS_FIELDS.map((field) => (
                <Line key={field} name={FIGURE_LABEL[field]} value={formatNumber(s[field])} />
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

      <div className={`${sheet.three} ${styles.lists}`}>
        {BULLET_SECTIONS.map((section) => (
          <section key={section}>
            <PaperHeading icon={ITEM_ICON[section]}>{ITEM_LABEL[section]}</PaperHeading>
            <MergedPoints points={mergePoints(sources, section)} />
          </section>
        ))}
      </div>
    </Paper>
  );
}
