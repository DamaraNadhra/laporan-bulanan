import { useT } from "#use-t";
import clsx from "clsx";
import type { ReactNode } from "react";
import { GRAPH_LABEL } from "@/components/graph/trend";
import { ButtonLink } from "@/components/ui/button";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { Tag } from "@/components/ui/tag";
import type { DesaMonth, DesaRow } from "@/lib/data/desa";
import { boardGroups, boardStatus } from "@/lib/report/board";
import { sensusTotal } from "@/lib/report/calc";
import { formatFigure } from "@/lib/report/compare";
import { coverage, hasExtra, hasOwnExtra, rowSource, totalSource, type CellSource } from "@/lib/report/desa-cells";
import type { ReportFigures } from "@/lib/report/types";
import { routes } from "@/lib/routes";
import { EXTRA, FIGURES, HADIR, INFAQ, ITEMS, SENSUS, SENSUS_GROUPS, type FigureLine, type ItemLines, type Line } from "./board-lines";
import { compareFigures } from "./compare";
import { CompareAll, CompareButton, CompareHeading } from "./compare-sheet";
import styles from "./desa-list.module.css";
import { StepMark } from "./step-mark";

/** The figures desa compares, with a column each. `at` is their place in `compareFigures`. */
const COLUMNS = [
  { line: HADIR, label: GRAPH_LABEL.hadir },
  { line: INFAQ, label: GRAPH_LABEL.infaq },
  { line: SENSUS, label: GRAPH_LABEL.jamaah },
].map((column) => ({ ...column, at: FIGURES.findIndex((f) => f.pick === column.line.pick) }));

