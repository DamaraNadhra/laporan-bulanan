import type { Translate } from "@/lib/language";
import { peopleText } from "@/lib/report/compare";
import type { Text } from "@/lib/language";
import { monthLabel } from "@/lib/time";
import { useT } from "#use-t";
import clsx from "clsx";
import { ButtonLink } from "@/components/ui/button";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { Tag } from "@/components/ui/tag";
import type { DesaMonth, DesaRow } from "@/lib/data/desa";
import { FIGURE_LABEL, ITEM_LABEL, NO_POINTS } from "@/lib/labels";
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
  label: Text;
  cell: (s: CellSource, t: Translate) => Cell;
}

type Pick = (totals: DesaTotals) => number | null | undefined;

const share = (label: Text, percent: Pick, people: Pick, compare = false): Line => ({
  label,
  cell: (s, t) => {
    const n = percent(s.now);
    return {
      value: n === null || n === undefined ? "–" : formatPercent(n, t),
      note: t(`${formatNumber(people(s.now) ?? 0, t)} orang`, peopleText(people(s.now) ?? 0, t)),
      below: true,
      before: compare ? earlierLines(s, "percent", percent, t) : [],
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
      share(FIGURE_LABEL.hadirPct, (d) => d.absensi?.hadirPct, (d) => d.absensi?.hadir, true),
      share(FIGURE_LABEL.terlambatPct, (d) => d.absensi?.terlambatPct, (d) => d.absensi?.terlambat),
      share(FIGURE_LABEL.izinPct, (d) => d.absensi?.izinPct, (d) => d.absensi?.izin),
      share(FIGURE_LABEL.tanpaKeteranganPct, (d) => d.absensi?.tanpaKeteranganPct, (d) => d.absensi?.tanpaKeterangan),
    ],
  },
  { item: "infaq", lines: [share(ITEM_LABEL.infaq, (d) => d.infaq?.infaqPct, (d) => d.infaq?.infaq, true)] },
  {
    item: "sensus",
    lines: [
      {
        label: ITEM_LABEL.sensus,
        cell: (s, t) => ({
          value: formatNumber(s.now.sensus?.total ?? 0, t),
          note: t("jiwa", "people"),
          before: earlierLines(s, "sensus", (d) => d.sensus?.total, t),
        }),
      },
    ],
  },
  ...BULLET_SECTIONS.map((section): { item: ItemKey; lines: [Line] } => ({
    item: section,
    lines: [
      {
        label: ITEM_LABEL[section],
        cell: (s, t) => {
          const n = pointCount(s, section);
          return typeof n === "number" ? { value: formatNumber(n, t), note: t("poin", n === 1 ? "point" : "points") } : { value: t(NO_POINTS) };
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
      cell: (s, t) => {
        const n = pointCount(s, EXTRA_ITEM);
        return typeof n === "number" && n > 0 ? { value: String(n), note: t("poin", n === 1 ? "point" : "points") } : { value: "–" };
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
  const t = useT();
  const { report, figures } = row;
  const { progress, kelompok } = report;
  const status = boardStatus(report, now, t);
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
          <Tag tone="belum">{t("Terlambat", "Late")}</Tag>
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
  const t = useT();
  const { rows, approved, period } = data;
  if (rows.length === 0) return <p>{t("Belum ada kelompok. Admin bisa menambahkannya.", "No kelompok yet. Admin can add them.")}</p>;
  const total = approved > 0 ? totalSource(data, t) : null;
  return (
    <section className={styles.section}>
      <div className={styles.scroll} role="region" aria-label={t(`Papan desa ${monthLabel(period, t)}`, `Desa board ${monthLabel(period, t)}`)} tabIndex={0}>
        <table className={styles.board} style={{ minWidth: `calc(var(--names) + ${rows.length + 1} * 112px)` }}>
          <thead>
            <tr>
              <td />
              {rows.map((row) => (
                <Head key={row.report.kelompok.id} row={row} now={now} />
              ))}
              <th scope="col" className={styles.total}>
                <span className={styles.name}>{t("Total desa", "Desa total")}</span>
                <span className={styles.status}>{coverage(data, t)} {t("terhitung", "counted")}</span>
              </th>
            </tr>
          </thead>
          {(hasExtra(data) ? [...ITEMS, EXTRA] : ITEMS).map(({ item, lines }) => (
            <tbody key={item}>
              {lines.map((line, i) => (
                <tr key={line.label.id}>
                  <th scope="row">
                    <span className={styles.label}>
                      {i === 0 && <Icon name={ITEM_ICON[item]} size={18} />}
                      <span>{t(line.label)}</span>
                    </span>
                  </th>
                  {rows.map((row) => {
                    const id = row.report.kelompok.id;
                    if (row.figures) {
                      return (
                        <td key={id} className={styles.arrived}>
                          <Figure {...line.cell(rowSource(data, row, row.figures, t), t)} />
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
                        {done ? t("Terisi", "Filled in") : t("Belum", "Not yet")}
                      </td>
                    );
                  })}
                  <td className={styles.total}>{total ? <Figure {...line.cell(total, t)} /> : "–"}</td>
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
                      <ButtonLink className={styles.open} tone="outline" href={routes.sheet(report.kelompok.slug, period.key)} aria-label={t(`Buka laporan ${report.kelompok.name}`, `Open the ${report.kelompok.name} report`)}>
                        {t("Buka", "Open")}
                      </ButtonLink>
                    )}
                  </td>
                ))}
                <td className={styles.total}>
                  <ButtonLink className={styles.open} tone="outline" href={report} aria-label={t("Buka laporan desa", "Open the desa report")}>
                    {t("Buka", "Open")}
                  </ButtonLink>
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {approved < rows.length && <p className={styles.remark}>{t("Angka kelompok muncul setelah KI-nya menyetujui laporan.", "The numbers of a kelompok appear once its KI has approved the report.")}</p>}
      {comparisonNotes(data, t).map((note) => (
        <p key={note} className={styles.remark}>
          {note}
        </p>
      ))}
    </section>
  );
}
