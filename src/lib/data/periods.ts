import { both, english, indonesian, type Translate } from "@/lib/language";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { periods, type Period } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { assertAllowed, canManagePeriods, type Viewer } from "@/lib/permissions";
import type { PeriodTimes } from "@/lib/report/state";
import { getSettings, setSetting, type Settings } from "@/lib/settings";
import {
  addMonths,
  compareMonths,
  currentMonth,
  formatDateTime,
  fromWallClock,
  monthKey,
  monthLabel,
  monthOpensAt,
  parseMonthKey,
  SYDNEY,
  type Month,
} from "@/lib/time";
import { note, record } from "./history";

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

/**
 * When a month stops being editable: the next month's deadline, later when admin reopened it until a date,
 * or earlier when admin closed it.
 */
export function closingTime(row: Pick<Period, "closedAt" | "openUntil">, nextDeadline: Date) {
  const own = row.openUntil && row.openUntil > nextDeadline ? row.openUntil : nextDeadline;
  return row.closedAt && row.closedAt < own ? row.closedAt : own;
}

async function findRow(db: Db, m: Month) {
  const [row] = await db.select().from(periods).where(and(eq(periods.year, m.year), eq(periods.month, m.month)));
  return row;
}

const deadlineOf = async (db: Db, m: Month, s: Settings) => (await findRow(db, m))?.deadlineAt ?? defaultDeadline(m, s);

/**
 * One report month with its deadline, created with the default deadline the first time it is asked for.
 * Throws NotFoundError before the first month or more than a year ahead.
 */
