import { KelancaranFigures } from "@/components/paper/kelancaran";
import { Halves, Missing, Paper, PaperHeading, Points, Remark } from "@/components/paper/paper";
import { People } from "@/components/paper/people";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import type { SheetView } from "@/lib/data/sheet";
import { FIGURE_LABEL, ITEM_LABEL, ROLE_LABEL } from "@/lib/labels";
import { absensi, desaTotals, infaq, sensusTotal } from "@/lib/report/calc";
import { earlierLine, NO_PREVIOUS } from "@/lib/report/compare";
import { sheetSummary, unrecordedText } from "@/lib/report/sheet-text";
import { formatNumber, formatPercent } from "@/lib/report/format";
import { ABSENSI_FIELDS, BULLET_SECTIONS, EXTRA_ITEM, type AbsensiField, type ReportFigures } from "@/lib/report/types";
import { formatDate } from "@/lib/time";
import styles from "./report-sheet.module.css";
import { SignatureDrawing } from "./signature-drawing";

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
              <strong>{FIGURE_LABEL[field].id}</strong>
              <span>
                {formatNumber(people[n] ?? 0)} {unit}
              </span>
              <strong className={styles.percent}>{formatPercent(percent[field] ?? 0)}</strong>
            </p>
            <div className={styles.track}>
              <span data-grow style={{ width: `${percent[field] ?? 0}%` }} />
              {mark !== null && <i style={{ left: `${mark}%` }} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Everything one kelompok reported, on one page. It opens the way the client drew his own report, like the desa sheet. `data-part` is where the list beside it points. */
export function ReportSheet({ sheet, figures, draft }: { sheet: SheetView; figures: ReportFigures; draft: boolean }) {
  const { report, signed, lastMonth, lastYear } = sheet;
  const a = absensi(figures);
  const i = infaq(figures);
  const totals = desaTotals([figures]);
  const earlier = [lastMonth, lastYear].filter((c) => c !== null);
  const earlierPeople = earlier.map((c) => earlierLine("sensus", totals.sensus?.total ?? null, sensusTotal(c.figures) ?? 0, c.label));
  const people = a && [a.hadir, a.terlambat, a.izin, a.tanpaKeterangan];
  const gap = a && unrecordedText(a);
  const by = ROLE_LABEL[signed?.role ?? "ki"].id;
  const approval = (
    <span className={styles.approval}>
      <Icon name="stamp" size="1.25em" />
      {report.approvedAt ? `Disetujui ${by}, ${formatDate(report.approvedAt, report.kelompok.timezone)}` : "Belum disetujui KI"}
    </span>
  );
  return (
    <Paper
      large
      title={report.kelompok.name}
      month={report.period.label}
      lead={sheetSummary(figures, lastMonth)}
      draft={draft}
      footer={
        <>
          {!signed && approval}
          <span className={styles.rounded}>Jumlah orang dihitung dari persentase</span>
        </>
      }
    >
      <Halves
        figures={
          <>
            <section data-part="sensus" className={styles.figures}>
              <PaperHeading icon={ITEM_ICON.sensus}>Jumlah jamaah</PaperHeading>
              {totals.sensus ? <People split sensus={totals.sensus} changes={earlierPeople} /> : <Missing />}
              {figures.sensusRemarks && <Remark>{figures.sensusRemarks}</Remark>}
            </section>

            <div className={styles.ruled}>
              <KelancaranFigures totals={totals} />
            </div>

            <section data-part="absensi" className={styles.figures}>
              <div className={styles.headingRow}>
                <PaperHeading icon={ITEM_ICON.absensi}>
                  {a ? `Absensi, total ${formatNumber(a.total)} jamaah` : ITEM_LABEL.absensi.id}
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
              {!lastMonth && <p className={styles.before}>{NO_PREVIOUS.id}</p>}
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

            <section data-part="infaq" className={styles.figures}>
              <PaperHeading icon={ITEM_ICON.infaq}>{i ? `Infaq, ${formatNumber(i.wajib)} orang wajib infaq` : ITEM_LABEL.infaq.id}</PaperHeading>
              {i ? (
                <div className={styles.lines}>
                  <Line name={`Infaq, ${formatNumber(i.infaq)} orang`} value={formatPercent(i.infaqPct)} />
                  <Line name={`Tidak infaq, ${formatNumber(i.tidakInfaq)} orang`} value={formatPercent(i.tidakInfaqPct)} />
                  {earlier.map((c) => (
                    <p key={c.label} className={styles.before}>
                      {c.label}: infaq {formatPercent(c.figures.infaqPct ?? 0)} dari {formatNumber(c.figures.wajibInfaq ?? 0)} orang
                    </p>
                  ))}
                </div>
              ) : (
                <Missing />
              )}
              {figures.infaqRemarks && <Remark>{figures.infaqRemarks}</Remark>}
            </section>
          </>
        }
        points={
          <>
            {BULLET_SECTIONS.map((section) => (
              <section key={section} data-part={section}>
                <PaperHeading icon={ITEM_ICON[section]}>{ITEM_LABEL[section].id}</PaperHeading>
                <Points item={figures[section]} />
              </section>
            ))}
            {figures[EXTRA_ITEM].points.length > 0 && (
              <section data-part={EXTRA_ITEM}>
                <PaperHeading icon={ITEM_ICON[EXTRA_ITEM]}>{ITEM_LABEL[EXTRA_ITEM].id}</PaperHeading>
                <Points item={figures[EXTRA_ITEM]} />
              </section>
            )}
            {signed && (
              <div className={styles.signed}>
                <SignatureDrawing signature={signed.signature} by={by} />
                <strong>{signed.name}</strong>
                {approval}
              </div>
            )}
          </>
        }
      />
    </Paper>
  );
}
