import type { MonthRange } from "@/lib/report/range";
import { addMonths, compareMonths, currentMonth, parseMonthKey, type Month } from "@/lib/time";
import type { Period } from "./understand";

/** The months someone means, oldest first. Null when they named none. `approved` is for "the last three": those that have ended, or this month too once it is approved. */
export function monthsMeant(period: Period, now: Date, approved: Month[] = []): MonthRange | null {
  const today = currentMonth(now);
  const last = addMonths(today, -1);
  if (period.type === "range") {
    const [from, to] = [parseMonthKey(period.from), parseMonthKey(period.to)];
    return from && to ? { from, to } : null;
  }
  if (period.type === "recent") {
    const to = approved.some((m) => compareMonths(m, today) === 0) ? today : last;
    return { from: addMonths(to, 1 - period.count), to };
  }
  if (period.type === "none") return null;
  return period.type === "this" ? { from: today, to: today } : { from: last, to: last };
}
