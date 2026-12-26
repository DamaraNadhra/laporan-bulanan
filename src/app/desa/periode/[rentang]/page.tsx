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
  const { data } = await loadDesaPeriod(params, searchParams, new Date());
  return { title: `Laporan ${data.name}, ${rangeLabel(data.range)}` };
}

/** All kelompok over several months. What is on the paper here is also the PDF. */
export default async function DesaPeriodPage({ params, searchParams }: PageProps<"/desa/periode/[rentang]">) {
  const now = new Date();
  const { viewer, key, chosen, data } = await loadDesaPeriod(params, searchParams, now);
  const account = await getAccount(getDb(), viewer);
  const choice = await desaPeriodChoice(now, chosen);
  const { counted, expected } = desaCoverage(data.range, data.rows);
  const some = data.sensus !== null;
  const label = rangeLabel(data.range);
  return (
    <AppShell
      wide
      papers={some}
      left={chosen ? data.name : "Beranda"}
      back={routes.home}
      right={<PeriodPicker key={key} current={key} choice={choice} />}
      account={account}
      title={!some ? `Belum ada laporan ${label}` : counted === expected ? "Laporan desa sudah lengkap" : "Laporan desa belum lengkap"}
      lead={some ? `${data.name}, ${label}. ${counted} dari ${expected} laporan sudah disetujui KI.` : "Laporan desa dibuat dari laporan kelompok yang sudah disetujui KI."}
      aside={some && <PdfChoices key={key} href={routes.desaPeriodPdf(key, chosen)} send={account.lock ? undefined : sendDesaPeriodAction.bind(null, key, chosen)} />}
    >
      {PDF_FAILED in (await searchParams) && <Warning title="PDF belum bisa dibuat">Coba unduh lagi sebentar lagi.</Warning>}
      {some ? <DesaPeriodSheet data={data} /> : <PeriodChoices key={key} current={key} choice={choice} />}
    </AppShell>
  );
}
