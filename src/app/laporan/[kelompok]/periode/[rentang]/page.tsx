import { getT } from "@/lib/language/server";
import type { Metadata } from "next";
import { Papers } from "@/components/paper/paper";
import { PeriodChoices, PeriodPicker } from "@/components/report/period-picker";
import { AppShell } from "@/components/ui/app-shell";
import { Warning } from "@/components/ui/warning";
import { PdfChoices } from "@/components/whatsapp/pdf-choices";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { PDF_FAILED } from "@/lib/pdf-response";
import { missingText, monthCoverage } from "@/lib/report/period";
import { monthCount, rangeLabel } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { periodChoice } from "../choice";
import { sendPeriodAction } from "./actions";
import { loadPeriod } from "./load";
import { PeriodSheet } from "./period-sheet";
import styles from "./period-sheet.module.css";

export async function generateMetadata({ params }: PageProps<"/laporan/[kelompok]/periode/[rentang]">): Promise<Metadata> {
  const t = await getT();
  const { period } = await loadPeriod(params, new Date());
  return { title: `${period.kelompok.name}, ${rangeLabel(period.range, t)}` };
}

/** One kelompok over several months. What is on the paper here is also the PDF. */
export default async function PeriodPage({ params, searchParams }: PageProps<"/laporan/[kelompok]/periode/[rentang]">) {
  const t = await getT();
  const now = new Date();
  const { viewer, key, period } = await loadPeriod(params, now);
  const { kelompok, range, months } = period;
  const some = months.length > 0;
  const account = await getAccount(getDb(), viewer);
  const choice = periodChoice(kelompok.slug, period.all, now);
  return (
    <AppShell
      wide
      papers={some}
      left={t("Beranda", "Home")}
      back={routes.home}
      right={<PeriodPicker key={key} current={key} choice={choice} />}
      account={account}
      title={
        !some
          ? t("Belum ada bulan yang disetujui", "No approved months yet")
          : months.length === monthCount(range)
            ? t(`Semua ${months.length} bulan sudah disetujui KI`, `The KI has approved all ${months.length} months`)
            : t(`${monthCoverage(range, period, t)} sudah disetujui KI`, `The KI has approved ${monthCoverage(range, period, t)}`)
      }
      lead={`${kelompok.name}, ${rangeLabel(range, t)}. ${missingText(range, period.missing, t)}`.trim()}
      aside={some && <PdfChoices key={key} href={routes.periodPdf(kelompok.slug, key)} send={account.lock ? undefined : sendPeriodAction.bind(null, kelompok.slug, key)} />}
    >
      {PDF_FAILED in (await searchParams) && <Warning title={t("PDF belum bisa dibuat", "The PDF cannot be made yet")}>{t("Coba unduh lagi sebentar lagi.", "Try to download it again in a moment.")}</Warning>}
      {some ? (
        <Papers>
          <PeriodSheet period={period} />
        </Papers>
      ) : (
        <div className={styles.other}>
          <p>{t("Laporan ini dibuat dari laporan bulanan yang sudah disetujui KI. Pilih periode lain, atau buka lagi setelah KI menyetujui.", "This report is made from monthly reports the KI has approved. Choose another period, or come back once the KI has approved.")}</p>
          <PeriodChoices key={key} current={key} choice={choice} />
        </div>
      )}
    </AppShell>
  );
}
