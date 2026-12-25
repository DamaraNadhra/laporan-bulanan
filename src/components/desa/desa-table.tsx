import clsx from "clsx";
import { Fragment, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import type { DesaMonth, DesaRow } from "@/lib/data/desa";
import type { BulletSection } from "@/lib/db/schema";
import { FIGURE_LABEL } from "@/lib/labels";
import { boardStatus, boardSteps } from "@/lib/report/board";
import type { DesaTotals } from "@/lib/report/calc";
import { coverage, earlierLines, pointCount, rowSource, totalSource, type CellSource } from "@/lib/report/desa-cells";
import { formatNumber, formatPercent } from "@/lib/report/format";
import { SENSUS_FIELDS, type ReportFigures } from "@/lib/report/types";
import { StepMark } from "./step-mark";
import styles from "./desa-table.module.css";

export interface Column {
  label: string;
  /** With an icon, the column starts an item: `Absensi` above `Hadir`. */
  item?: string;
  icon?: IconName;
  /** Gets more room, for a bar or a comparison. */
  wide?: boolean;
  cell: (source: CellSource) => ReactNode;
}

function Value({ value, note, bar, before = [] }: { value: string; note?: string; bar?: number | null; before?: string[] }) {
  return (
    <>
      <span className={clsx(bar !== undefined && styles.beside)}>
        <strong className={styles.value}>{value}</strong>
        {note && <span className={styles.note}>{note}</span>}
      </span>
      {bar !== undefined && (
        <span className={styles.bar}>
          <span style={{ width: `${bar ?? 0}%` }} />
        </span>
      )}
      {before.map((line) => (
        <span key={line} className={styles.earlier}>
          {line.split(", ").map((part, i, all) => (
            <Fragment key={part}>
              <span>
                {part}
                {i < all.length - 1 && ","}
              </span>{" "}
            </Fragment>
          ))}
        </span>
      ))}
    </>
  );
}

const percentText = (n: number | null | undefined) => (n === null || n === undefined ? "–" : formatPercent(n));

type Pick = (t: DesaTotals) => number | null | undefined;

/** A percentage with its headcount. With `compare`, also the same percentage in earlier months. */
function share(label: string, percent: Pick, people: Pick, look: Partial<Column> & { compare?: boolean } = {}): Column {
  const { compare, ...column } = look;
  return {
    label,
    ...column,
    cell: (s) => (
      <Value
        value={percentText(percent(s.now))}
        note={`${formatNumber(people(s.now) ?? 0)} orang`}
        bar={column.wide ? (percent(s.now) ?? null) : undefined}
        before={compare ? earlierLines(s, "percent", percent) : []}
      />
    ),
  };
}

function count(label: string, pick: Pick, compare: "count" | "sensus" | null = "count"): Column {
  return {
    label,
    cell: (s) => <Value value={formatNumber(pick(s.now) ?? 0)} before={compare ? earlierLines(s, compare, pick) : []} />,
  };
}

/** Every column a desa page can show. Pages pick the ones they need. */
export const COLUMNS = {
  jamaah: count("Total jamaah", (t) => t.absensi?.total),
  hadir: share(FIGURE_LABEL.hadirPct, (t) => t.absensi?.hadirPct, (t) => t.absensi?.hadir, { wide: true, compare: true }),
  terlambat: share(FIGURE_LABEL.terlambatPct, (t) => t.absensi?.terlambatPct, (t) => t.absensi?.terlambat),
  izin: share(FIGURE_LABEL.izinPct, (t) => t.absensi?.izinPct, (t) => t.absensi?.izin),
  tanpaKeterangan: share(FIGURE_LABEL.tanpaKeteranganPct, (t) => t.absensi?.tanpaKeteranganPct, (t) => t.absensi?.tanpaKeterangan),
  wajibInfaq: count("Wajib infaq", (t) => t.infaq?.wajib),
  infaq: share("Infaq", (t) => t.infaq?.infaqPct, (t) => t.infaq?.infaq, { wide: true, compare: true }),
  tidakInfaq: share("Tidak infaq", (t) => t.infaq?.tidakInfaqPct, (t) => t.infaq?.tidakInfaq),
  sensusParts: SENSUS_FIELDS.map((field) => count(FIGURE_LABEL[field], (t) => t.sensus?.[field], null)),
  sensusTotal: count("Total", (t) => t.sensus?.total, "sensus"),
  points: (label: string, section: BulletSection): Column => ({
    label,
    cell: (s) => {
      const n = pointCount(s, section);
      return typeof n === "number" ? <Value value={formatNumber(n)} note="poin" /> : <span className={styles.none}>{n}</span>;
    },
  }),
};

/**
 * Every kelompok below each other with the desa total. A kelompok whose report is not approved shows its status instead.
 * Without room for the columns, such as on a phone, each kelompok becomes a block with a label at every figure.
 */
export function DesaTable({
  data,
  now,
  columns,
  many = false,
  remark,
  action,
}: {
  data: DesaMonth;
  now: Date;
  columns: Column[];
  /** Needs a wide screen. */
  many?: boolean;
  /** Across the full width below a kelompok's figures. */
  remark?: (figures: ReportFigures) => ReactNode;
  /** Under the kelompok's name. */
  action?: (row: DesaRow) => ReactNode;
}) {
  const cells = (source: CellSource) =>
    columns.map((c) => (
      <td key={c.label} className={clsx(c.wide && styles.wide)} data-label={c.item && c.item !== c.label ? `${c.item}, ${c.label.toLowerCase()}` : c.label}>
        {c.cell(source)}
      </td>
    ));
  return (
    <div className={clsx(styles.wrap, many && styles.many)}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Kelompok</th>
            {columns.map((c) => (
              <th key={c.label} scope="col">
                {c.item && c.icon && (
                  <span className={clsx(styles.item, c.item !== c.label && styles.group)}>
                    <Icon name={c.icon} />
                    {c.item}
                  </span>
                )}
                {c.item !== c.label && c.label}
              </th>
            ))}
          </tr>
        </thead>
        {data.rows.map((row) => {
          const { report, figures } = row;
          const text = figures && remark?.(figures);
          const status = boardStatus(report, now);
          return (
            <tbody key={report.kelompok.id}>
              <tr>
                <th scope="row">
                  <span className={styles.name}>{report.kelompok.name}</span>
                  {figures ? (
                    action?.(row)
                  ) : (
                    <span className={clsx(styles.note, status.missing && styles.missing)}>
                      {report.progress.done}/{report.progress.total} selesai
                    </span>
                  )}
                </th>
                {figures ? (
                  cells(rowSource(data, row, figures))
                ) : (
                  <td colSpan={columns.length} className={styles.status}>
                    <span className={clsx(status.missing && styles.missing)}>
                      <StepMark small state={status.missing ? "missing" : (boardSteps(report)[6] ?? "ahead")} />
                      {report.late && "Terlambat. "}
                      {status.text}
                    </span>
                  </td>
                )}
              </tr>
              {text && (
                <tr className={styles.remark}>
                  <td colSpan={columns.length + 1}>{text}</td>
                </tr>
              )}
            </tbody>
          );
        })}
        {data.approved > 0 && (
          <tfoot>
            <tr>
              <th scope="row">
                <span className={styles.name}>Total desa</span>
                <span className={styles.note}>{coverage(data)}</span>
              </th>
              {cells(totalSource(data))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
