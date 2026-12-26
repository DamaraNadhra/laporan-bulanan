import type { PeriodChoice } from "@/components/report/period-picker";
import { listPeriods } from "@/lib/data/periods";
import { getDb } from "@/lib/db/client";
import { routes } from "@/lib/routes";
import { currentMonth, monthKey } from "@/lib/time";

/** What the desa report on one page can be opened for. */
export async function desaPeriodChoice(now: Date): Promise<PeriodChoice> {
  const months = await listPeriods(getDb(), now);
  return {
    months: months.map((m) => ({ key: m.key, href: routes.desaReport(m.key) })),
    base: routes.desaPeriod(""),
    today: monthKey(currentMonth(now)),
  };
}
