import { redirect } from "next/navigation";
import { pdfResponse } from "@/lib/pdf-response";
import { routes } from "@/lib/routes";
import { loadDesaPeriod } from "../load";

export async function GET(_request: Request, { params }: RouteContext<"/desa/periode/[rentang]/pdf">) {
  const { key, data } = await loadDesaPeriod(params, new Date());
  const page = routes.desaPeriod(key);
  if (!data.sensus) redirect(page);
  return pdfResponse(page, `laporan-desa-${key.replace("_", "-sampai-")}.pdf`);
}
