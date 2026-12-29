import { getT } from "@/lib/language/server";
import { monthLabel } from "@/lib/time";
import type { Metadata } from "next";
import { routes } from "@/lib/routes";
import { loadDesaMonth } from "../../../load";
import { DesaReport } from "../desa-report";
import { ReportShell } from "../report-shell";

export async function generateMetadata({ params, searchParams }: PageProps<"/desa/[bulan]/laporan/per-bagian">): Promise<Metadata> {
  const t = await getT();
  const { data } = await loadDesaMonth(params, searchParams, routes.desaItems, new Date());
  return { title: t(`Laporan ${data.name} per bagian, ${monthLabel(data.period, t)}`, `${data.name} report by part, ${monthLabel(data.period, t)}`) };
}

/** Every item on its own page, all kelompok side by side. What is on the papers here is also the PDF. */
export default async function DesaReportPage({ params, searchParams }: PageProps<"/desa/[bulan]/laporan/per-bagian">) {
  const now = new Date();
  const { viewer, data, chosen } = await loadDesaMonth(params, searchParams, routes.desaItems, now);
  return (
    <ReportShell viewer={viewer} data={data} chosen={chosen} now={now} search={await searchParams} form="items">
      <DesaReport data={data} now={now} />
    </ReportShell>
  );
}
