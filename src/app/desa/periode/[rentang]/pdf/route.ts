import { redirect } from "next/navigation";
import { pdfResponse } from "@/lib/pdf-response";
import { rangeFile } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { desaIn } from "../../../load";
import { loadDesaPeriod } from "../load";

export async function GET(request: Request, { params }: RouteContext<"/desa/periode/[rentang]/pdf">) {
  const { key, chosen, data } = await loadDesaPeriod(params, desaIn(request), new Date());
  const page = routes.desaPeriod(key, chosen);
  if (!data.sensus) redirect(page);
  return pdfResponse(page, `laporan-${data.slug}-${rangeFile(data.range)}.pdf`);
}
