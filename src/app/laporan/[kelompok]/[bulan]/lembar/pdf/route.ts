import { redirect } from "next/navigation";
import { pdfResponse } from "@/lib/pdf-response";
import { routes } from "@/lib/routes";
import { loadSheet } from "../load";

export async function GET(_request: Request, { params }: RouteContext<"/laporan/[kelompok]/[bulan]/lembar/pdf">) {
  const { report } = (await loadSheet(params, new Date())).sheet;
  const { slug } = report.kelompok;
  const page = routes.sheet(slug, report.period.key);
  // The page explains why desa cannot see it yet.
  if (!report.figures) redirect(page);
  const draft = report.status === "approved" ? "" : "draf-";
  return pdfResponse(page, `${draft}laporan-${slug}-${report.period.key}.pdf`);
}
