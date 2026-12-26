import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth/current";
import { getDesaPeriod } from "@/lib/data/period-report";
import { getDb } from "@/lib/db/client";
import { canViewDesa } from "@/lib/permissions";
import { monthCount, parseRange, rangeKey } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { monthKey } from "@/lib/time";

/** The desa report over several months at this address and who is looking. A 404 for a kelompok account. One month has its own page. */
export async function loadDesaPeriod(params: Promise<{ rentang: string }>, now: Date) {
  const { rentang } = await params;
  const viewer = await requireViewer({ returnTo: routes.desaPeriod(rentang), printable: true });
  const range = parseRange(rentang);
  if (!range || !canViewDesa(viewer)) notFound();
  if (monthCount(range) === 1) redirect(routes.desaReport(monthKey(range.from)));
  return { viewer, key: rangeKey(range), data: await getDesaPeriod(getDb(), viewer, range, now) };
}
