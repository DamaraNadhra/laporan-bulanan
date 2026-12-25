import { redirect } from "next/navigation";
import { pdfResponse } from "@/lib/pdf-response";
import { routes } from "@/lib/routes";
import { loadPeriod } from "../load";

export async function GET(_request: Request, { params }: RouteContext<"/laporan/[kelompok]/periode/[rentang]/pdf">) {
  const { key, period } = await loadPeriod(params, new Date());
  const { slug } = period.kelompok;
  const page = routes.period(slug, key);
  if (period.months.length === 0) redirect(page);
  return pdfResponse(page, `laporan-${slug}-${key.replace("_", "-sampai-")}.pdf`);
}
