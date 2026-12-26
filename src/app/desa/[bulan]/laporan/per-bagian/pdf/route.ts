import { redirect } from "next/navigation";
import { pdfResponse } from "@/lib/pdf-response";
import { routes } from "@/lib/routes";
import { loadDesaMonth } from "../../../../load";

export async function GET(_request: Request, { params }: RouteContext<"/desa/[bulan]/laporan/per-bagian/pdf">) {
  const { data } = await loadDesaMonth(params, routes.desaItems, new Date());
  const page = routes.desaItems(data.period.key);
  if (data.approved === 0) redirect(page);
  return pdfResponse(page, `laporan-desa-per-bagian-${data.period.key}.pdf`);
}
