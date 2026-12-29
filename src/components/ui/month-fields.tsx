"use client";

import type { Translate } from "@/lib/language";
import { useT } from "#use-t";
import { monthName } from "@/lib/time";
import styles from "./month-fields.module.css";
import { SelectField } from "./select-field";

export const monthOptions = (t: Translate) => Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: monthName(i + 1, t) }));

/** Month and year side by side, as `month` and `year` in the form. */
export function MonthFields({ year, month, years }: { year: number; month: number; years: number[] }) {
  const t = useT();
  return (
    <div className={styles.pair}>
      <SelectField label={t("Bulan", "Month")} name="month" defaultValue={String(month)} required options={monthOptions(t)} />
      <SelectField label={t("Tahun", "Year")} name="year" defaultValue={String(year)} required options={years.map((y) => ({ value: String(y), label: String(y) }))} />
    </div>
  );
}
