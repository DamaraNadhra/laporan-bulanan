"use client";

import Form from "next/form";
import { MONTH_OPTIONS } from "@/components/ui/month-fields";
import { SelectField } from "@/components/ui/select-field";
import type { NotulenType } from "@/lib/db/schema";
import { NOTULEN_LABEL } from "@/lib/labels";
import { routes } from "@/lib/routes";
import styles from "./notulen.module.css";

/** Filters as soon as something is chosen. The choice is in the address, so it can be shared and survives going back. */
export function NotulenFilter({
  years,
  month,
  year,
  type,
  withType,
}: {
  years: number[];
  month?: number;
  year?: number;
  type?: NotulenType;
  withType: boolean;
}) {
  return (
    <Form
      action={routes.notulen}
      scroll={false}
      className={styles.filter}
      // New fields when the address changes, for example by going back.
      key={`${month}-${year}-${type}`}
      onChange={(e) => e.currentTarget.requestSubmit()}
    >
      <SelectField label="Bulan" name="bulan" defaultValue={month ?? ""} options={[{ value: "", label: "Semua" }, ...MONTH_OPTIONS]} />
      <SelectField
        label="Tahun"
        name="tahun"
        defaultValue={year ?? ""}
        options={[{ value: "", label: "Semua" }, ...years.map((y) => ({ value: String(y), label: String(y) }))]}
      />
      {withType && (
        <SelectField
          label="Jenis"
          name="jenis"
          defaultValue={type ?? ""}
          options={[
            { value: "", label: "Semua" },
            ...Object.entries(NOTULEN_LABEL).map(([value, label]) => ({ value, label })),
          ]}
        />
      )}
    </Form>
  );
}
