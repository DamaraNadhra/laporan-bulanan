import { notFound, redirect } from "next/navigation";
import { getDesaPeriod } from "@/lib/data/period-report";
import { getDb } from "@/lib/db/client";
import { monthCount, parseRange, rangeKey } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { monthKey } from "@/lib/time";
import { enterDesa } from "../../load";

/** The desa report over several months at this address and who is looking. A 404 like `enterDesa`. One month has its own page. */
export async function loadDesaPeriod(params: Promise<{ rentang: string }>, search: Parameters<typeof enterDesa>[0], now: Date) {
  const { rentang } = await params;
  const { viewer, desa, chosen } = await enterDesa(search, (d) => routes.desaPeriod(rentang, d));
  const range = parseRange(rentang);
  if (!range) notFound();
  if (monthCount(range) === 1) redirect(routes.desaReport(monthKey(range.from), chosen));
  return { viewer, chosen, key: rangeKey(range), data: await getDesaPeriod(getDb(), viewer, range, now, desa.id) };
}
