import { redirect } from "next/navigation";
import { pdfResponse } from "@/lib/pdf-response";
import { routes } from "@/lib/routes";
import { desaIn, loadDesaMonth } from "../../../../load";

export async function GET(request: Request, { params }: RouteContext<"/desa/[bulan]/laporan/per-bagian/pdf">) {
  const { data, link } = await loadDesaMonth(params, desaIn(request), routes.desaItems, new Date());
  const page = link(routes.desaItems)(data.period.key);
  if (data.approved === 0) redirect(page);
  return pdfResponse(page, `laporan-${data.slug}-per-bagian-${data.period.key}.pdf`);
}
