import type { Metadata } from "next";
import { DesaTabs } from "@/components/desa/desa-tabs";
import { desaMonthPicker } from "@/components/desa/month-picker";
import { AppShell } from "@/components/ui/app-shell";
import { PdfLink } from "@/components/ui/pdf-link";
import { Warning } from "@/components/ui/warning";
import { getAccount } from "@/lib/data/account";
import { getDb } from "@/lib/db/client";
import { PDF_FAILED } from "@/lib/pdf-response";
import { counted } from "@/lib/report/desa-cells";
import { routes } from "@/lib/routes";
import { loadDesaMonth } from "../../load";
import { DesaReport } from "./desa-report";

export async function generateMetadata({ params, searchParams }: PageProps<"/desa/[bulan]/laporan">): Promise<Metadata> {
  const { data } = await loadDesaMonth(params, searchParams, routes.desaReport, new Date());
  return { title: `Laporan ${data.desa.name}, ${data.period.label}` };
}

/** The combined report of all kelompok. What is on the papers here is also the PDF. */
export default async function DesaReportPage({ params, searchParams }: PageProps<"/desa/[bulan]/laporan">) {
  const now = new Date();
  const { viewer, data, chosen, link } = await loadDesaMonth(params, searchParams, routes.desaReport, now);
  const { period, approved, rows } = data;
  return (
    <AppShell
      wide
      papers={approved > 0}
      left={data.desa.name}
      back={viewer.level === "admin" ? routes.home : undefined}
      right={await desaMonthPicker(period, link(routes.desaReport), now)}
      account={await getAccount(getDb(), viewer)}
      title={approved === 0 ? `Belum ada laporan ${period.label}` : approved === rows.length ? "Laporan desa sudah lengkap" : "Laporan desa belum lengkap"}
      lead={
        approved === 0
          ? "Laporan desa dibuat dari laporan kelompok yang sudah disetujui KI."
          : counted(data)
      }
      aside={<DesaTabs current="laporan" month={period.key} desa={chosen} />}
      hero={approved > 0 && <PdfLink href={link(routes.desaReportPdf)(period.key)} />}
    >
      {PDF_FAILED in (await searchParams) && <Warning title="PDF belum bisa dibuat">Coba unduh lagi sebentar lagi.</Warning>}
      {approved > 0 ? <DesaReport data={data} now={now} /> : <p>Lihat tab Status untuk tahu kelompok mana yang belum selesai.</p>}
    </AppShell>
  );
}
