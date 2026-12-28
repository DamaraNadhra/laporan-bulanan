import clsx from "clsx";
import { ButtonLink } from "@/components/ui/button";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { Tag } from "@/components/ui/tag";
import type { DesaMonth, DesaRow } from "@/lib/data/desa";
import { FIGURE_LABEL, ITEM_LABEL } from "@/lib/labels";
import { boardStatus } from "@/lib/report/board";
import type { DesaTotals } from "@/lib/report/calc";
import { comparisonNotes, coverage, earlierLines, hasExtra, pointCount, rowSource, totalSource, type CellSource } from "@/lib/report/desa-cells";
import { formatNumber, formatPercent } from "@/lib/report/format";
import { BULLET_SECTIONS, EXTRA_ITEM, type ItemKey } from "@/lib/report/types";
import { routes } from "@/lib/routes";
import styles from "./desa-board.module.css";

interface Cell {
  value: string;
  note?: string;
  /** The note goes below the value, where both do not fit beside each other in every column. */
  below?: boolean;
  /** The same figure in earlier months. */
  before?: string[];
}

interface Line {
  label: string;
  cell: (s: CellSource) => Cell;
}

type Pick = (t: DesaTotals) => number | null | undefined;

const share = (label: string, percent: Pick, people: Pick, compare = false): Line => ({
  label,
  cell: (s) => {
    const n = percent(s.now);
    return {
      value: n === null || n === undefined ? "–" : formatPercent(n),
      note: `${formatNumber(people(s.now) ?? 0)} orang`,
      below: true,
      before: compare ? earlierLines(s, "percent", percent) : [],
    };
  },
});

interface ItemLines {
  item: ItemKey;
  lines: [Line, ...Line[]];
}

/** The rows of the sheet, by item. A report that is not approved gets one cell per item. */
const ITEMS: ItemLines[] = [
  {
    item: "absensi",
    lines: [
      share(FIGURE_LABEL.hadirPct, (t) => t.absensi?.hadirPct, (t) => t.absensi?.hadir, true),
      share(FIGURE_LABEL.terlambatPct, (t) => t.absensi?.terlambatPct, (t) => t.absensi?.terlambat),
      share(FIGURE_LABEL.izinPct, (t) => t.absensi?.izinPct, (t) => t.absensi?.izin),
      share(FIGURE_LABEL.tanpaKeteranganPct, (t) => t.absensi?.tanpaKeteranganPct, (t) => t.absensi?.tanpaKeterangan),
    ],
  },
  { item: "infaq", lines: [share(ITEM_LABEL.infaq, (t) => t.infaq?.infaqPct, (t) => t.infaq?.infaq, true)] },
  {
    item: "sensus",
    lines: [
      {
        label: ITEM_LABEL.sensus,
        cell: (s) => ({
          value: formatNumber(s.now.sensus?.total ?? 0),
          note: "jiwa",
          before: earlierLines(s, "sensus", (t) => t.sensus?.total),
        }),
      },
    ],
  },
  ...BULLET_SECTIONS.map((section): { item: ItemKey; lines: [Line] } => ({
    item: section,
    lines: [
      {
        label: ITEM_LABEL[section],
        cell: (s) => {
          const n = pointCount(s, section);
          return typeof n === "number" ? { value: formatNumber(n), note: "poin" } : { value: n };
        },
      },
    ],
  })),
];

/** Optional: only in the sheet when a kelompok wrote something, and empty is not missing. */
const EXTRA: ItemLines = {
  item: EXTRA_ITEM,
  lines: [
    {
      label: ITEM_LABEL[EXTRA_ITEM],
      cell: (s) => {
        const n = pointCount(s, EXTRA_ITEM);
        return n ? { value: String(n), note: "poin" } : { value: "–" };
      },
    },
  ],
};

function Figure({ value, note, below, before = [] }: Cell) {
  return (
    <>
      <strong className={clsx(styles.value, !note && styles.words)}>{value}</strong>
      {note && <span className={clsx(styles.note, below && styles.below)}> {note}</span>}
      {before.map((line) => (
        <span key={line} className={styles.before}>
          {line}
        </span>
      ))}
    </>
  );
}