/** Who is in, who waits, and who has not sent anything, by name. Says nothing when that is the same for everyone. */
function Overview({ data }: { data: DesaMonth }) {
  const t = useT();
  const groups = boardGroups(data.rows.map((r) => r.report));
  if (groups.length < 2) return null;
  const label = { approved: t("masuk", "in"), submitted: t("menunggu KI", "waiting for the KI"), unsent: t("belum dikirim", "not sent yet") };
  return (
    <ul className={styles.overview}>
      {groups.map(({ key, state, reports }) => (
        <li key={key} className={clsx(key === "unsent" && styles.missing)}>
          <StepMark small state={state} />
          <span>
            <strong>
              {reports.length} {label[key]}
            </strong>{" "}
            <span className={styles.names}>{reports.map((r) => r.kelompok.name).join(", ")}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** One figure of a line. The bar of a percentage has a mark where the desa stands; that of a number of people runs to `most`. */
function Value({ line, label, now, desa, most, n }: { line: FigureLine; label: string; now: CellSource["now"]; desa?: CellSource["now"]; most?: number; n: number }) {
  const t = useT();
  const value = line.pick(now) ?? null;
  const percent = line.kind === "percent";
  const mark = percent && desa ? (line.pick(desa) ?? null) : null;
  return (
    <span className={styles.value}>
      <span className="unseen">{label}: </span>
      <strong>{value === null ? "–" : formatFigure(line.kind, value, t)}</strong>
      {value !== null && (percent || most) && (
        <span className={clsx(styles.track, percent && styles.whole)} aria-hidden>
          <span data-grow style={{ width: `${(value / (percent ? 100 : (most ?? value))) * 100}%`, "--delay": `${Math.min(n, 8) * 40}ms` } as React.CSSProperties} />
          {mark !== null && <i style={{ left: `${mark}%` }} />}
        </span>
      )}
    </span>
  );
}

function DetailLine({ line, source, icon }: { line: Line; source: CellSource; icon?: ReactNode }) {
  const t = useT();
  const { value, note, before = [] } = line.cell(source, t);
  return (
    <div className={styles.line}>
      <dt>
        {icon}
        {t(line.label)}
        {before.map((text) => (
          <span key={text} className={styles.note}>
            {text}
          </span>
        ))}
      </dt>
      <dd>
        <strong className={clsx(!note && value.length > 6 && styles.words)}>{value}</strong>
        {note && ` ${note}`}
      </dd>
    </div>
  );
}

/** The rest of the sheet for one kelompok, or for the desa. Also what the board of a desktop opens beside it. `figures` has the points themselves. */
export function Details({ source, items, figures, status, children }: { source: CellSource; items: ItemLines[]; figures?: ReportFigures; status?: ReactNode; children: ReactNode }) {
  const t = useT();
  return (
    <div className={styles.details}>
      {status}
      <div className={styles.items}>
        {items.map(({ item, lines }) => {
          const points = item === "absensi" || item === "infaq" || item === "sensus" ? [] : (figures?.[item].points ?? []);
          const added = figures ? source.added.filter((a) => a.section === item) : [];
          return (
            <div key={item} className={styles.item}>
              <dl>
                {(item === "sensus" ? [...lines, ...SENSUS_GROUPS] : lines).map((line, i) => (
                  <DetailLine key={line.label.id} line={line} source={source} icon={i === 0 && <Icon name={ITEM_ICON[item]} size={18} />} />
                ))}
              </dl>
              {points.length + added.length > 0 && (
                <ul className={styles.points}>
                  {points.map((point, i) => (
                    <li key={i}>{point}</li>
                  ))}
                  {added.map((a) => (
                    <li key={`added ${a.id}`}>
                      {a.text} <strong>({t("tambahan desa", "added by the desa")})</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      {children}
    </div>
  );
}

const Chevron = () => (
  <span className={styles.chevron}>
    <Icon name="chevron-down" size={20} />
  </span>
);

/** A kelompok whose report is not approved: what is missing, as far as desa may know. */
function Unfinished({ row: { report }, now }: { row: DesaRow; now: Date }) {
  const t = useT();
  const { progress, kelompok, late } = report;
  const status = boardStatus(report, now, t);
  return (
    <div className={clsx(styles.row, styles.unfinished)}>
      <span className={styles.name}>
        <strong>{kelompok.name}</strong>
        <span className={styles.progress}>
          <span data-grow className={styles.dashes} aria-hidden>
            {progress.items.map((i) => (
              <i key={i.key} className={clsx(!i.done && styles.gap)} />
            ))}
          </span>
          {progress.done}/{progress.total}
        </span>
      </span>
      <span className={clsx(styles.status, status.missing && styles.missing)}>
        {late && <Tag tone="belum">{t("Terlambat", "Late")}</Tag>}
        {status.text}
      </span>
    </div>
  );
}

/**
 * The desa board on a phone: every kelompok below each other, with the figures desa compares. The rest of a kelompok's sheet
 * opens in its place, and one figure of all kelompok opens in a panel. `report` is the address of the desa report.
 */
export function DesaList({ data, now, report }: { data: DesaMonth; now: Date; report: string }) {
  const t = useT();
  const { rows, approved, period } = data;
  const total = totalSource(data, t);
  const items = hasExtra(data) ? [...ITEMS, EXTRA] : ITEMS;
  const comparable = approved > 1;
  const most = Math.max(1, ...rows.map((r) => (r.figures && sensusTotal(r.figures)) ?? 0));
  const desa = (
    <>
      <span className={styles.name}>
        <strong>{t("Total desa", "Desa total")}</strong>
        <span className={styles.note}>{coverage(data, t)}</span>
      </span>
      {COLUMNS.map(({ line, label }) => (
        <Value key={label.id} line={line} label={t(label)} now={total.now} n={0} />
      ))}
    </>
  );
  return (
    <CompareAll figures={comparable ? compareFigures(data, t) : []} absent={rows.filter((r) => !r.figures).map((r) => r.report.kelompok.name)}>
      <Overview data={data} />
      <div className={styles.list}>
        <div className={clsx(styles.row, styles.head)}>
          <span>{t("Kelompok", "Kelompok")}</span>
          {COLUMNS.map(({ label, at }) => (
            <CompareHeading key={label.id} at={at}>
              {t(label)}
            </CompareHeading>
          ))}
        </div>
        {approved > 0 ? (
          <details className={styles.total}>
            <summary className={styles.row}>
              {desa}
              <Chevron />
            </summary>
            <Details source={total} items={items}>
              <ButtonLink tone="outline" href={report}>
                {t("Buka laporan desa", "Open the desa report")}
              </ButtonLink>
            </Details>
          </details>
        ) : (
          <div className={styles.total}>
            <div className={styles.row}>{desa}</div>
          </div>
        )}
        {rows.map((row, n) => {
          const { report: own, figures } = row;
          const { kelompok } = own;
          if (!figures) return <Unfinished key={kelompok.id} row={row} now={now} />;
          const source = rowSource(data, row, figures, t);
          return (
            <details key={kelompok.id} className={styles.kelompok}>
              <summary data-wash className={styles.row}>
                <span className={styles.name}>
                  <strong>{kelompok.name}</strong>
                  <span className={styles.note}>{t("Masuk", "Arrived")}</span>
                </span>
                {COLUMNS.map(({ line, label }) => (
                  <Value key={label.id} line={line} label={t(label)} now={source.now} desa={total.now} most={most} n={n + 1} />
                ))}
                <Chevron />
              </summary>
              <Details source={source} items={hasOwnExtra(row) ? items : ITEMS} figures={figures} status={<p className={styles.note}>{boardStatus(own, now, t).text}</p>}>
                <ButtonLink tone="outline" href={routes.sheet(kelompok.slug, period.key)}>
                  {t(`Buka laporan ${kelompok.name}`, `Open the ${kelompok.name} report`)}
                </ButtonLink>
              </Details>
            </details>
          );
        })}
      </div>
      {comparable && (
        <div className={styles.foot}>
          <p className={styles.legend}>
            <i aria-hidden /> {t("angka desa", "desa figure")}
          </p>
          <CompareButton>{t("Bandingkan satu angka", "Compare one figure")}</CompareButton>
        </div>
      )}
    </CompareAll>
  );
}
