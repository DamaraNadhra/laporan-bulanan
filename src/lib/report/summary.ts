import { sensusTotal } from "./calc";
import { formatPercent } from "./format";
import { pointsText, soulsText } from "./compare";
import { isItemDone } from "./progress";
import type { ItemKey, ReportFigures } from "./types";
import { indonesian, type Translate } from "@/lib/language";

/** The one value shown for a finished item in lists, such as `136 jiwa`. Null while it is unfinished. */
export function itemSummary(r: ReportFigures, item: ItemKey, t: Translate = indonesian): string | null {
  if (!isItemDone(r, item)) return null;
  switch (item) {
    case "absensi":
      return `${formatPercent(r.hadirPct ?? 0, t)} ${t("hadir", "present")}`;
    case "infaq":
      return formatPercent(r.infaqPct ?? 0, t);
    case "sensus":
      return soulsText(sensusTotal(r) ?? 0, t);
    default:
      return pointsText(r[item], t);
  }
}
