import { monthLabel } from "@/lib/time";
import { useT } from "#use-t";
import clsx from "clsx";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { Tag } from "@/components/ui/tag";
import { PdfLink } from "@/components/ui/pdf-link";
import type { DesaMonth, DesaRow } from "@/lib/data/desa";
import { ITEM_LABEL } from "@/lib/labels";
import { boardStatus } from "@/lib/report/board";
import { comparisonNotes, coverage, hasExtra, rowSource, totalSource } from "@/lib/report/desa-cells";
import { EXTRA_ITEM } from "@/lib/report/types";
import { routes } from "@/lib/routes";
import { EXTRA, ITEMS, type Cell } from "./board-lines";
import styles from "./desa-board.module.css";
import { Details, DesaList } from "./desa-list";
import { KelompokPanel } from "./kelompok-panel";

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

function Head({ row, now, children }: { row: DesaRow; now: Date; /** What the name opens on a desktop. */ children: ReactNode }) {
  const t = useT();
  const { report, figures } = row;
  const { progress, kelompok } = report;
  const status = boardStatus(report, now, t);
  return (
    <th scope="col" className={clsx(figures && styles.arrived)}>
      <span className={clsx("phone-only", styles.name)}>{kelompok.name}</span>
      <KelompokPanel name={kelompok.name} status={status.text} label={t(`Lihat ${kelompok.name} di samping`, `Show ${kelompok.name} beside the board`)}>
        {children}
      </KelompokPanel>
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

/** A kelompok whose report is not approved: which parts are filled in, as far as desa may know. */
function Parts({ row: { report } }: { row: DesaRow }) {
  const t = useT();
  return (
    <ul className={styles.parts}>
      {report.progress.items.map(({ key, done }) => (
        <li key={key}>
          <Icon name={ITEM_ICON[key]} size={18} />
          <span>{t(ITEM_LABEL[key])}</span>
          <strong className={clsx(styles.state, !done && styles.missing)}>{done ? t("Terisi", "Filled in") : t("Belum", "Not yet")}</strong>
        </li>
      ))}
    </ul>
  );
}

/**
 * Prototype B's combined sheet: every kelompok in its own column, from what is still missing to the approved figures.
 * On a phone and an upright tablet the columns do not fit, and `DesaList` shows the kelompok below each other instead.
 * `report` is the address of the desa report.
 */
export function DesaBoard({ data, now, report }: { data: DesaMonth; now: Date; report: string }) {
  const t = useT();
  const { rows, approved, period } = data;
  if (rows.length === 0) return <p>{t("Belum ada kelompok. Admin bisa menambahkannya.", "No kelompok yet. Admin can add them.")}</p>;
  const total = approved > 0 ? totalSource(data, t) : null;
  return (
    <section className={styles.section}>
      <div className={styles.phone}>
        <DesaList data={data} now={now} report={report} />
      </div>
      <div className={styles.scroll} role="region" aria-label={t(`Papan desa ${monthLabel(period, t)}`, `Desa board ${monthLabel(period, t)}`)} tabIndex={0}>
        <table className={styles.board} style={{ minWidth: `calc(var(--names) + ${rows.length + 1} * var(--column))` }}>
          <thead>
            <tr>
              <td />
              {rows.map((row) => (
                <Head key={row.report.kelompok.id} row={row} now={now}>
                  {row.figures ? (
                    <Details source={rowSource(data, row, row.figures, t)} items={row.figures[EXTRA_ITEM].points.length ? [...ITEMS, EXTRA] : ITEMS} figures={row.figures}>
                      <ButtonLink href={routes.sheet(row.report.kelompok.slug, period.key)} icon="file-text">
                        {t("Buka lembar", "Open the sheet")}
                      </ButtonLink>
                      <PdfLink href={routes.sheetPdf(row.report.kelompok.slug, period.key)} />
                    </Details>
                  ) : (
                    <Parts row={row} />
                  )}
                </Head>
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
      <p className={clsx("desk-only", styles.remark)}>{t("Pilih nama kelompok untuk melihat isinya di samping.", "Choose the name of a kelompok to see what is in its report beside the board.")}</p>
      {comparisonNotes(data, t).map((note) => (
        <p key={note} className={styles.remark}>
          {note}
        </p>
      ))}
    </section>
  );
}
