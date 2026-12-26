import { fromWallClock, SYDNEY, wallClock } from "@/lib/time";

/** Local hour at which reminders go out. */
export const REMINDER_HOUR = 9;
/** Nothing is sent before 08:00 or from 20:00 local time. */
export const DAY_STARTS = 8;
export const DAY_ENDS = 20;

/** Days before the deadline on which a penerobos who has not sent the report is reminded. */
export const REMIND_DAYS_BEFORE = [3, 1, 0] as const;
/** The KI gets a copy of this one. */
export const COPY_KI_DAYS_BEFORE = 3;
/** A KI is reminded once after a report has waited this long. */
export const KI_WAIT_HOURS = 24;

/** This moment, or 08:00 local time when it falls at night. */
export function nextSendTime(at: Date, timeZone: string): Date {
  const w = wallClock(at, timeZone);
  if (w.hour >= DAY_STARTS && w.hour < DAY_ENDS) return at;
  return fromWallClock({ ...w, day: w.hour < DAY_STARTS ? w.day : w.day + 1, hour: DAY_STARTS, minute: 0 }, timeZone);
}

/**
 * 09:00 local time, `daysBefore` the deadline's date. The date is Sydney's, the one people see everywhere in the app:
 * 23:59 in Sydney is already the next day in Auckland. In Rarotonga it is still early that morning, so 09:00 on that date
 * comes too late: everything there moves one day earlier.
 */
export function reminderTime(deadline: Date, daysBefore: number, timeZone: string): Date {
  const d = wallClock(deadline, SYDNEY);
  const morning = (day: number, zone: string) => fromWallClock({ year: d.year, month: d.month, day, hour: REMINDER_HOUR, minute: 0 }, zone);
  const behind = morning(d.day, SYDNEY) < deadline && morning(d.day, timeZone) >= deadline;
  return morning(d.day - daysBefore - (behind ? 1 : 0), timeZone);
}

/** 20:00 local time on the day of `at`. */
export function endOfSending(at: Date, timeZone: string): Date {
  return fromWallClock({ ...wallClock(at, timeZone), hour: DAY_ENDS, minute: 0 }, timeZone);
}

/** `2027-01-07`, the calendar day it is in `timeZone`. */
export function dayKey(at: Date, timeZone: string): string {
  const { year, month, day } = wallClock(at, timeZone);
  return [year, String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
}
