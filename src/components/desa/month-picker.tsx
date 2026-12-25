import { MonthPicker } from "@/components/report/month-picker";
import { listPeriods, type PeriodInfo } from "@/lib/data/periods";
import { getDb } from "@/lib/db/client";

/** The month choice of a desa page: the same page (`route`) for every month so far. */
export async function desaMonthPicker(period: PeriodInfo, route: (month: string) => string, now: Date) {
  const months = await listPeriods(getDb(), now);
  return <MonthPicker current={period.key} months={months.map((m) => ({ key: m.key, href: route(m.key) }))} />;
}
