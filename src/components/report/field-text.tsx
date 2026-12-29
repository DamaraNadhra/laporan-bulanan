import type { Translate } from "@/lib/language";
import { FIGURE_LABEL, ITEM_LABEL, NO_POINTS } from "@/lib/labels";
import { FIELD_ITEM, type Field, type FieldValue } from "@/lib/report/edit";
import { formatNumber, formatPercent } from "@/lib/report/format";

/** What a field is called when it is named on its own. */
export function fieldLabel(field: Field, t: Translate) {
  if (field in FIGURE_LABEL) return t(FIGURE_LABEL[field as keyof typeof FIGURE_LABEL]);
  const item = t(ITEM_LABEL[FIELD_ITEM[field]]);
  return field.endsWith("Remarks") ? t(`Catatan ${item.toLowerCase()}`, `${item} note`) : item;
}

/** A typed value to read. */
export function fieldText(field: Field, value: FieldValue, t: Translate) {
  if (value === null) return t("Kosong", "Empty");
  if (typeof value === "number") return field.endsWith("Pct") ? formatPercent(value, t) : formatNumber(value, t);
  if (typeof value === "string") return value;
  if (value.none) return t(NO_POINTS);
  return value.points.length ? value.points.map((point, i) => <div key={i}>{point}</div>) : t("Kosong", "Empty");
}
