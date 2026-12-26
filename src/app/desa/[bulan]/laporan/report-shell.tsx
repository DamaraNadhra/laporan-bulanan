import Link from "next/link";
import { DesaTabs } from "@/components/desa/desa-tabs";
import { desaMonthPicker } from "@/components/desa/month-picker";
import { desaPeriodChoice } from "@/components/desa/period-choice";
import { PeriodPicker } from "@/components/report/period-picker";
import { AppShell } from "@/components/ui/app-shell";
import { Icon } from "@/components/ui/icons";
import { PdfLink } from "@/components/ui/pdf-link";
import { Warning } from "@/components/ui/warning";
import { PdfChoices } from "@/components/whatsapp/pdf-choices";
import { getAccount } from "@/lib/data/account";
import type { DesaMonth } from "@/lib/data/desa";
import { getDb } from "@/lib/db/client";
import { PDF_FAILED } from "@/lib/pdf-response";
import type { Viewer } from "@/lib/permissions";
import { counted } from "@/lib/report/desa-cells";
import { routes } from "@/lib/routes";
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
  const { period, approved, rows } = data;
  const onePage = form === "one-page";
  const account = await getAccount(getDb(), viewer);
  return (
    <AppShell
      wide
      papers={approved > 0}
      left={viewer.level === "admin" && !chosen ? "Beranda" : data.name}
      back={viewer.level === "admin" ? routes.home : undefined}
      right={
        onePage ? (
          <PeriodPicker current={period.key} choice={await desaPeriodChoice(now, chosen)} />
        ) : (
          await desaMonthPicker(period, (m) => routes.desaItems(m, chosen), now)
        )
      }
      account={account}
      title={approved === 0 ? `Belum ada laporan ${period.label}` : approved === rows.length ? "Laporan desa sudah lengkap" : "Laporan desa belum lengkap"}
      lead={approved === 0 ? "Laporan desa dibuat dari laporan kelompok yang sudah disetujui KI." : counted(data)}
      aside={<DesaTabs current="laporan" month={period.key} desa={chosen} />}
      hero={
        approved > 0 && (
          <div className={styles.downloads}>
            {onePage ? (
              <PdfChoices href={routes.desaReportPdf(period.key, chosen)} send={account.lock ? undefined : sendDesaAction.bind(null, period.key, chosen)} />
            ) : (
              <PdfLink href={routes.desaItemsPdf(period.key, chosen)}>Unduh PDF per bagian</PdfLink>
            )}
            <Link className={styles.other} href={(onePage ? routes.desaItems : routes.desaReport)(period.key, chosen)}>
              {onePage ? "Lihat laporan per bagian" : "Lihat laporan satu lembar"}
              <Icon name="chevron-right" size={20} />
            </Link>
          </div>
        )
      }
    >
      {PDF_FAILED in search && <Warning title="PDF belum bisa dibuat">Coba unduh lagi sebentar lagi.</Warning>}
      {approved > 0 ? children : <p>Lihat tab Papan untuk tahu kelompok mana yang belum selesai.</p>}
    </AppShell>
  );
}
