import { indonesian, type Translate } from "@/lib/language";

export const SYDNEY = "Australia/Sydney";

/** A report month. `month` is 1 to 12. */
export interface Month {
  year: number;
  month: number;
}

interface WallClock extends Month {
  day: number;
  hour: number;
  minute: number;
}

/** The date and time a wall clock shows in `timeZone`. */
export function wallClock(date: Date, timeZone: string): WallClock {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

/** The moment a wall clock in `timeZone` shows this date and time. Handles daylight saving. */
export function fromWallClock(w: WallClock, timeZone: string): Date {
  const target = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const seen = wallClock(new Date(guess), timeZone);
    guess += target - Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute);
  }
  return new Date(guess);
}

export function addMonths({ year, month }: Month, n: number): Month {
  const index = year * 12 + (month - 1) + n;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function compareMonths(a: Month, b: Month) {
  return a.year * 12 + a.month - (b.year * 12 + b.month);
}

/** `2026-12`, as used in URLs and settings. */
export function monthKey({ year, month }: Month) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function parseMonthKey(key: string): Month | null {
  const m = /^(20\d\d)-(0[1-9]|1[0-2])$/.exec(key);
  return m ? { year: Number(m[1]), month: Number(m[2]) } : null;
}

/** The month it is now in Sydney. */
export function currentMonth(now: Date): Month {
  const { year, month } = wallClock(now, SYDNEY);
  return { year, month };
}

/** A month can be filled from the 1st, Sydney time. */
export function monthOpensAt({ year, month }: Month) {
  return fromWallClock({ year, month, day: 1, hour: 0, minute: 0 }, SYDNEY);
}

const MONTHS_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;
const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;
const DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const MONTH_NAMES = { id: MONTHS, en: MONTHS_EN };
export const DAY_NAMES = { id: DAYS, en: DAYS_EN };

export function monthName(month: number, t: Translate = indonesian) {
  return (t.lang === "en" ? MONTHS_EN : MONTHS)[month - 1] ?? "";
}

/** `Desember 2026`, or `December 2026` */
export function monthLabel({ year, month }: Month, t: Translate = indonesian) {
  return `${monthName(month, t)} ${year}`;
}

/** `Kamis 7 Januari, 23.59`, or `Thursday 7 January, 23:59`, in `timeZone`. */
export function formatDateTime(date: Date, timeZone: string, t: Translate = indonesian) {
  const w = wallClock(date, timeZone);
  const day = (t.lang === "en" ? DAYS_EN : DAYS)[new Date(Date.UTC(w.year, w.month - 1, w.day)).getUTCDay()];
  return `${day} ${w.day} ${monthName(w.month, t)}, ${formatTime(date, timeZone, t)}`;
}

/** `23.59`, or `23:59`, in `timeZone`. */
export function formatTime(date: Date, timeZone: string, t: Translate = indonesian) {
  const w = wallClock(date, timeZone);
  return `${String(w.hour).padStart(2, "0")}${t(".", ":")}${String(w.minute).padStart(2, "0")}`;
}

/** `1 April 2027` in `timeZone`. */
export function formatDate(date: Date, timeZone: string, t: Translate = indonesian) {
  const w = wallClock(date, timeZone);
  return `${w.day} ${monthLabel(w, t)}`;
}

/** `30 Maret, 19.30`, or `hari ini, 20.05`, in `timeZone`. */
export function formatMoment(date: Date, timeZone: string, now: Date, t: Translate = indonesian) {
  const day = formatDate(date, timeZone, t);
  const w = wallClock(date, timeZone);
  return `${day === formatDate(now, timeZone, t) ? t("hari ini", "today") : `${w.day} ${monthName(w.month, t)}`}, ${formatTime(date, timeZone, t)}`;
}

/** Calendar days from now to the deadline in Sydney: 0 today, negative once the day has passed. */
export function daysUntil(deadline: Date, now: Date) {
  const day = (d: Date) => {
    const w = wallClock(d, SYDNEY);
    return Date.UTC(w.year, w.month - 1, w.day) / 86_400_000;
  };
  return day(deadline) - day(now);
}

/** `Batas kirim Kamis 7 Januari, 23.59 waktu Sydney. Masih 3 hari.` */
export function deadlineText(deadline: Date, now: Date, t: Translate = indonesian) {
  const when = `${formatDateTime(deadline, SYDNEY, t)} ${t("waktu Sydney", "Sydney time")}`;
  if (now >= deadline) return t(`Batas kirim sudah lewat, ${when}.`, `The deadline has passed, ${when}.`);
  const days = daysUntil(deadline, now);
  const left = days === 0 ? t("Hari ini terakhir.", "Today is the last day.") : days === 1 ? t("Tinggal sampai besok.", "Only until tomorrow.") : t(`Masih ${days} hari.`, `${days} days left.`);
  return t(`Batas kirim ${when}. ${left}`, `Deadline ${when}. ${left}`);
}

/** A moment as the values of a date and a time input, such as `2027-01-07` and `23:59`. */
export function toInputs(date: Date, timeZone: string) {
  const w = wallClock(date, timeZone);
  const two = (n: number) => String(n).padStart(2, "0");
  return { date: `${w.year}-${two(w.month)}-${two(w.day)}`, time: `${two(w.hour)}:${two(w.minute)}` };
}

/** The reverse of `toInputs`. Null when either is empty or not a real date. */
export function fromInputs(date: string, time: string, timeZone: string): Date | null {
  const d = /^(20\d\d)-(\d\d)-(\d\d)$/.exec(date);
  const t = /^([01]\d|2[0-3]):([0-5]\d)/.exec(time);
  if (!d || !t) return null;
  const w = { year: Number(d[1]), month: Number(d[2]), day: Number(d[3]), hour: Number(t[1]), minute: Number(t[2]) };
  const day = new Date(Date.UTC(w.year, w.month - 1, w.day));
  if (day.getUTCMonth() !== w.month - 1 || day.getUTCDate() !== w.day) return null;
  return fromWallClock(w, timeZone);
}

/** `Kamis 24 Desember 2026` in `timeZone`. */
export function formatDay(date: Date, timeZone: string, t: Translate = indonesian) {
  const w = wallClock(date, timeZone);
  const day = (t.lang === "en" ? DAYS_EN : DAYS)[new Date(Date.UTC(w.year, w.month - 1, w.day)).getUTCDay()];
  return `${day} ${w.day} ${monthName(w.month, t)} ${w.year}`;
}
