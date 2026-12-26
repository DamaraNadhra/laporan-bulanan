import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth/current";
import { getKelompok } from "@/lib/data/kelompok";
import { getKelompokPeriod } from "@/lib/data/period-report";
import { getDb } from "@/lib/db/client";
import { monthCount, parseRange, rangeKey } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { monthKey } from "@/lib/time";
import { orNotFound } from "../../[bulan]/load";

/** The report over several months at this address and who is looking, or a 404 when they may not know it exists. One month has its own page. */
export async function loadPeriod(params: Promise<{ kelompok: string; rentang: string }>, now: Date) {
  const { kelompok: slug, rentang } = await params;
  const viewer = await requireViewer({ returnTo: routes.period(slug, rentang), printable: true });
  const { id } = await orNotFound(getKelompok(getDb(), viewer, { slug }));
  const range = parseRange(rentang);
  if (!range) notFound();
  if (monthCount(range) === 1) redirect(routes.sheet(slug, monthKey(range.from)));
  return { viewer, key: rangeKey(range), period: await orNotFound(getKelompokPeriod(getDb(), viewer, { kelompokId: id, range }, now)) };
}
