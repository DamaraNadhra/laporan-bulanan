import { getT } from "@/lib/language/server";
import type { Metadata } from "next";
import { desaPeriodChoice } from "@/components/desa/period-choice";
import { PeriodChoices, PeriodPicker } from "@/components/report/period-picker";
import { AppShell } from "@/components/ui/app-shell";
import { Warning } from "@/components/ui/warning";
import { PdfChoices } from "@/components/whatsapp/pdf-choices";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { PDF_FAILED } from "@/lib/pdf-response";
import { desaCoverage } from "@/lib/report/period";
import { rangeLabel } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { sendDesaPeriodAction } from "./actions";
import { DesaPeriodSheet } from "./desa-period-sheet";
import { loadDesaPeriod } from "./load";

export async function generateMetadata({ params, searchParams }: PageProps<"/desa/periode/[rentang]">): Promise<Metadata> {
  const t = await getT();
  const { data } = await loadDesaPeriod(params, searchParams, new Date());
  return { title: t(`Laporan ${data.name}, ${rangeLabel(data.range, t)}`, `${data.name} report, ${rangeLabel(data.range, t)}`) };
}

/** All kelompok over several months. What is on the paper here is also the PDF. */
export default async function DesaPeriodPage({ params, searchParams }: PageProps<"/desa/periode/[rentang]">) {
  const t = await getT();
  const now = new Date();
  const { viewer, key, chosen, data } = await loadDesaPeriod(params, searchParams, now);
  const account = await getAccount(getDb(), viewer);
  const choice = await desaPeriodChoice(now, chosen);
  const { counted, expected } = desaCoverage(data.range, data.rows);
  const some = data.sensus !== null;
  const label = rangeLabel(data.range, t);
  return (
    <AppShell
      wide
      papers={some}
      left={chosen ? data.name : t("Beranda", "Home")}
      back={routes.home}
      right={<PeriodPicker key={key} current={key} choice={choice} />}
      account={account}
      title={!some ? t(`Belum ada laporan ${label}`, `No ${label} report yet`) : counted === expected ? t("Laporan desa sudah lengkap", "The desa report is complete") : t("Laporan desa belum lengkap", "The desa report is not complete yet")}
      lead={some ? t(`${data.name}, ${label}. ${counted} dari ${expected} laporan sudah disetujui KI.`, `${data.name}, ${label}. The KI has approved ${counted} of ${expected} reports.`) : t("Laporan desa dibuat dari laporan kelompok yang sudah disetujui KI.", "The desa report is made from the kelompok reports the KI has approved.")}
      aside={some && <PdfChoices key={key} href={routes.desaPeriodPdf(key, chosen)} send={account.lock ? undefined : sendDesaPeriodAction.bind(null, key, chosen)} />}
    >
      {PDF_FAILED in (await searchParams) && <Warning title={t("PDF belum bisa dibuat", "The PDF cannot be made yet")}>{t("Coba unduh lagi sebentar lagi.", "Try to download it again in a moment.")}</Warning>}
      {some ? <DesaPeriodSheet data={data} /> : <PeriodChoices key={key} current={key} choice={choice} />}
    </AppShell>
  );
}
