import { redirect } from "next/navigation";
import { pdfResponse } from "@/lib/pdf-response";
import { routes } from "@/lib/routes";
import { loadDesaMonth } from "../../../load";

export async function GET(request: Request, { params }: RouteContext<"/desa/[bulan]/laporan/pdf">) {
  const search = Promise.resolve({ desa: new URL(request.url).searchParams.get("desa") ?? undefined });
  const { data, link } = await loadDesaMonth(params, search, routes.desaReport, new Date());
  const page = link(routes.desaReport)(data.period.key);
  if (data.approved === 0) redirect(page);
  return pdfResponse(page, `laporan-${data.desa.slug}-${data.period.key}.pdf`);
}
