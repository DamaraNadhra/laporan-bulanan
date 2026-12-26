import { FIELD_ITEM, type Field } from "./edit";
import { isItemDone } from "./progress";
import { ALL_ITEMS, ITEMS, SENSUS_FIELDS, type ItemKey, type ReportFigures } from "./types";
import type { WarningField } from "./warnings";

/** One screen of the form. Only absensi has a second one. */
export interface Step {
  item: ItemKey;
  part: 1 | 2;
}

const isItem = (text: string | null | undefined): text is ItemKey => ALL_ITEMS.some((item) => item === text);

/** Reads `?bagian=absensi&langkah=2`. Anything else opens the first unfinished item. */
export function parseStep(item: string | null | undefined, part: string | null | undefined, figures: ReportFigures): Step {
  if (!isItem(item)) return { item: ITEMS.find((i) => !isItemDone(figures, i)) ?? "absensi", part: 1 };
  return { item, part: item === "absensi" && part === "2" ? 2 : 1 };
}

export function stepQuery({ item, part }: Step) {
  return `?bagian=${item}${part === 2 ? "&langkah=2" : ""}`;
}

const REST = ["terlambatPct", "izinPct", "tanpaKeteranganPct"] as const;

/** The numbers a step asks for, in the order they appear. */
export function figuresOf({ item, part }: Step) {
  if (item === "absensi") return part === 2 ? REST : (["totalJamaah", "hadirPct"] as const);
  if (item === "infaq") return ["wajibInfaq", "infaqPct"] as const;
  return item === "sensus" ? SENSUS_FIELDS : [];
}

/** The step where a field, or what a warning is about, can be changed. */
export function stepOf(field: Field | WarningField): Step {
  if (field === "absensiSum" || REST.some((f) => f === field)) return { item: "absensi", part: 2 };
  return { item: field === "sensusTotal" ? "sensus" : FIELD_ITEM[field as Field], part: 1 };
}

/** Where "Simpan" leads: the next unfinished item after this one, starting over at the top. Null when all are done. Never to an optional item. */
export function nextItem(figures: ReportFigures, item: ItemKey): ItemKey | null {
  const at = ITEMS.findIndex((i) => i === item);
  return [...ITEMS.slice(at + 1), ...ITEMS.slice(0, at)].find((i) => !isItemDone(figures, i)) ?? null;
}
