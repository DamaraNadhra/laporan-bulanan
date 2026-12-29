import { useT } from "#use-t";
import type { ReactNode } from "react";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { FIGURE_LABEL, ITEM_LABEL, NO_POINTS } from "@/lib/labels";
import { absensi, headcount, infaq, sensusTotal } from "@/lib/report/calc";
import { earlierText, formatFigure, itemHeadline, type Earlier, type FigureKind, peopleText } from "@/lib/report/compare";
import { formatPercent } from "@/lib/report/format";
import { itemsToRead } from "@/lib/report/progress";
import { ABSENSI_FIELDS, SENSUS_FIELDS, type ItemKey, type ReportFigures } from "@/lib/report/types";
import styles from "./report.module.css";

/** The months to compare with. Either can be missing, and either can lack a figure. */
export interface Earliers {
  previous: Earlier | null;
  lastYear: Earlier | null;
}

function Figure({
  name,
  kind,
  value,
  people,
  pick,
  previous,
  lastYear,
}: Earliers & {
  name: string;
  kind: FigureKind;
  value: number | null;
  /** The headcount behind a percentage. */
  people?: number;
  pick: (figures: ReportFigures) => number | null;
}) {
  const t = useT();
  return (
    <div className={styles.figure}>
      <span>
        {name}
        {[previous, lastYear].map((earlier) => {
          const text = earlierText(kind, value, earlier, pick, t);
          return (
            text && (
              <span key={earlier?.name} className={styles.itemNote}>
                {text}
              </span>
            )
          );
        })}
      </span>
      <strong className={styles.figureValue}>
        {value === null ? t("Belum diisi", "Not filled in yet") : formatFigure(kind, value, t)}
        {value !== null && people !== undefined && `, ${peopleText(people, t)}`}
      </strong>
    </div>
  );
}

export function Remarks({ children }: { children: ReactNode }) {
  return (
    <p className={styles.remarks}>
      <Icon name="message-square-text" size={20} />
      <span>{children}</span>
    </p>
  );
}

function ItemBody({ item, figures: r, ...earliers }: Earliers & { item: ItemKey; figures: ReportFigures }) {
  const t = useT();
  if (item === "absensi") {
    const sums = absensi(r);
    return (
      <>
        <Figure name={t(FIGURE_LABEL.totalJamaah)} kind="count" value={r.totalJamaah} pick={(f) => f.totalJamaah} {...earliers} />
        {ABSENSI_FIELDS.map((field) => (
          <Figure
            key={field}
            name={t(FIGURE_LABEL[field])}
            kind="percent"
            value={r[field]}
            people={headcount(r.totalJamaah ?? 0, r[field] ?? 0)}
            pick={(f) => f[field]}
            {...earliers}
          />
        ))}
        {sums && sums.unrecorded > 0 && (
          <div className={styles.figure}>
            <span>{t("Belum tercatat", "Not recorded")}</span>
            <strong>
              {formatPercent(100 - sums.recordedPct, t)}, {peopleText(sums.unrecorded, t)}
            </strong>
          </div>
        )}
        {r.absensiRemarks && <Remarks>{r.absensiRemarks}</Remarks>}
      </>
    );
  }
  if (item === "infaq") {
    const sums = infaq(r);
    return (
      <>
        <Figure name={t("Wajib infaq", "Must give infaq")} kind="count" value={r.wajibInfaq} pick={(f) => f.wajibInfaq} {...earliers} />
        <Figure name={t("Infaq", "Infaq")} kind="percent" value={r.infaqPct} people={sums?.infaq} pick={(f) => f.infaqPct} {...earliers} />
        <Figure
          name={t("Tidak infaq", "Did not give infaq")}
          kind="percent"
          value={sums?.tidakInfaqPct ?? null}
          people={sums?.tidakInfaq}
          pick={(f) => infaq(f)?.tidakInfaqPct ?? null}
          {...earliers}
        />
        {r.infaqRemarks && <Remarks>{r.infaqRemarks}</Remarks>}
      </>
    );
  }
  if (item === "sensus") {
    return (
      <>
        {SENSUS_FIELDS.map((field) => (
          <Figure key={field} name={t(FIGURE_LABEL[field])} kind="sensus" value={r[field]} pick={(f) => f[field]} {...earliers} />
        ))}
        <Figure name={t("Total", "Total")} kind="sensus" value={sensusTotal(r)} pick={sensusTotal} {...earliers} />
        {r.sensusRemarks && <Remarks>{r.sensusRemarks}</Remarks>}
      </>
    );
  }
  if (!r[item].points.length) return <p>{r[item].none ? `${t(NO_POINTS)}.` : t("Belum diisi.", "Not filled in yet.")}</p>;
  return (
    <ul className={styles.points}>
      {r[item].points.map((point, i) => (
        <li key={i}>{point}</li>
      ))}
    </ul>
  );
}

/** The whole report to read. Text is open, figures show their headline and open to the rest. */
export function ReportContents({ figures, ...earliers }: Earliers & { figures: ReportFigures }) {
  const t = useT();
  return itemsToRead(figures).map((item) => {
    const headline = itemHeadline(figures, item, earliers.previous, t);
    const isText = item === "pembangunan" || item === "kendala" || item === "usulan" || item === "lainnya";
    return (
      <details key={item} className={styles.item} open={isText && figures[item].points.length > 0}>
        <summary data-wash>
          <Icon name={ITEM_ICON[item]} size={20} />
          <span className={styles.itemName}>{t(ITEM_LABEL[item])}</span>
          <span className={styles.itemValue}>
            <strong className={headline ? undefined : styles.todo}>{headline?.value ?? t("Belum diisi", "Not filled in yet")}</strong>
            {headline?.note && <span className={styles.itemNote}>{headline.note}</span>}
          </span>
          <span className={styles.chevron}>
            <Icon name="chevron-down" size={20} />
          </span>
        </summary>
        <div className={styles.itemBody}>
          <ItemBody item={item} figures={figures} {...earliers} />
        </div>
      </details>
    );
  });
}
