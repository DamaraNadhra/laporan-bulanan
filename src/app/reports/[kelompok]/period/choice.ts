import type { PeriodChoice } from "@/components/report/period-picker";
import { monthChoices } from "@/components/report/report-page";
import type { ReportView } from "@/lib/data/reports";
import { routes } from "@/lib/routes";
import { currentMonth, monthKey } from "@/lib/time";

/** What one kelompok's report can be opened for. `all` comes from `listKelompokReports`. */
export const periodChoice = (slug: string, all: ReportView[], now: Date): PeriodChoice => ({
  months: monthChoices(all).map((m) => ({ ...m, href: routes.sheet(slug, m.key) })),
  base: routes.period(slug, ""),
  today: monthKey(currentMonth(now)),
});
