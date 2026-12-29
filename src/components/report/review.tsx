import { useT } from "#use-t";
import clsx from "clsx";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { Warning } from "@/components/ui/warning";
import { absensi, change, sensusTotal } from "@/lib/report/calc";
import { formatFigure, movedText, type Earlier, peopleText } from "@/lib/report/compare";
import { formatNumber } from "@/lib/report/format";
import type { ItemKey, ReportFigures } from "@/lib/report/types";
import { WARNING_NAME, type Warning as Check, type WarningField } from "@/lib/report/warnings";
import { Remarks } from "./contents";
import styles from "./report.module.css";

const pick = (r: ReportFigures, field: Exclude<WarningField, "absensiSum">) => (field === "sensusTotal" ? sensusTotal(r) : r[field]);
const REMARKS = { absensi: "absensiRemarks", infaq: "infaqRemarks", sensus: "sensusRemarks" } as const;

/** One figure that moved a lot, last month above this month. */
function Moved({ item, field, figures, previous, monthName }: { item: ItemKey; field: Exclude<WarningField, "absensiSum">; figures: ReportFigures; previous: Earlier; monthName: string }) {
  const t = useT();
  const c = change(pick(figures, field), pick(previous.figures, field));
  if (!c) return null;
  const kind = field.endsWith("Pct") ? "percent" : "count";
  const full = kind === "percent" ? 100 : Math.max(c.from, c.to, 1);
  return (
    <>
      <h3 className={styles.checkTitle}>
        <Icon name={ITEM_ICON[item]} />
        {t(WARNING_NAME[field])} {movedText(field === "sensusTotal" ? "sensus" : kind, c.to, c.from, t)}
      </h3>
      <div className={styles.bars} aria-hidden>
        <span className={styles.barName}>{previous.name}</span>
        <span className={styles.bar}>
          <span data-grow className={styles.barFill} style={{ width: `${(c.from / full) * 100}%` }} />
        </span>
        <strong className={styles.barValue}>{formatFigure(kind, c.from, t)}</strong>
        <span className={styles.barName}>{monthName}</span>
        <span className={styles.bar}>
          <span data-grow className={clsx(styles.barFill, styles.barNow)} style={{ width: `${(c.to / full) * 100}%` }} />
        </span>
        <strong className={styles.barValue}>{formatFigure(kind, c.to, t)}</strong>
      </div>
    </>
  );
}

/** Everything behind "2 hal perlu Anda lihat", one group per item, with the explanation the kelompok wrote. */
/** `phone` leaves them out on a desktop, which has them in the panel at the right. */
export function ReviewChecks({ checks, figures, previous, monthName, phone = false }: { phone?: boolean; checks: Check[]; figures: ReportFigures; previous: Earlier | null; monthName: string }) {
  const t = useT();
  const items = [...new Set(checks.map((c) => c.item))];
  const sums = absensi(figures);
  return items.map((item) => {
    const remarks = figures[REMARKS[item]];
    return (
      <section key={item} className={clsx(styles.check, phone && "phone-only")}>
        {checks
          .filter((c) => c.item === item)
          .map((c) =>
            c.field === "absensiSum" ? (
              <Warning key={c.field} title={c.message.replace(/\.$/, "")}>
                {sums && sums.unrecorded > 0
                  ? t(`Dari hadir, terlambat, izin dan tanpa keterangan. Ada ${formatNumber(sums.unrecorded, t)} orang yang belum tercatat.`, `From present, late, excused and no reason given. ${peopleText(sums.unrecorded, t)} not recorded yet.`)
                  : t("Hadir, terlambat, izin dan tanpa keterangan kalau dijumlah lebih dari seluruh jamaah.", "Present, late, excused and no reason given add up to more than all members.")}
              </Warning>
            ) : (
              previous && <Moved key={c.field} item={item} field={c.field} figures={figures} previous={previous} monthName={monthName} />
            ),
          )}
        <Remarks>{remarks ? t(`Penjelasan: ${remarks}`, `Explanation: ${remarks}`) : t("Tidak ada penjelasan yang ditulis.", "No explanation was written.")}</Remarks>
      </section>
    );
  });
}
