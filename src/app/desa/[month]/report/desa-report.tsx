import clsx from "clsx";
import type { ReactNode } from "react";
import { COLUMNS, DesaTable, type Column } from "@/components/desa/desa-table";
import { StepMark } from "@/components/desa/step-mark";
import { Paper, Papers, Points, Remark } from "@/components/paper/paper";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import type { DesaMonth } from "@/lib/data/desa";
import type { BulletSection } from "@/lib/db/schema";
import { ADDED_BY_DESA, ITEM_LABEL, NO_POINTS } from "@/lib/labels";
import { boardStatus } from "@/lib/report/board";
import { absensi } from "@/lib/report/calc";
import { comparisonNotes, counted, coverage, hasExtra, hasOwnExtra, pointCount, totalSource } from "@/lib/report/desa-cells";
import { formatNumber } from "@/lib/report/format";
import { desaSummary, unrecordedText } from "@/lib/report/sheet-text";
import { BULLET_SECTIONS, EXTRA_ITEM, type ItemKey, type ReportFigures } from "@/lib/report/types";
import { ITEM_PARAM } from "@/lib/routes";
import styles from "./desa-report.module.css";
import { ADDED_NOTE } from "./desa-sheet";

interface Page {
  item: ItemKey;
  title: string;
  content: (data: DesaMonth, now: Date) => ReactNode;
}

/**
 * The desa report, one entry per page. This is the place to change it when the client sends his own layout:
 * reorder or drop pages, or pick other columns from `COLUMNS`.
 */
const PAGES: Page[] = [
  {
    item: "absensi",
    title: "Absensi",
    content: figures([COLUMNS.jamaah, COLUMNS.hadir, COLUMNS.terlambat, COLUMNS.izin, COLUMNS.tanpaKeterangan], (f) => {
      const a = absensi(f);
      return [a && unrecordedText(a), f.absensiRemarks];
    }),
  },
  {
    item: "infaq",
    title: "Infaq",
    content: figures([COLUMNS.wajibInfaq, COLUMNS.infaq, COLUMNS.tidakInfaq], (f) => [f.infaqRemarks]),
  },
  {
    item: "sensus",
    title: "Sensus",
    content: figures([...COLUMNS.sensusParts, COLUMNS.sensusTotal], (f) => [f.sensusRemarks]),
  },
  ...BULLET_SECTIONS.map((item): Page => ({ item, title: ITEM_LABEL[item].id, content: points(item) })),
];
/** Only when a kelompok wrote something there, and then with those kelompok only. */
const EXTRA_PAGE: Page = { item: EXTRA_ITEM, title: ITEM_LABEL[EXTRA_ITEM].id, content: points(EXTRA_ITEM) };

function figures(columns: Column[], remarks: (f: ReportFigures) => (string | null)[]) {
  return function Figures(data: DesaMonth, now: Date) {
    return (
      <div>
        <DesaTable
          data={data}
          now={now}
          columns={columns}
          remark={(f) => {
            const text = remarks(f).filter(Boolean).join(" ");
            return text && <Remark>{text}</Remark>;
          }}
        />
        {comparisonNotes(data).map((note) => (
          <p key={note} className={styles.note}>
            {note}
          </p>
        ))}
      </div>
    );
  };
}

function points(section: BulletSection) {
  return function PointsOfAll(data: DesaMonth, now: Date) {
    const rows = section === EXTRA_ITEM ? data.rows.filter(hasOwnExtra) : data.rows;
    return (
      <div>
        {rows.map(({ report, figures, additions }) => {
          const status = boardStatus(report, now);
          const added = additions.filter((a) => a.section === section).map(({ text }) => ({ text, label: ADDED_BY_DESA }));
          return (
            <section key={report.kelompok.id} className={styles.kelompok}>
              <h3>{report.kelompok.name}</h3>
              {figures ? (
                <Points item={figures[section]} added={added} />
              ) : (
                <p className={clsx(styles.status, status.missing && styles.missing)}>
                  <StepMark small state={status.missing ? "missing" : report.state === "submitted" ? "waiting" : "ahead"} />
                  {report.late && "Terlambat. "}
                  {status.text}
                </p>
              )}
            </section>
          );
        })}
        {rows.some((r) => r.additions.some((a) => a.section === section)) && <p className={styles.note}>{ADDED_NOTE}</p>}
      </div>
    );
  };
}

function lead(data: DesaMonth, item: ItemKey) {
  if (item === "absensi" || item === "infaq" || item === "sensus") return desaSummary(data, item);
  const n = pointCount(totalSource(data), item);
  return `${typeof n === "number" ? `${formatNumber(n)} poin` : NO_POINTS.id}. ${counted(data)}`;
}

export function DesaReport({ data, now }: { data: DesaMonth; now: Date }) {
  const pages = hasExtra(data) ? [...PAGES, EXTRA_PAGE] : PAGES;
  return (
    <Papers>
      {pages.map(({ item, title, content }, i) => (
        <Paper
          key={item}
          id={ITEM_PARAM[item]}
          title={title}
          month={`${data.name}, ${data.period.label}`}
          lead={lead(data, item)}
          footer={
            <>
              <span>
                <Icon name={ITEM_ICON[item]} size="1.25em" />
                {ITEM_LABEL[item].id}, {coverage(data)} sudah disetujui
              </span>
              <span>
                Halaman {i + 1} dari {pages.length}
              </span>
            </>
          }
        >
          {content(data, now)}
        </Paper>
      ))}
    </Papers>
  );
}
