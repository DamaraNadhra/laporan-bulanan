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

export function monthName(month: number) {
  return MONTHS[month - 1] ?? "";
}

/** `Desember 2026` */
export function monthLabel({ year, month }: Month) {
  return `${monthName(month)} ${year}`;
}

/** `Kamis 7 Januari, 23.59` in `timeZone`. */
export function formatDateTime(date: Date, timeZone: string) {
  const w = wallClock(date, timeZone);
  const day = DAYS[new Date(Date.UTC(w.year, w.month - 1, w.day)).getUTCDay()];
  return `${day} ${w.day} ${monthName(w.month)}, ${formatTime(date, timeZone)}`;
}

/** `23.59` in `timeZone`. */
export function formatTime(date: Date, timeZone: string) {
  const w = wallClock(date, timeZone);
  return `${String(w.hour).padStart(2, "0")}.${String(w.minute).padStart(2, "0")}`;
}

/** `1 April 2027` in `timeZone`. */
export function formatDate(date: Date, timeZone: string) {
  const w = wallClock(date, timeZone);
  return `${w.day} ${monthLabel(w)}`;
}

/** `30 Maret, 19.30`, or `hari ini, 20.05`, in `timeZone`. */
export function formatMoment(date: Date, timeZone: string, now: Date) {
  const day = formatDate(date, timeZone);
  const w = wallClock(date, timeZone);
  return `${day === formatDate(now, timeZone) ? "hari ini" : `${w.day} ${monthName(w.month)}`}, ${formatTime(date, timeZone)}`;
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
export function deadlineText(deadline: Date, now: Date) {
  const when = `${formatDateTime(deadline, SYDNEY)} waktu Sydney`;
  if (now >= deadline) return `Batas kirim sudah lewat, ${when}.`;
  const days = daysUntil(deadline, now);
  const left = days === 0 ? "Hari ini terakhir." : days === 1 ? "Tinggal sampai besok." : `Masih ${days} hari.`;
  return `Batas kirim ${when}. ${left}`;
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
export function formatDay(date: Date, timeZone: string) {
  const w = wallClock(date, timeZone);
  const day = DAYS[new Date(Date.UTC(w.year, w.month - 1, w.day)).getUTCDay()];
  return `${day} ${w.day} ${monthName(w.month)} ${w.year}`;
}

/** `1 jam 12 menit`, `45 menit`, `kurang dari 1 menit` */
export function timeLeft(until: Date, now: Date): string {
  const minutes = Math.floor((until.getTime() - now.getTime()) / 60_000);
  if (minutes < 1) return "kurang dari 1 menit";
  const hours = Math.floor(minutes / 60);
  return [hours && `${hours} jam`, minutes % 60 && `${minutes % 60} menit`].filter(Boolean).join(" ");
}