export async function getPeriod(db: Db, month: Month, now = new Date(), known?: Settings): Promise<PeriodInfo> {
  const s = known ?? (await getSettings(db));
  const first = parseMonthKey(s.firstMonth);
  if ((first && compareMonths(month, first) < 0) || compareMonths(month, currentMonth(now)) > 12) {
    throw new NotFoundError(both("Bulan tidak ditemukan.", "Month not found."));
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

  return toInfo(row, await findRow(db, addMonths(month, 1)), s);
}

/** A month someone asks about. `id` is null while it is not in the database yet. */
export type SeenPeriod = Omit<PeriodInfo, "id"> & { id: number | null };

/** Like `getPeriod`, but never creates the month. For a question, which changes nothing. */
export async function readPeriod(db: Db, month: Month, now = new Date(), known?: Settings): Promise<SeenPeriod> {
  const s = known ?? (await getSettings(db));
  const first = parseMonthKey(s.firstMonth);
  if ((first && compareMonths(month, first) < 0) || compareMonths(month, currentMonth(now)) > 0) {
    throw new NotFoundError(both("Bulan tidak ditemukan.", "Month not found."));
  }
  const row = await findRow(db, month);
  const like = row ?? { ...month, id: 0, deadlineAt: defaultDeadline(month, s), closedAt: null, openUntil: null };
  return { ...toInfo(like, await findRow(db, addMonths(month, 1)), s), id: row?.id ?? null };
}

function toInfo(row: Pick<Period, "id" | "year" | "month" | "deadlineAt" | "closedAt" | "openUntil">, nextRow: Period | undefined, s: Settings): PeriodInfo {
  const nextDeadline = nextRow?.deadlineAt ?? defaultDeadline(addMonths(row, 1), s);
  const { year, month: number } = row;
  return {
    id: row.id,
    year,
    month: number,
    key: monthKey(row),
    label: monthLabel(row),
    opensAt: monthOpensAt(row),
    deadlineAt: row.deadlineAt,
    closesAt: closingTime(row, nextDeadline),
  };
}

/** Every month from the first one up to this month, oldest first. */
export async function listPeriods(db: Db, now = new Date()): Promise<PeriodInfo[]> {
  const s = await getSettings(db);
  const last = currentMonth(now);
  const months: Month[] = [];
  for (let m = parseMonthKey(s.firstMonth) ?? last; compareMonths(m, last) <= 0; m = addMonths(m, 1)) months.push(m);

  const find = (rows: Period[], m: Month) => rows.find((r) => compareMonths(r, m) === 0);
  let rows = await db.select().from(periods);
  const missing = months.filter((m) => !find(rows, m));
  if (missing.length) {
    await db
      .insert(periods)
      .values(missing.map((m) => ({ year: m.year, month: m.month, deadlineAt: defaultDeadline(m, s) })))
      .onConflictDoNothing();
    rows = await db.select().from(periods);
  }
  return months.flatMap((m) => {
    const row = find(rows, m);
    return row ? [toInfo(row, find(rows, addMonths(m, 1)), s)] : [];
  });
}

/**
 * Months that can be filled now, oldest first: usually last month until its successor's deadline, and this month.
 * Also any older month admin reopened.
 */
export const listOpenPeriods = (db: Db, now = new Date()): Promise<PeriodInfo[]> => openPeriods(db, now, getPeriod);

async function openPeriods<P extends SeenPeriod>(db: Db, now: Date, get: (db: Db, month: Month, now: Date, s: Settings) => Promise<P>): Promise<P[]> {
  const s = await getSettings(db);
  const first = parseMonthKey(s.firstMonth);
  const open: P[] = [];
  const recent = [2, 1, 0].map((back) => addMonths(currentMonth(now), -back));
  const reopened = await db
    .select({ year: periods.year, month: periods.month })
    .from(periods)
    .where(gt(periods.openUntil, now))
    .orderBy(asc(periods.year), asc(periods.month));
  const older = reopened.filter((m) => recent[0] && compareMonths(m, recent[0]) < 0);
  for (const month of [...older, ...recent]) {
    if (first && compareMonths(month, first) < 0) continue;
    const period = await get(db, month, now, s);
    if (now < period.closesAt) open.push(period);
  }
  return open;
}

/** The month whose deadline comes next. This is what desa and admin open on. */
export async function currentPeriod(db: Db, now = new Date()): Promise<PeriodInfo | null> {
  return nextDue(await listOpenPeriods(db, now), now);
}

/** The same without creating a month. */
export const readCurrentPeriod = async (db: Db, now = new Date()): Promise<SeenPeriod | null> => nextDue(await openPeriods(db, now, readPeriod), now);

const nextDue = <P extends SeenPeriod>(open: P[], now: Date) => open.find((p) => now < p.deadlineAt) ?? open.at(-1) ?? null;

/** While no month has started yet: `Januari 2027 bisa diisi mulai Jumat 1 Januari, 00.00 waktu Sydney.` */
export async function firstMonthText(db: Db, now = new Date(), t: Translate = indonesian): Promise<string | null> {
  const first = parseMonthKey((await getSettings(db)).firstMonth);
  const opensAt = first && monthOpensAt(first);
  return opensAt && now < opensAt ? t(`${monthLabel(first)} bisa diisi mulai ${sydneyText(opensAt)}.`, `${monthLabel(first, english)} can be filled in from ${sydneyText(opensAt, english)}.`) : null;
}

export interface AdminPeriod extends PeriodInfo {
  /** No month before this one is used. */
  isFirst: boolean;
  /** The deadline is still the default from settings. */
  isDefault: boolean;
  closedByAdmin: boolean;
  /** Reopening needs a date, because the month would close again at once. */
  closesByItself: boolean;
}

/** A month with what only admin needs to know about it. */
export async function getAdminPeriod(db: Db, viewer: Viewer, month: Month, now = new Date()): Promise<AdminPeriod> {
  assertAllowed(canManagePeriods(viewer));
  const s = await getSettings(db);
  const info = await getPeriod(db, month, now, s);
  const row = await findRow(db, month);
  const nextDeadline = await deadlineOf(db, addMonths(month, 1), s);
  return {
    ...info,
    isFirst: info.key === s.firstMonth,
    isDefault: row?.deadlineSetBy == null,
    closedByAdmin: row?.closedAt?.getTime() === info.closesAt.getTime(),
    closesByItself: now >= nextDeadline,
  };
}

/** Every month from the first one to `ahead` months from now, newest first. */
export async function listAdminPeriods(db: Db, viewer: Viewer, now = new Date(), ahead = 2): Promise<AdminPeriod[]> {
  assertAllowed(canManagePeriods(viewer));
  const first = parseMonthKey((await getSettings(db)).firstMonth);
  const months: AdminPeriod[] = [];
  let month = addMonths(currentMonth(now), ahead);
  while (first && compareMonths(month, first) >= 0) {
    months.push(await getAdminPeriod(db, viewer, month, now));
    month = addMonths(month, -1);
  }
  return months;
}

const sydneyText = (date: Date, t: Translate = indonesian) => `${formatDateTime(date, SYDNEY, t)} ${t("waktu Sydney", "Sydney time")}`;

/** Sets one month's deadline. It stays between the deadlines around it, because each deadline also closes the month before. */
export async function setDeadline(db: Db, viewer: Viewer, month: Month, deadline: Date, now = new Date()) {
  const period = await getAdminPeriod(db, viewer, month, now);
  if (now >= period.closesAt) throw new RuleError("closed", both(`${period.label} sudah ditutup. Buka lagi dulu.`, `${monthLabel(month, english)} is closed. Open it again first.`));
  if (deadline <= now) throw new RuleError("past", both("Batas kirim harus masih akan datang.", "The deadline must be in the future."));
  if (deadline <= period.opensAt) throw new RuleError("too_early", both(`Batas kirim harus sesudah ${period.label} dimulai.`, `The deadline must be after the start of ${monthLabel(month, english)}.`));

  const s = await getSettings(db);
  const [before, after] = [addMonths(month, -1), addMonths(month, 1)];
  const first = parseMonthKey(s.firstMonth);
  if (!first || compareMonths(before, first) >= 0) {
    const limit = await deadlineOf(db, before, s);
    if (deadline <= limit) {
      throw new RuleError("before_previous", both(`Harus sesudah batas kirim ${monthLabel(before)}, ${sydneyText(limit)}.`, `It must be after the ${monthLabel(before, english)} deadline, ${sydneyText(limit, english)}.`));
    }
  }
  const limit = await deadlineOf(db, after, s);
  if (deadline >= limit) {
    throw new RuleError("after_next", both(`Harus sebelum batas kirim ${monthLabel(after)}, ${sydneyText(limit)}.`, `It must be before the ${monthLabel(after, english)} deadline, ${sydneyText(limit, english)}.`));
  }

  await db.transaction(async (tx) => {
    await tx
      .update(periods)
      .set({ deadlineAt: deadline, deadlineSetBy: viewer.id, updatedAt: now })
      .where(eq(periods.id, period.id));
    await record(tx, viewer, "mengubah batas kirim {}", [period.label], note("Menjadi {}.", sydneyText(deadline)));
  });
}

/** Closes a month now. Reports not yet sent can no longer be edited; those with the KI can still be approved. */
export async function closeMonth(db: Db, viewer: Viewer, month: Month, now = new Date()) {
  const period = await getAdminPeriod(db, viewer, month, now);
  if (now < period.opensAt) throw new RuleError("upcoming", both(`${period.label} belum dimulai.`, `${monthLabel(month, english)} has not started yet.`));
  if (now >= period.closesAt) throw new RuleError("closed", both(`${period.label} sudah ditutup.`, `${monthLabel(month, english)} is closed.`));
  await db.transaction(async (tx) => {
    await tx.update(periods).set({ closedAt: now, closedBy: viewer.id, updatedAt: now }).where(eq(periods.id, period.id));
    await record(tx, viewer, "menutup {}", [period.label]);
  });
}

/** Opens a closed month for every kelompok that has not sent its report. Approved reports stay locked. */
export async function reopenMonth(db: Db, viewer: Viewer, month: Month, until: Date | null, now = new Date()) {
  const period = await getAdminPeriod(db, viewer, month, now);
  if (now < period.closesAt) throw new RuleError("open", both(`${period.label} masih dibuka.`, `${monthLabel(month, english)} is still open.`));
  if (period.closesByItself && (!until || until <= now)) {
    throw new RuleError("until_required", both("Pilih sampai kapan bulan ini dibuka. Tanggalnya harus masih akan datang.", "Choose until when this month is open. The date must be in the future."));
  }
  const openUntil = period.closesByItself ? until : null;
  await db.transaction(async (tx) => {
    await tx
      .update(periods)
      .set({ closedAt: null, closedBy: null, openUntil, updatedAt: now })
      .where(eq(periods.id, period.id));
    await record(tx, viewer, "membuka lagi {}", [period.label], openUntil && note("Sampai {}.", sydneyText(openUntil)));
  });
}

/** Reports from before this month are hidden, not deleted. */
export async function setFirstMonth(db: Db, viewer: Viewer, month: Month, now = new Date()) {
  assertAllowed(canManagePeriods(viewer));
  if (compareMonths(month, currentMonth(now)) > 12) throw new RuleError("too_far", both("Bulan pertama paling jauh setahun dari sekarang.", "The first month can be a year from now at most."));
  await db.transaction(async (tx) => {
    await setSetting(tx, viewer, "firstMonth", monthKey(month));
    await record(tx, viewer, "mengubah bulan pertama menjadi {}", [monthLabel(month)]);
  });
}

/** The default deadline, also for months whose deadline nobody has changed and where the new one is still to come. */
export async function setDefaultDeadline(
  db: Db,
  viewer: Viewer,
  value: Pick<Settings, "deadlineDay" | "deadlineTime">,
  now = new Date(),
) {
  assertAllowed(canManagePeriods(viewer));
  await db.transaction(async (tx) => {
    await setSetting(tx, viewer, "deadlineDay", value.deadlineDay);
    await setSetting(tx, viewer, "deadlineTime", value.deadlineTime);
    const untouched = await tx.select().from(periods).where(and(isNull(periods.deadlineSetBy), gt(periods.deadlineAt, now)));
    for (const row of untouched) {
      const deadlineAt = defaultDeadline(row, value);
      if (deadlineAt > now) await tx.update(periods).set({ deadlineAt, updatedAt: now }).where(eq(periods.id, row.id));
    }
    const time = value.deadlineTime.replace(":", ".");
    await record(tx, viewer, "mengubah batas kirim bawaan", [], note("Menjadi tanggal {} bulan berikutnya, {} waktu Sydney.", value.deadlineDay, time));
  });
}
