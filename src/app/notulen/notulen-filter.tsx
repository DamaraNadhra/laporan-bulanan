"use client";

import { useT } from "#use-t";
import Form from "next/form";
import { monthOptions } from "@/components/ui/month-fields";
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
  const t = useT();
  return (
    <Form
      action={routes.notulen}
      scroll={false}
      className={styles.filter}
      // New fields when the address changes, for example by going back.
      key={`${month}-${year}-${type}`}
      onChange={(e) => e.currentTarget.requestSubmit()}
    >
      <SelectField label={t("Bulan", "Month")} name="bulan" defaultValue={month ?? ""} options={[{ value: "", label: t("Semua", "All") }, ...monthOptions(t)]} />
      <SelectField
        label={t("Tahun", "Year")}
        name="tahun"
        defaultValue={year ?? ""}
        options={[{ value: "", label: t("Semua", "All") }, ...years.map((y) => ({ value: String(y), label: String(y) }))]}
      />
      {withType && (
        <SelectField
          label={t("Jenis", "Kind")}
          name="jenis"
          defaultValue={type ?? ""}
          options={[
            { value: "", label: t("Semua", "All") },
            ...Object.entries(NOTULEN_LABEL).map(([value, label]) => ({ value, label: t(label) })),
          ]}
        />
      )}
    </Form>
  );
}
