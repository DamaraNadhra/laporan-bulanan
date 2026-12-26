import { sensusTotal } from "./calc";
import { ABSENSI_FIELDS, ALL_ITEMS, EXTRA_ITEM, ITEMS, type ItemKey, type ReportFigures } from "./types";

export function isItemDone(r: ReportFigures, item: ItemKey): boolean {
  switch (item) {
    case "absensi":
      return r.totalJamaah !== null && ABSENSI_FIELDS.every((f) => r[f] !== null);
    case "infaq":
      return r.wajibInfaq !== null && r.infaqPct !== null;
    case "sensus":
      return sensusTotal(r) !== null;
    default:
      return r[item].none || r[item].points.length > 0;
  }
}

/** The items to read in a finished report: the six, and "Laporan lainnya" only when something is written there. */
export function itemsToRead(r: ReportFigures): ItemKey[] {
  return ALL_ITEMS.filter((item) => item !== EXTRA_ITEM || isItemDone(r, item));
}

export interface Progress {
  done: number;
  total: number;
  complete: boolean;
  items: { key: ItemKey; done: boolean }[];
  missing: ItemKey[];
}

/** The 3/6 on the home page and the status board. */
export function progress(r: ReportFigures): Progress {
  const items = ITEMS.map((key) => ({ key, done: isItemDone(r, key) }));
  const missing = items.filter((i) => !i.done).map((i) => i.key);
  return { done: items.length - missing.length, total: items.length, complete: missing.length === 0, items, missing };
}
