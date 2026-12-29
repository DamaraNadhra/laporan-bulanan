"use client";

import { monthName } from "@/lib/time";
import styles from "./month-fields.module.css";
import { SelectField } from "./select-field";

export const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: monthName(i + 1) }));

/** Month and year side by side, as `month` and `year` in the form. */
export function MonthFields({ year, month, years }: { year: number; month: number; years: number[] }) {
  return (
    <div className={styles.pair}>
      <SelectField label="Bulan" name="month" defaultValue={String(month)} required options={MONTH_OPTIONS} />
      <SelectField label="Tahun" name="year" defaultValue={String(year)} required options={years.map((y) => ({ value: String(y), label: String(y) }))} />
    </div>
  );
}
