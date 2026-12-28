import { sensusTotal } from "./calc";
import { formatNumber, formatPercent } from "./format";
import { isItemDone } from "./progress";
import type { ItemKey, ReportFigures } from "./types";
import { NO_POINTS } from "@/lib/labels";

/** The one value shown for a finished item in lists, such as `136 jiwa`. Null while it is unfinished. */
export function itemSummary(r: ReportFigures, item: ItemKey): string | null {
  if (!isItemDone(r, item)) return null;
  switch (item) {
    case "absensi":
      return `${formatPercent(r.hadirPct ?? 0)} hadir`;
    case "infaq":
      return formatPercent(r.infaqPct ?? 0);
    case "sensus":
      return `${formatNumber(sensusTotal(r) ?? 0)} jiwa`;
    default:
      return r[item].none ? NO_POINTS : `${r[item].points.length} poin`;
  }
}
