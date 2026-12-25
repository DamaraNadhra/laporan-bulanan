import { redirect } from "next/navigation";
import { pdfResponse } from "@/lib/pdf-response";
import { routes } from "@/lib/routes";
import { loadDesaMonth } from "../../../load";

export async function GET(_request: Request, { params }: RouteContext<"/desa/[bulan]/laporan/pdf">) {
  const { data } = await loadDesaMonth(params, routes.desaReport, new Date());
  const page = routes.desaReport(data.period.key);
  if (data.approved === 0) redirect(page);
  return pdfResponse(page, `laporan-desa-${data.period.key}.pdf`);
}
