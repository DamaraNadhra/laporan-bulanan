import type { PeriodChoice } from "@/components/report/period-picker";
import { listPeriods } from "@/lib/data/periods";
import { getDb } from "@/lib/db/client";
import { ofDesa, routes } from "@/lib/routes";
import { currentMonth, monthKey } from "@/lib/time";

/** What the desa report on one page can be opened for. `chosen` is the slug of the desa admin chose. */
export async function desaPeriodChoice(now: Date, chosen?: string): Promise<PeriodChoice> {
  const months = await listPeriods(getDb(), now);
  return {
    months: months.map((m) => ({ key: m.key, href: routes.desaReport(m.key, chosen) })),
    base: routes.desaPeriod(""),
    query: chosen && ofDesa("", chosen),
    today: monthKey(currentMonth(now)),
  };
}
