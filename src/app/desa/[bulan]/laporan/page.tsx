import { getT } from "@/lib/language/server";
import { monthLabel } from "@/lib/time";
import type { Metadata } from "next";
import { routes } from "@/lib/routes";
import { loadDesaMonth } from "../../load";
import { DesaSheet } from "./desa-sheet";
import { ReportShell } from "./report-shell";

export async function generateMetadata({ params, searchParams }: PageProps<"/desa/[bulan]/laporan">): Promise<Metadata> {
  const t = await getT();
  const { data } = await loadDesaMonth(params, searchParams, routes.desaReport, new Date());
  return { title: t(`Laporan ${data.name}, ${monthLabel(data.period, t)}`, `${data.name} report, ${monthLabel(data.period, t)}`) };
}

/** The whole desa on one page. What is on the papers here is also the PDF. */
export default async function DesaSheetPage({ params, searchParams }: PageProps<"/desa/[bulan]/laporan">) {
  const now = new Date();
  const { viewer, data, chosen } = await loadDesaMonth(params, searchParams, routes.desaReport, now);
  return (
    <ReportShell viewer={viewer} data={data} chosen={chosen} now={now} search={await searchParams} form="one-page">
      <DesaSheet data={data} />
    </ReportShell>
  );
}
