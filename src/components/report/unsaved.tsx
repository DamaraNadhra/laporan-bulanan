"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Warning } from "@/components/ui/warning";
import { ITEM_LABEL } from "@/lib/labels";
import { FIELD_ITEM } from "@/lib/report/edit";
import { stepOf, stepQuery } from "@/lib/report/steps";
import { routes, withReturn } from "@/lib/routes";
import { fieldLabel, fieldText } from "./field-text";
import type { SaveQueue, SaveView, ServerReport } from "./save-queue";
import { useSaveQueue, type ReportName } from "./use-save-queue";
import styles from "./report.module.css";

/** Why changes are still on the device, and what to do about it. Nothing while all is well. */
export function SaveProblem({ name, view, queue }: { name: ReportName; view: SaveView; queue: SaveQueue | null }) {
  const count = view.unsaved.length;
  if (view.status === "unreachable") {
    return (
      <Warning title="Sambungan terputus" tone="danger">
        {count} isian belum terkirim, tapi aman di perangkat ini. Dikirim sendiri begitu tersambung lagi.
      </Warning>
    );
  }
  if (view.status === "signed_out") {
    return (
      <Warning title="Anda sudah keluar" tone="danger">
        {count} isian belum terkirim, tapi aman di perangkat ini.{" "}
        <a href={withReturn(routes.login, routes.report(name.kelompok, name.month))}>Masuk&nbsp;lagi</a> untuk mengirimnya.
      </Warning>
    );
  }
  if (view.status === "refused") {
    return (
      <div className={styles.stack}>
        <Warning title={`${count} isian tidak tersimpan`} tone="danger">
          <p>{view.message}</p>
          {view.unsaved.map((field) => (
            <div key={field}>
              {fieldLabel(field)}: {fieldText(field, view.figures[field])}
            </div>
          ))}
        </Warning>
        <Button tone="outline" onClick={() => queue?.discard()}>
          Buang isian itu
        </Button>
      </div>
    );
  }
  return null;
}

/** On a report page: sends what the form left behind, says so when it cannot, and shows the result. */
export function UnsavedChanges({ name, report }: { name: ReportName; report: ServerReport }) {
  const router = useRouter();
  const { view, queue } = useSaveQueue(name, report);
  const newer = view.revision > report.revision;
  useEffect(() => {
    if (newer) router.refresh();
  }, [newer, router]);

  const conflict = view.conflicts[0];
  if (conflict) {
    const item = FIELD_ITEM[conflict];
    const href = routes.fill(name.kelompok, name.month) + stepQuery(stepOf(conflict));
    return (
      <Warning title="Ada isian yang berbeda">
        {ITEM_LABEL[item]} juga diubah di tempat lain. <Link href={href}>Pilih mana yang dipakai</Link>.
      </Warning>
    );
  }
  return <SaveProblem name={name} view={view} queue={queue} />;
}
