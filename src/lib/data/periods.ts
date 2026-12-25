import { and, eq } from "drizzle-orm";
import { periods } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError } from "@/lib/errors";
import type { PeriodTimes } from "@/lib/report/state";
import { getSettings, type Settings } from "@/lib/settings";
import {
  addMonths,
  compareMonths,
  currentMonth,
  fromWallClock,
  monthKey,
  monthLabel,
  monthOpensAt,
  parseMonthKey,
  SYDNEY,
  type Month,
} from "@/lib/time";

export interface PeriodInfo extends Month, PeriodTimes {
  id: number;
  /** `2026-12` */
  key: string;
  /** `Desember 2026` */
  label: string;
}

/** The prefilled deadline: a fixed day of the following month, Sydney time. */
export function defaultDeadline(month: Month, s: Pick<Settings, "deadlineDay" | "deadlineTime">) {
  const [hour = 0, minute = 0] = s.deadlineTime.split(":").map(Number);
  return fromWallClock({ ...addMonths(month, 1), day: s.deadlineDay, hour, minute }, SYDNEY);
}

async function findRow(db: Db, m: Month) {
  const [row] = await db.select().from(periods).where(and(eq(periods.year, m.year), eq(periods.month, m.month)));
  return row;
}

/**
 * One report month with its deadline, created with the default deadline the first time it is asked for.
 * Throws NotFoundError before the first month or more than a year ahead.
 */
export async function getPeriod(db: Db, month: Month, now = new Date(), known?: Settings): Promise<PeriodInfo> {
  const s = known ?? (await getSettings(db));
  const first = parseMonthKey(s.firstMonth);
  if ((first && compareMonths(month, first) < 0) || compareMonths(month, currentMonth(now)) > 12) {
    throw new NotFoundError("Bulan tidak ditemukan.");
  }
  let row = await findRow(db, month);
  if (!row) {
    await db
      .insert(periods)
      .values({ year: month.year, month: month.month, deadlineAt: defaultDeadline(month, s) })
      .onConflictDoNothing();
    row = await findRow(db, month);
  }
  if (!row) throw new Error(`Period ${monthKey(month)} could not be created`);

  const next = addMonths(month, 1);
  const nextDeadline = (await findRow(db, next))?.deadlineAt ?? defaultDeadline(next, s);
  const { year, month: number } = row;
  return {
    id: row.id,
    year,
    month: number,
    key: monthKey(row),
    label: monthLabel(row),
    opensAt: monthOpensAt(row),
    deadlineAt: row.deadlineAt,
    closesAt: row.closedAt && row.closedAt < nextDeadline ? row.closedAt : nextDeadline,
  };
}

/** Months that can be filled now, oldest first: usually last month until its successor's deadline, and this month. */
export async function listOpenPeriods(db: Db, now = new Date()): Promise<PeriodInfo[]> {
  const s = await getSettings(db);
  const first = parseMonthKey(s.firstMonth);
  const open: PeriodInfo[] = [];
  for (let back = 2; back >= 0; back--) {
    const month = addMonths(currentMonth(now), -back);
    if (first && compareMonths(month, first) < 0) continue;
    const period = await getPeriod(db, month, now, s);
    if (now < period.closesAt) open.push(period);
  }
  return open;
}

/** Every month that has started, newest first. For a month picker. */
export async function listMonths(db: Db, now = new Date()): Promise<Month[]> {
  const first = parseMonthKey((await getSettings(db)).firstMonth);
  const months: Month[] = [];
  if (!first) return months;
  for (let month = currentMonth(now); compareMonths(month, first) >= 0; month = addMonths(month, -1)) months.push(month);
  return months;
}

/** The month whose deadline comes next. This is what desa and admin open on. */
export async function currentPeriod(db: Db, now = new Date()): Promise<PeriodInfo | null> {
  const open = await listOpenPeriods(db, now);
  return open.find((p) => now < p.deadlineAt) ?? open.at(-1) ?? null;
}
