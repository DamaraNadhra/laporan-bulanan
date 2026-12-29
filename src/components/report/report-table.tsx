import { useT } from "#use-t";
import clsx from "clsx";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { FIGURE_LABEL, ITEM_LABEL, NO_POINTS } from "@/lib/labels";
import { absensi, headcount, infaq, sensusTotal } from "@/lib/report/calc";
import { changeText, formatFigure, type Earlier, type FigureKind, peopleText, soulsText } from "@/lib/report/compare";
import { formatNumber, formatPercent } from "@/lib/report/format";
import { itemsToRead } from "@/lib/report/progress";
import { ABSENSI_FIELDS, SENSUS_FIELDS, type ItemKey, type ReportFigures } from "@/lib/report/types";
import type { WarningField } from "@/lib/report/warnings";
import { Remarks, type Earliers } from "./contents";
import styles from "./report-table.module.css";

interface Line {
  key: string;
  name: string;
  kind: FigureKind;
  pick: (figures: ReportFigures) => number | null;
  people?: number;
}

/**
 * Desktop only: the whole report the KI reads, every figure on a line with the months before it, and what was written
 * beside them. A phone has the same in `ReportContents`, to open part by part.
 */
export function ReportTable({ figures: r, previous, lastYear, monthName, flagged }: Earliers & { figures: ReportFigures; monthName: string; flagged: WarningField[] }) {
  const t = useT();
  const sums = { absensi: absensi(r), infaq: infaq(r) };
  const parts: { item: "absensi" | "infaq" | "sensus"; remarks: string | null; lines: Line[] }[] = [
    {
      item: "absensi",
      remarks: r.absensiRemarks,
      lines: [
        { key: "totalJamaah", name: t(FIGURE_LABEL.totalJamaah), kind: "count", pick: (f) => f.totalJamaah },
        ...ABSENSI_FIELDS.map((field): Line => ({ key: field, name: t(FIGURE_LABEL[field]), kind: "percent", pick: (f) => f[field], people: headcount(r.totalJamaah ?? 0, r[field] ?? 0) })),
      ],
    },
    {
      item: "infaq",
      remarks: r.infaqRemarks,
      lines: [
        { key: "wajibInfaq", name: t("Wajib infaq", "Must give infaq"), kind: "count", pick: (f) => f.wajibInfaq },
        { key: "infaqPct", name: t("Infaq", "Infaq"), kind: "percent", pick: (f) => f.infaqPct, people: sums.infaq?.infaq },
        { key: "tidakInfaq", name: t("Tidak infaq", "Did not give infaq"), kind: "percent", pick: (f) => infaq(f)?.tidakInfaqPct ?? null, people: sums.infaq?.tidakInfaq },
      ],
    },
    {
      item: "sensus",
      remarks: r.sensusRemarks,
      lines: [
        ...SENSUS_FIELDS.map((field): Line => ({ key: field, name: t(FIGURE_LABEL[field]), kind: "sensus", pick: (f) => f[field] })),
        { key: "sensusTotal", name: t("Total", "Total"), kind: "sensus", pick: sensusTotal },
      ],
    },
  ];
  const before = [previous, lastYear].filter((e): e is Earlier => e !== null);
  const written = itemsToRead(r).filter((item): item is Exclude<ItemKey, "absensi" | "infaq" | "sensus"> => !["absensi", "infaq", "sensus"].includes(item));
  const heading = (item: ItemKey) => (
    <span className={styles.heading}>
      <Icon name={ITEM_ICON[item]} size={20} />
      {t(ITEM_LABEL[item])}
    </span>
  );
  return (
    <div className={styles.halves}>
      <table className={styles.table}>
        <thead>
          <tr>
            <td />
            <th scope="col" colSpan={2}>
              {monthName}
            </th>
            {before.map((e) => (
              <th key={e.name} scope="col">
                {e.name}
              </th>
            ))}
            {previous && <th scope="col">{t("Selisih", "Change")}</th>}
          </tr>
        </thead>
        {parts.map(({ item, remarks, lines }) => (
          <tbody key={item}>
            <tr>
              <th scope="rowgroup" colSpan={4 + before.length} className={styles.part}>
                {heading(item)}
              </th>
            </tr>
            {lines.map(({ key, name, kind, pick, people }) => {
              const value = pick(r);
              const from = previous && pick(previous.figures);
              const flag = flagged.some((f) => f === key);
              return (
                <tr key={key}>
                  <th scope="row">{name}</th>
                  <td className={styles.now}>{value === null ? "–" : formatFigure(kind, value, t)}</td>
                  <td className={styles.quiet}>{value !== null && (people !== undefined ? peopleText(people, t) : kind === "sensus" ? soulsText(value, t).replace(formatNumber(value, t), "").trim() : t("orang", "people"))}</td>
                  {before.map((e) => {
                    const n = pick(e.figures);
                    return <td key={e.name}>{n === null ? "–" : formatFigure(kind, n, t)}</td>;
                  })}
                  {previous && <td className={clsx(styles.quiet, flag && styles.flagged)}>{changeText(kind, value, from, t)}</td>}
                </tr>
              );
            })}
            {item === "absensi" && sums.absensi && sums.absensi.unrecorded > 0 && (
              <tr>
                <th scope="row">{t("Belum tercatat", "Not recorded")}</th>
                <td className={clsx(styles.now, styles.flagged)}>{formatPercent(100 - sums.absensi.recordedPct, t)}</td>
                <td className={styles.quiet}>{peopleText(sums.absensi.unrecorded, t)}</td>
              </tr>
            )}
            {remarks && (
              <tr>
                <td colSpan={4 + before.length} className={styles.remarks}>
                  <Remarks>{remarks}</Remarks>
                </td>
              </tr>
            )}
          </tbody>
        ))}
      </table>
      <div className={styles.written}>
        {written.map((item) => (
          <section key={item}>
            <h3>{heading(item)}</h3>
            {r[item].points.length > 0 ? (
              <ul>
                {r[item].points.map((point, i) => (
                  <li key={i}>{point}</li>
                ))}
              </ul>
            ) : (
              <p>{r[item].none ? `${t(NO_POINTS)}.` : t("Belum diisi.", "Not filled in yet.")}</p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
