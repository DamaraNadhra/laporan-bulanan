import { FIELD_ITEM, type Field } from "./edit";
import { isItemDone } from "./progress";
import { ABSENSI_FIELDS, ALL_ITEMS, ITEMS, SENSUS_FIELDS, type ItemKey, type ReportFigures } from "./types";
import type { WarningField } from "./warnings";

const isItem = (text: string | null | undefined): text is ItemKey => ALL_ITEMS.some((item) => item === text);

/** Reads `?bagian=absensi`: every item is one screen. Anything else opens the first unfinished item. */
export function parseStep(item: string | null | undefined, figures: ReportFigures): ItemKey {
  return isItem(item) ? item : (ITEMS.find((i) => !isItemDone(figures, i)) ?? "absensi");
}

export const stepQuery = (item: ItemKey) => `?bagian=${item}`;

/** The numbers an item asks for, in the order they appear. */
export function figuresOf(item: ItemKey) {
  if (item === "absensi") return ["totalJamaah", ...ABSENSI_FIELDS] as const;
  if (item === "infaq") return ["wajibInfaq", "infaqPct"] as const;
  return item === "sensus" ? SENSUS_FIELDS : [];
}

/** The item where a field, or what a warning is about, can be changed. */
export function stepOf(field: Field | WarningField): ItemKey {
  if (field === "absensiSum") return "absensi";
  return field === "sensusTotal" ? "sensus" : FIELD_ITEM[field];
}

/** Where "Simpan" leads: the next unfinished item after this one, starting over at the top. Null when all are done. Never to an optional item. */
export function nextItem(figures: ReportFigures, item: ItemKey): ItemKey | null {
  const at = ITEMS.findIndex((i) => i === item);
  return [...ITEMS.slice(at + 1), ...ITEMS.slice(0, at)].find((i) => !isItemDone(figures, i)) ?? null;
}
