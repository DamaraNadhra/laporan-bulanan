import { useT } from "#use-t";
import clsx from "clsx";
import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { Icon, ITEM_ICON, type IconName } from "@/components/ui/icons";
import { ITEM_LABEL } from "@/lib/labels";
import { itemHeadline, type Earlier } from "@/lib/report/compare";
import { progress } from "@/lib/report/progress";
import { stepQuery } from "@/lib/report/steps";
import { EXTRA_ITEM, ITEMS, type ItemKey, type ReportFigures } from "@/lib/report/types";
import { routes } from "@/lib/routes";
import { monthName, parseMonthKey } from "@/lib/time";
import { PartButton, type SheetPart } from "./sheet-parts";
import styles from "./report-list.module.css";

const isEmptyExtra = (r: ReportFigures) => r[EXTRA_ITEM].points.length === 0;

/** Where the photos stand on the page of a report. */
export const PHOTOS_ID = "photos";

/**
 * Desktop only: everything in a report while it is being filled in, at the left of the page. It stays there while one of
 * the items is open. What is still empty comes first, in red.
 */
export function ReportList({
  name: { kelompok, month },
  figures,
  previous,
  warned,
  here,
  draft = true,
  fill = true,
  sheetBeside = false,
  onPick,
}: {
  name: { kelompok: string; month: string };
  figures: ReportFigures;
  previous: Earlier | null;
  /** Items with something to check again. */
  warned: ItemKey[];
  /** What is open now. */
  here?: ItemKey | "sheet";
  draft?: boolean;
  /** The items lead to the form. Without it they show where they are on the sheet beside the list. */
  fill?: boolean;
  /** The sheet stands beside the list, so its line lights it up and has the link to its own page at the end. */
  sheetBeside?: boolean;
  /** Opens an item without leaving the page, in the form. */
  onPick?: (item: ItemKey) => void;
}) {
  const t = useT();
  const { missing, complete } = progress(figures);
  const line = (key: string, icon: IconName, name: string, to: { href: string } | { part: SheetPart }, end: ReactNode, state?: { item?: ItemKey; todo?: boolean; here?: boolean }) => {
    const { item } = state ?? {};
    const pick = item && onPick && ((e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      onPick(item);
    });
    const className = clsx(styles.line, state?.todo && styles.todo, state?.here && styles.here);
    const inside = (
      <>
        <Icon name={icon} size={20} />
        <span className={styles.name}>{name}</span>
        {end && <span className={styles.end}>{end}</span>}
      </>
    );
    return (
      <li key={key}>
        {"href" in to ? (
          <Link className={className} href={to.href} aria-current={state?.here ? "step" : undefined} onClick={pick || undefined}>
            {inside}
          </Link>
        ) : (
          <PartButton part={to.part} className={className}>
            {inside}
          </PartButton>
        )}
      </li>
    );
  };
  const item = (key: ItemKey) => {
    const todo = missing.includes(key);
    const headline = itemHeadline(figures, key, previous, t);
    const again = warned.includes(key);
    return line(
      key,
      ITEM_ICON[key],
      t(ITEM_LABEL[key]),
      fill ? { href: routes.fill(kelompok, month) + stepQuery(key) } : { part: key },
      todo ? (
        <strong>{t("Belum diisi", "Not filled in yet")}</strong>
      ) : (
        <>
          {headline && <strong>{headline.value}</strong>}
          {again ? <span className={styles.warned}>{t("Coba cek lagi", "Please check again")}</span> : headline?.note && <span>{headline.note}</span>}
        </>
      ),
      { item: key, todo, here: here === key },
    );
  };
  const finished = ITEMS.filter((key) => !missing.includes(key));
  const thisMonth = monthName(parseMonthKey(month)?.month ?? 1, t);
  return (
    <nav className={styles.list} aria-label={t("Bagian laporan", "Parts of the report")}>
      {missing.length > 0 && (
        <section>
          <h2 className={clsx(styles.heading, styles.red)}>{t("Belum diisi", "Not filled in yet")}</h2>
          <ul>{missing.map(item)}</ul>
        </section>
      )}
      {finished.length > 0 && (
        <section>
          <h2 className={styles.heading}>{complete ? t(`Isi laporan ${thisMonth}`, `The ${thisMonth} report`) : t("Sudah selesai", "Done")}</h2>
          <ul>{finished.map(item)}</ul>
        </section>
      )}
      <section>
        <h2 className={styles.heading}>{t("Kalau ada", "If there are any")}</h2>
        <ul>
          {(fill || !isEmptyExtra(figures)) && item(EXTRA_ITEM)}
          {fill && line("foto", "camera", t("Foto", "Photos"), { href: `${routes.report(kelompok, month)}#${PHOTOS_ID}` }, null)}
          {sheetBeside ? (
            <li className={styles.sheet}>
              <PartButton part="sheet" className={styles.line}>
                <Icon name="file-text" size={20} />
                <span className={styles.name}>{t("Lembar laporan", "Report sheet")}</span>
              </PartButton>
              <Link className={styles.open} href={routes.sheet(kelompok, month)}>
                {draft ? t("Buka draf", "Open draft") : t("Buka PDF", "Open PDF")}
                <Icon name="chevron-right" size={18} />
              </Link>
            </li>
          ) : (
            line("lembar", "file-text", t("Lembar laporan", "Report sheet"), { href: routes.sheet(kelompok, month) }, <strong>{draft ? t("Draf", "Draft") : "PDF"}</strong>, { here: here === "sheet" })
          )}
        </ul>
      </section>
    </nav>
  );
}