function Head({ row, now }: { row: DesaRow; now: Date }) {
  const { report, figures } = row;
  const { progress, kelompok } = report;
  const status = boardStatus(report, now);
  return (
    <th scope="col" className={clsx(figures && styles.arrived)}>
      <span className={styles.name}>{kelompok.name}</span>
      <span className={styles.progress}>
        <span data-grow className={styles.dashes} aria-hidden>
          {progress.items.map((i) => (
            <i key={i.key} className={clsx(!i.done && styles.gap)} />
          ))}
        </span>
        {progress.done}/{progress.total}
      </span>
      <span className={clsx(styles.status, status.missing && styles.missing)}>{status.text}</span>
      {report.late && (
        <span className={styles.late}>
          <Tag tone="belum">Terlambat</Tag>
        </span>
      )}
    </th>
  );
}

/**
 * Prototype B's combined sheet: every kelompok in its own column, from what is still missing to the approved figures.
 * It scrolls sideways when the columns do not fit, with the names of the rows staying in view.
 * `report` is the address of the desa report.
 */
export function DesaBoard({ data, now, report }: { data: DesaMonth; now: Date; report: string }) {
  const { rows, approved, period } = data;
  if (rows.length === 0) return <p>Belum ada kelompok. Admin bisa menambahkannya.</p>;
  const total = approved > 0 ? totalSource(data) : null;
  return (
    <section className={styles.section}>
      <div className={styles.scroll} role="region" aria-label={`Papan desa ${period.label}`} tabIndex={0}>
        <table className={styles.board} style={{ minWidth: `calc(var(--names) + ${rows.length + 1} * 112px)` }}>
          <thead>
            <tr>
              <td />
              {rows.map((row) => (
                <Head key={row.report.kelompok.id} row={row} now={now} />
              ))}
              <th scope="col" className={styles.total}>
                <span className={styles.name}>Total desa</span>
                <span className={styles.status}>{coverage(data)} terhitung</span>
              </th>
            </tr>
          </thead>
          {(hasExtra(data) ? [...ITEMS, EXTRA] : ITEMS).map(({ item, lines }) => (
            <tbody key={item}>
              {lines.map((line, i) => (
                <tr key={line.label}>
                  <th scope="row">
                    <span className={styles.label}>
                      {i === 0 && <Icon name={ITEM_ICON[item]} size={18} />}
                      <span>{line.label}</span>
                    </span>
                  </th>
                  {rows.map((row) => {
                    const id = row.report.kelompok.id;
                    if (row.figures) {
                      return (
                        <td key={id} className={styles.arrived}>
                          <Figure {...line.cell(rowSource(data, row, row.figures))} />
                        </td>
                      );
                    }
                    if (i > 0) return null;
                    if (item === EXTRA_ITEM) {
                      return (
                        <td key={id} className={styles.state}>
                          –
                        </td>
                      );
                    }
                    const done = row.report.progress.items.find((x) => x.key === item)?.done;
                    return (
                      <td key={id} rowSpan={lines.length} className={clsx(styles.state, !done && styles.missing)}>
                        {done ? "Terisi" : "Belum"}
                      </td>
                    );
                  })}
                  <td className={styles.total}>{total ? <Figure {...line.cell(total)} /> : "–"}</td>
                </tr>
              ))}
            </tbody>
          ))}
          {approved > 0 && (
            <tfoot>
              <tr>
                <td />
                {rows.map(({ report, figures }) => (
                  <td key={report.kelompok.id} className={clsx(figures && styles.arrived)}>
                    {figures && (
                      <ButtonLink className={styles.open} tone="outline" href={routes.sheet(report.kelompok.slug, period.key)} aria-label={`Buka laporan ${report.kelompok.name}`}>
                        Buka
                      </ButtonLink>
                    )}
                  </td>
                ))}
                <td className={styles.total}>
                  <ButtonLink className={styles.open} tone="outline" href={report} aria-label="Buka laporan desa">
                    Buka
                  </ButtonLink>
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {approved < rows.length && <p className={styles.remark}>Angka kelompok muncul setelah KI-nya menyetujui laporan.</p>}
      {comparisonNotes(data).map((note) => (
        <p key={note} className={styles.remark}>
          {note}
        </p>
      ))}
    </section>
  );
}
