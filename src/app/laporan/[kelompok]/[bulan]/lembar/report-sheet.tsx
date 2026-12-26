import { KelancaranFigures } from "@/components/paper/kelancaran";
import { Missing, Paper, PaperHeading, Points, Remark } from "@/components/paper/paper";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import type { SheetView } from "@/lib/data/sheet";
import { FIGURE_LABEL, ITEM_LABEL } from "@/lib/labels";
import { absensi, desaTotals, infaq, sensusTotal } from "@/lib/report/calc";
import { earlierLine, NO_PREVIOUS } from "@/lib/report/compare";
import { sheetSummary, unrecordedText } from "@/lib/report/sheet-text";
import { formatNumber, formatPercent } from "@/lib/report/format";
import { ABSENSI_FIELDS, BULLET_SECTIONS, EXTRA_ITEM, SENSUS_FIELDS, type AbsensiField, type ReportFigures } from "@/lib/report/types";
import { formatDate } from "@/lib/time";
import styles from "./report-sheet.module.css";

type AbsensiPercent = Record<AbsensiField, number | null>;

export function Line({ name, value }: { name: string; value: string }) {
  return (
    <p className={styles.line}>
      <span>{name}</span>
      <strong>{value}</strong>
    </p>
  );
}

/**
 * The four groups of absensi as bars. `before` puts a mark where each stood in the month to compare with. `unit` follows
 * each number.
 */
export function AbsensiBars({ people, percent, before, unit = "orang" }: { people: number[]; percent: AbsensiPercent; before?: AbsensiPercent | null; unit?: string }) {
  return (
    <div className={styles.bars}>
      {ABSENSI_FIELDS.map((field, n) => {
        const mark = before?.[field] ?? null;
        return (
          <div key={field} className={styles.bar}>
            <p>
              <strong>{FIGURE_LABEL[field]}</strong>
              <span>
                {formatNumber(people[n] ?? 0)} {unit}
              </span>
              <strong className={styles.percent}>{formatPercent(percent[field] ?? 0)}</strong>
            </p>
            <div className={styles.track}>
              <span style={{ width: `${percent[field] ?? 0}%` }} />
              {mark !== null && <i style={{ left: `${mark}%` }} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Design A's "Lembar A4": everything one kelompok reported, on one page. */
export function ReportSheet({ sheet, figures, draft }: { sheet: SheetView; figures: ReportFigures; draft: boolean }) {
  const { report, lastMonth, lastYear } = sheet;
  const a = absensi(figures);
  const i = infaq(figures);
  const s = sensusTotal(figures);
  const earlier = [lastMonth, lastYear].filter((c) => c !== null);
  const people = a && [a.hadir, a.terlambat, a.izin, a.tanpaKeterangan];
  const gap = a && unrecordedText(a);
  return (
    <Paper
      large
      title={report.kelompok.name}
      month={report.period.label}
      lead={sheetSummary(figures, lastMonth)}
      draft={draft}
      footer={
        <>
          <span>
            <Icon name="stamp" size="1.25em" />
            {report.approvedAt ? `Disetujui KI, ${formatDate(report.approvedAt, report.kelompok.timezone)}` : "Belum disetujui KI"}
          </span>
          <span>Jumlah orang dihitung dari persentase</span>
        </>
      }
    >
      <KelancaranFigures totals={desaTotals([figures])} />

      <section>
        <div className={styles.headingRow}>
          <PaperHeading icon={ITEM_ICON.absensi}>
            {a ? `Absensi, total ${formatNumber(a.total)} jamaah` : ITEM_LABEL.absensi}
          </PaperHeading>
          {a && lastMonth && (
            <p className={styles.legend}>
              posisi {lastMonth.label}, {formatNumber(lastMonth.figures.totalJamaah ?? 0)} jamaah
            </p>
          )}
        </div>
        {people ? (
          <AbsensiBars people={people} percent={figures} before={lastMonth?.figures} />
        ) : (
          <Missing />
        )}
        {!lastMonth && <p className={styles.before}>{NO_PREVIOUS}</p>}
        {a && lastYear && (
          <p className={styles.before}>
            {lastYear.label}: hadir {formatPercent(lastYear.figures.hadirPct ?? 0)} dari {formatNumber(lastYear.figures.totalJamaah ?? 0)} jamaah
          </p>
        )}
        {(gap || figures.absensiRemarks) && (
          <Remark>
            {gap && <strong>{gap} </strong>}
            {figures.absensiRemarks}
          </Remark>
        )}
      </section>

      <div className={styles.two}>
        <section>
          <PaperHeading icon={ITEM_ICON.infaq}>{ITEM_LABEL.infaq}</PaperHeading>
          {i ? (
            <>
              <Line name="Wajib infaq" value={`${formatNumber(i.wajib)} orang`} />
              <Line name={`Infaq, ${formatNumber(i.infaq)} orang`} value={formatPercent(i.infaqPct)} />
              <Line name={`Tidak infaq, ${formatNumber(i.tidakInfaq)} orang`} value={formatPercent(i.tidakInfaqPct)} />
              {earlier.map((c) => (
                <p key={c.label} className={styles.before}>
                  {c.label}: infaq {formatPercent(c.figures.infaqPct ?? 0)} dari {formatNumber(c.figures.wajibInfaq ?? 0)} orang
                </p>
              ))}
            </>
          ) : (
            <Missing />
          )}
          {figures.infaqRemarks && <Remark>{figures.infaqRemarks}</Remark>}
        </section>
        <section>
          <PaperHeading icon={ITEM_ICON.sensus}>{s === null ? ITEM_LABEL.sensus : `Sensus, total ${formatNumber(s)} jiwa`}</PaperHeading>
          {s === null ? (
            <Missing />
          ) : (
            <>
              {SENSUS_FIELDS.map((field) => (
                <Line key={field} name={FIGURE_LABEL[field]} value={formatNumber(figures[field] ?? 0)} />
              ))}
              {earlier.map((c) => (
                <p key={c.label} className={styles.before}>
                  {earlierLine("sensus", s, sensusTotal(c.figures) ?? 0, c.label)}
                </p>
              ))}
            </>
          )}
          {figures.sensusRemarks && <Remark>{figures.sensusRemarks}</Remark>}
        </section>
      </div>

      <div className={styles.three}>
        {BULLET_SECTIONS.map((section) => (
          <section key={section}>
            <PaperHeading icon={ITEM_ICON[section]}>{ITEM_LABEL[section]}</PaperHeading>
            <Points item={figures[section]} />
          </section>
        ))}
      </div>

      {figures[EXTRA_ITEM].points.length > 0 && (
        <section className={styles.extra}>
          <PaperHeading icon={ITEM_ICON[EXTRA_ITEM]}>{ITEM_LABEL[EXTRA_ITEM]}</PaperHeading>
          <Points item={figures[EXTRA_ITEM]} />
        </section>
      )}
    </Paper>
  );
}
