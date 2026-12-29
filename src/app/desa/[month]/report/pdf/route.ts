import { redirect } from "next/navigation";
import { pdfResponse } from "@/lib/pdf-response";
import { routes } from "@/lib/routes";
import { desaIn, loadDesaMonth } from "../../../load";

export async function GET(request: Request, { params }: RouteContext<"/desa/[month]/report/pdf">) {
  const { data, link } = await loadDesaMonth(params, desaIn(request), routes.desaReport, new Date());
  const page = link(routes.desaReport)(data.period.key);
  if (data.approved === 0) redirect(page);
  return pdfResponse(page, `laporan-${data.slug}-${data.period.key}.pdf`);
}
