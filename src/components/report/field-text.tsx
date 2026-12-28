import { FIGURE_LABEL, ITEM_LABEL, NO_POINTS } from "@/lib/labels";
import { FIELD_ITEM, type Field, type FieldValue } from "@/lib/report/edit";
import { formatNumber, formatPercent } from "@/lib/report/format";

/** What a field is called when it is named on its own. */
export function fieldLabel(field: Field) {
  if (field in FIGURE_LABEL) return FIGURE_LABEL[field as keyof typeof FIGURE_LABEL];
  const item = ITEM_LABEL[FIELD_ITEM[field]];
  return field.endsWith("Remarks") ? `Catatan ${item.toLowerCase()}` : item;
}

/** A typed value to read. */
export function fieldText(field: Field, value: FieldValue) {
  if (value === null) return "Kosong";
  if (typeof value === "number") return field.endsWith("Pct") ? formatPercent(value) : formatNumber(value);
  if (typeof value === "string") return value;
  if (value.none) return NO_POINTS;
  return value.points.length ? value.points.map((point, i) => <div key={i}>{point}</div>) : "Kosong";
}
