import type { Metadata } from "next";
import { routes } from "@/lib/routes";
import { loadDesaMonth } from "../../load";
import { DesaSheet } from "./desa-sheet";
import { ReportShell } from "./report-shell";

export async function generateMetadata({ params }: PageProps<"/desa/[bulan]/laporan">): Promise<Metadata> {
  const { data } = await loadDesaMonth(params, routes.desaReport, new Date());
  return { title: `Laporan ${data.name}, ${data.period.label}` };
}

/** The whole desa on one page. What is on the papers here is also the PDF. */
export default async function DesaSheetPage({ params, searchParams }: PageProps<"/desa/[bulan]/laporan">) {
  const now = new Date();
  const { viewer, data } = await loadDesaMonth(params, routes.desaReport, now);
  return (
    <ReportShell viewer={viewer} data={data} now={now} search={await searchParams} form="one-page">
      <DesaSheet data={data} />
    </ReportShell>
  );
}
