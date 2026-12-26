import { redirect } from "next/navigation";
import { pdfResponse } from "@/lib/pdf-response";
import { rangeFile } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { loadDesaPeriod } from "../load";

export async function GET(_request: Request, { params }: RouteContext<"/desa/periode/[rentang]/pdf">) {
  const { key, data } = await loadDesaPeriod(params, new Date());
  const page = routes.desaPeriod(key);
  if (!data.sensus) redirect(page);
  return pdfResponse(page, `laporan-desa-${rangeFile(data.range)}.pdf`);
}
