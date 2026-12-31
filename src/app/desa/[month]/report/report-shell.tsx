import { getT } from "@/lib/language/server";
import { plural } from "@/lib/language";
import { monthLabel } from "@/lib/time";
import clsx from "clsx";
import Link from "next/link";
import { DesaTabs } from "@/components/desa/desa-tabs";
import { desaMonthPicker } from "@/components/desa/month-picker";
import { desaPeriodChoice } from "@/components/desa/period-choice";
import { PeriodPicker } from "@/components/report/period-picker";
import { AppShell } from "@/components/ui/app-shell";
import { Icon, ITEM_ICON } from "@/components/ui/icons";
import { PdfLink } from "@/components/ui/pdf-link";
import { Warning } from "@/components/ui/warning";
import { PdfChoices } from "@/components/whatsapp/pdf-choices";
import { getAccount } from "@/lib/data/account";
import type { DesaMonth } from "@/lib/data/desa";
import { getDb } from "@/lib/db/client";
import { PDF_FAILED } from "@/lib/pdf-response";
import { canAddForDesa, type Viewer } from "@/lib/permissions";
import { ITEM_LABEL } from "@/lib/labels";
import { counted, hasExtra } from "@/lib/report/desa-cells";
import { EXTRA_ITEM, ITEMS } from "@/lib/report/types";
import { ITEM_PARAM, routes } from "@/lib/routes";
import { AddPoints } from "./add-points";
import { sendDesaAction } from "./actions";
import styles from "./report-shell.module.css";

/** Around both forms of the desa report: on one page, and with a page for every item. */
export async function ReportShell({
  viewer,
  data,
  chosen,
  now,
  search,
  form,
  children,
}: {
  viewer: Viewer;
  data: DesaMonth;
  /** The slug of the desa admin chose. */
  chosen?: string;
  now: Date;
  search: Record<string, string | string[] | undefined>;
  form: "one-page" | "items";
  children: React.ReactNode;
}) {
  const t = await getT();
  const { period, approved, rows } = data;
  const onePage = form === "one-page";
  const account = await getAccount(getDb(), viewer);
  const added = rows.flatMap((r) => r.additions.map((a) => ({ ...a, kelompok: r.report.kelompok.name })));
  const adding = canAddForDesa(viewer) && !account.lock && { month: period.key, kelompok: rows.filter((r) => r.figures).map((r) => ({ id: r.report.kelompok.id, name: r.report.kelompok.name })), added };
  const addedText = added.length > 0 ? ` ${t(`Ada ${added.length} tambahan desa.`, `The desa added ${plural(added.length, "point")}.`)}` : "";
  return (
    <AppShell
      wide
      papers={approved > 0}
      left={viewer.level === "admin" && !chosen ? t("Beranda", "Home") : data.name}
      back={viewer.level === "admin" ? routes.home : undefined}
      right={
        onePage ? (
          <PeriodPicker current={period.key} choice={await desaPeriodChoice(now, chosen)} />
        ) : (
          await desaMonthPicker(period, (m) => routes.desaItems(m, chosen), now)
        )
      }
      account={account}
      title={approved === 0 ? t(`Belum ada laporan ${monthLabel(period, t)}`, `No ${monthLabel(period, t)} report yet`) : approved === rows.length ? t("Laporan desa sudah lengkap", "The desa report is complete") : t("Laporan desa belum lengkap", "The desa report is not complete yet")}
      lead={approved === 0 ? t("Laporan desa dibuat dari laporan kelompok yang sudah disetujui.", "The desa report is made from the approved kelompok reports.") : counted(data, t) + addedText}
      aside={<DesaTabs current="laporan" month={period.key} desa={chosen} />}
      hero={
        approved > 0 && (
          <div className={styles.downloads}>
            {adding && (
              <div className={clsx("phone-only", styles.addFirst)}>
                <AddPoints {...adding} tone="ondark" />
              </div>
            )}
            {onePage ? (
              <PdfChoices href={routes.desaReportPdf(period.key, chosen)} send={account.lock ? undefined : sendDesaAction.bind(null, period.key, chosen)} />
            ) : (
              <PdfLink href={routes.desaItemsPdf(period.key, chosen)}>{t("Unduh PDF per bagian", "Download PDF by part")}</PdfLink>
            )}
            <Link className={clsx("phone-only", styles.other)} href={(onePage ? routes.desaItems : routes.desaReport)(period.key, chosen)}>
              {onePage ? t("Lihat laporan per bagian", "See the report by part") : t("Lihat laporan satu lembar", "See the report on one page")}
              <Icon name="chevron-right" size={20} />
            </Link>
          </div>
        )
      }
    >
      {PDF_FAILED in search && <Warning title={t("PDF belum bisa dibuat", "The PDF cannot be made yet")}>{t("Coba unduh lagi sebentar lagi.", "Try to download it again in a moment.")}</Warning>}
      {approved > 0 && (
        <div className={clsx("desk-only", styles.parts)}>
          <div className={styles.line}>
            <nav aria-label={t("Bagian laporan", "Parts of the report")}>
              <ul>
                <li>
                  <Link href={routes.desaReport(period.key, chosen)} aria-current={onePage ? "page" : undefined}>
                    <Icon name="file-text" size={18} />
                    {t("Satu lembar", "One page")}
                  </Link>
                </li>
                {[...ITEMS, ...(hasExtra(data) ? ([EXTRA_ITEM] as const) : [])].map((item) => (
                  <li key={item}>
                    <Link href={`${routes.desaItems(period.key, chosen)}#${ITEM_PARAM[item]}`}>
                      <Icon name={ITEM_ICON[item]} size={18} />
                      {t(ITEM_LABEL[item])}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            {adding && (
              <div className={styles.add}>
                <AddPoints {...adding} tone="outline" />
              </div>
            )}
          </div>
        </div>
      )}
      {approved > 0 ? children : <p>{t("Lihat tab Papan untuk tahu kelompok mana yang belum selesai.", "See the Board tab to find out which kelompok are not done yet.")}</p>}
    </AppShell>
  );
}
