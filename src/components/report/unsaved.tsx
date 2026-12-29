"use client";

import { useT } from "#use-t";
import { plural } from "@/lib/language";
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
  const t = useT();
  const count = view.unsaved.length;
  const waiting = t(`${count} isian belum terkirim, tapi aman di perangkat ini.`, `${plural(count, "thing")} you typed not sent yet, but safe on this device.`);
  if (view.status === "unreachable") {
    return (
      <Warning title={t("Sambungan terputus", "The connection dropped")} tone="danger">
        {waiting} {t("Dikirim sendiri begitu tersambung lagi.", "It is sent by itself once you are connected again.")}
      </Warning>
    );
  }
  if (view.status === "signed_out") {
    return (
      <Warning title={t("Anda sudah keluar", "You have been logged out")} tone="danger">
        {waiting}{" "}
        <a href={withReturn(routes.login, routes.report(name.kelompok, name.month))}>{t("Masuk lagi", "Log in again")}</a> {t("untuk mengirimnya.", "to send it.")}
      </Warning>
    );
  }
  if (view.status === "refused") {
    return (
      <div className={styles.stack}>
        <Warning title={t(`${count} isian tidak tersimpan`, `${plural(count, "thing")} you typed could not be saved`)} tone="danger">
          <p>{view.message && t(view.message)}</p>
          {view.unsaved.map((field) => (
            <div key={field}>
              {fieldLabel(field, t)}: {fieldText(field, view.figures[field], t)}
            </div>
          ))}
        </Warning>
        <Button tone="outline" onClick={() => queue?.discard()}>
          {t("Buang isian itu", "Discard them")}
        </Button>
      </div>
    );
  }
  return null;
}

/** On a report page: sends what the form left behind, says so when it cannot, and shows the result. */
export function UnsavedChanges({ name, report }: { name: ReportName; report: ServerReport }) {
  const t = useT();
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
      <Warning title={t("Ada isian yang berbeda", "There are two versions")}>
        {t(ITEM_LABEL[item])} {t("juga diubah di tempat lain.", "was also changed somewhere else.")} <Link href={href}>{t("Pilih mana yang dipakai", "Choose which one to use")}</Link>.
      </Warning>
    );
  }
  return <SaveProblem name={name} view={view} queue={queue} />;
}
