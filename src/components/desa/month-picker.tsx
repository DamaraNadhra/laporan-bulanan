import { MonthPicker } from "@/components/ui/month-picker";
import { listMonths, type PeriodInfo } from "@/lib/data/periods";
import { getDb } from "@/lib/db/client";
import { monthKey, monthLabel } from "@/lib/time";

/** The month choice of a desa page: the same page (`route`) for every month so far. */
export async function desaMonthPicker(period: PeriodInfo, route: (month: string) => string, now: Date) {
  const months = await listMonths(getDb(), now);
  return <MonthPicker label={period.label} months={months.map((m) => ({ label: monthLabel(m), href: route(monthKey(m)) }))} />;
}
