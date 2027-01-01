import { both, indonesian, type Translate } from "@/lib/language";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDesaMonth } from "@/lib/data/desa";
import { chosenDesa, openDesa } from "@/lib/data/desa-list";
import { getDesaPeriod, getKelompokPeriod } from "@/lib/data/period-report";
import { getReport, type ReportRef } from "@/lib/data/reports";
import { kelompok, messageOutbox, reportEvents, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { rangeKey, rangeLabel, type MonthRange } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { formatTime, monthLabel, SYDNEY, type Month } from "@/lib/time";
import type { OutboxNote } from "./dispatch";
import { stateOf } from "./log";
import { messages } from "./messages";
import { switchKey } from "./switches";
import { about, appUrl } from "./notices";

/** Asking again within this time is a second tap, not a second wish. */
export const ASK_AGAIN_AFTER_MS = 10 * 60_000;

export interface Wish {
  kind: "own_report" | "own_desa" | "own_period" | "own_desa_period";
  about: string;
  body: string;
  reportId?: number;
  periodId?: number;
}

const OFF = both("Admin mematikan pengiriman PDF lewat WhatsApp. Untuk sekarang, unduh PDF-nya.", "Admin has turned off sending PDFs by WhatsApp. For now, download the PDF.");

/** Queues one PDF to the number on this person's own account. There is no way to name another number. */
async function ask(db: Db, viewer: Viewer, wish: Wish, now: Date): Promise<number> {
  const chosen = await getSettings(db);
  if (!chosen[switchKey("own_pdf")]) throw new RuleError("muted", OFF);
  if (chosen.systemLocked) throw new RuleError("system_locked", both("Sistem sedang dikunci, jadi WhatsApp belum mengirim apa pun. Untuk sekarang, unduh PDF-nya.", "The system is locked, so WhatsApp sends nothing for now. Download the PDF instead."));
  const [user] = await db.select({ phone: users.phone }).from(users).where(eq(users.id, viewer.id));
  if (!user?.phone) throw new RuleError("no_phone", both("Nomor WhatsApp Anda belum terdaftar. Minta admin mengisinya di akun Anda.", "Your WhatsApp number is not registered yet. Ask admin to add it to your account."));
  const { about: subject, ...values } = wish;
  const prefix = `${wish.kind}:${subject}:user-${viewer.id}:`;
  const earlier = await db
    .select()
    .from(messageOutbox)
    .where(sql`starts_with(${messageOutbox.key}, ${prefix})`)
    .orderBy(asc(messageOutbox.id));
  const last = earlier.at(-1);
  const recent = last?.attemptedAt && now.getTime() - last.attemptedAt.getTime() < ASK_AGAIN_AFTER_MS;
  if (last && (last.status === "pending" || (recent && (last.status === "sent" || last.status === "unknown")))) return last.id;

  // Two taps at once count the same number of earlier ones, so they make the same key.
  const key = `${prefix}ask-${earlier.length + 1}`;
  await db
    .insert(messageOutbox)
    .values({ ...values, key, toUserId: viewer.id, toPhone: user.phone, sendAfter: now, createdAt: now })
    .onConflictDoNothing({ target: messageOutbox.key });
  const [row] = await db.select({ id: messageOutbox.id }).from(messageOutbox).where(eq(messageOutbox.key, key));
  if (!row) throw new Error("The message could not be queued");
  return row.id;
}

/** One kelompok's report, for anyone who may open it. Only once the KI has approved it. */
export async function askForReport(db: Db, viewer: Viewer, ref: ReportRef, now = new Date()): Promise<number> {
  return ask(db, viewer, await reportWish(db, viewer, ref, now), now);
}

export async function reportWish(db: Db, viewer: Viewer, ref: ReportRef, now = new Date()): Promise<Wish> {
  const report = await getReport(db, viewer, ref, now);
  if (!report.figures || report.status !== "approved" || report.id === null) {
    throw new RuleError("not_approved", both("Laporan ini belum disetujui KI, jadi belum bisa dikirim.", "The KI has not approved this report yet, so it cannot be sent."));
  }
  const [latest] = await db
    .select({ id: reportEvents.id })
    .from(reportEvents)
    .where(eq(reportEvents.reportId, report.id))
    .orderBy(desc(reportEvents.id))
    .limit(1);
  return { kind: "own_report", about: `event-${latest?.id}`, body: messages.own_report(about(report.kelompok, ref.month)), reportId: report.id, periodId: report.period.id };
}

/** The desa report, for desa and admin. `slug` is the desa admin chose. */
export async function askForDesa(db: Db, viewer: Viewer, month: Month, now = new Date(), slug?: string): Promise<number> {
  const desa = await openDesa(db, viewer, slug ? { slug } : null);
  const { approved, period } = await getDesaMonth(db, viewer, month, now, desa.id);
  if (!approved) throw new RuleError("not_approved", both("Belum ada laporan yang disetujui KI, jadi belum bisa dikirim.", "The KI has not approved any report yet, so it cannot be sent."));
  const link = appUrl() + routes.desaReport(period.key, await chosenDesa(db, viewer, desa));
  return ask(db, viewer, { kind: "own_desa", about: `period-${period.id}:desa-${desa.id}`, body: messages.own_desa({ desa: desa.name, month: monthLabel(month), link }), periodId: period.id }, now);
}

const NO_MONTHS = both("Belum ada bulan yang disetujui KI dalam periode ini, jadi belum bisa dikirim.", "The KI has not approved any month in this period yet, so it cannot be sent.");

/** One kelompok over several months, for anyone who may open it. */
export async function askForPeriod(db: Db, viewer: Viewer, ref: { kelompokId: number; range: MonthRange }, now = new Date()): Promise<number> {
  return ask(db, viewer, await periodWish(db, viewer, ref, now), now);
}

export async function periodWish(db: Db, viewer: Viewer, ref: { kelompokId: number; range: MonthRange }, now = new Date()): Promise<Wish> {
  const { kelompok: k, months } = await getKelompokPeriod(db, viewer, ref, now);
  if (!months.length) throw new RuleError("not_approved", NO_MONTHS);
  const key = rangeKey(ref.range);
  const body = messages.own_period({ kelompok: k.name, period: rangeLabel(ref.range), link: appUrl() + routes.period(k.slug, key) });
  return { kind: "own_period", about: `kelompok-${k.id}:range-${key}`, body };
}

/** The desa over several months, for desa and admin. `slug` is the desa admin chose. */
export async function askForDesaPeriod(db: Db, viewer: Viewer, range: MonthRange, now = new Date(), slug?: string): Promise<number> {
  const desa = await openDesa(db, viewer, slug ? { slug } : null);
  const { sensus } = await getDesaPeriod(db, viewer, range, now, desa.id);
  if (!sensus) throw new RuleError("not_approved", NO_MONTHS);
  const key = rangeKey(range);
  const body = messages.own_desa_period({ desa: desa.name, period: rangeLabel(range), link: appUrl() + routes.desaPeriod(key, await chosenDesa(db, viewer, desa)) });
  return ask(db, viewer, { kind: "own_desa_period", about: `desa-${desa.id}:range-${key}`, body }, now);
}

export interface OwnResult {
  ok: boolean;
  title: string;
  text: string;
}

/** What became of the PDF this person asked for, in words for them. */
export async function ownResult(db: Db, viewer: Viewer, id: number, now = new Date(), t: Translate = indonesian): Promise<OwnResult> {
  const [found] = await db
    .select({ row: messageOutbox, timezone: kelompok.timezone })
    .from(messageOutbox)
    .innerJoin(users, eq(users.id, messageOutbox.toUserId))
    .leftJoin(kelompok, eq(kelompok.id, users.kelompokId))
    .where(and(eq(messageOutbox.id, id), eq(messageOutbox.toUserId, viewer.id)));
  if (!found) throw new NotFoundError(both("Pesan tidak ditemukan.", "Message not found."));
  const { row } = found;
  const time = (at: Date) => formatTime(at, found.timezone ?? SYDNEY, t);
  // Only admin sees whole numbers. The end is enough to notice that it is an old one.
  const number = t(`nomor Anda yang berakhiran ${row.toPhone.slice(-3)}`, `your number ending in ${row.toPhone.slice(-3)}`);
  switch (stateOf(row, false, now)) {
    case "sent":
      return { ok: true, title: t("PDF terkirim", "PDF sent"), text: t(`Pukul ${time(row.sentAt ?? now)} ke ${number}.`, `At ${time(row.sentAt ?? now)} to ${number}.`) };
    case "sending":
      return { ok: true, title: t("PDF sedang dikirim", "The PDF is being sent"), text: t(`Sebentar lagi sampai di ${number}.`, `It will reach ${number} shortly.`) };
    case "waiting":
      if (row.attempts === 0 && row.sendAfter > now) {
        return { ok: true, title: t(`PDF dikirim pukul ${time(row.sendAfter)}`, `The PDF goes out at ${time(row.sendAfter)}`), text: t("Malam hari tidak ada pesan yang dikirim. Kalau perlu sekarang, unduh PDF-nya.", "No messages are sent at night. If you need it now, download the PDF.") };
      }
      if (row.attempts > 0) return { ok: false, title: t("PDF belum terkirim", "The PDF has not been sent yet"), text: t("Dicoba lagi dalam beberapa menit. Kalau perlu sekarang, unduh PDF-nya.", "It is tried again in a few minutes. If you need it now, download the PDF.") };
      return { ok: false, title: t("PDF menunggu dikirim", "The PDF is waiting to be sent"), text: t("WhatsApp sedang tidak tersambung. PDF dikirim begitu tersambung lagi, atau unduh PDF-nya sekarang.", "WhatsApp is not connected right now. The PDF goes out once it is connected again, or download it now.") };
    case "unknown":
      return { ok: false, title: t("Belum pasti terkirim", "Not certain that it was sent"), text: t("Cek WhatsApp Anda dulu. Kalau PDF-nya belum ada, coba lagi 10 menit lagi.", "Check your WhatsApp first. If the PDF is not there, try again in 10 minutes.") };
    case "logged":
      if ((row.lastError as OutboxNote | null) === "muted") return { ok: false, title: t("PDF belum dikirim", "The PDF has not been sent"), text: t(OFF) };
      return { ok: false, title: t("PDF belum dikirim", "The PDF has not been sent"), text: t("Pengiriman WhatsApp belum dinyalakan admin. Untuk sekarang, unduh PDF-nya.", "Admin has not turned on sending by WhatsApp yet. For now, download the PDF.") };
    case "obsolete":
      return { ok: false, title: t("PDF tidak dikirim", "The PDF was not sent"), text: t("Laporannya baru saja berubah. Muat ulang halaman ini.", "The report has just changed. Reload this page.") };
    default:
      return (row.lastError as OutboxNote | null) === "no_whatsapp"
        ? { ok: false, title: t("PDF tidak terkirim", "The PDF could not be sent"), text: t(`${number[0]?.toUpperCase()}${number.slice(1)} tidak ada di WhatsApp. Minta admin memperbaikinya.`, `${number[0]?.toUpperCase()}${number.slice(1)} is not on WhatsApp. Ask admin to correct it.`) }
        : { ok: false, title: t("PDF tidak terkirim", "The PDF could not be sent"), text: t("Coba lagi sebentar lagi, atau unduh PDF-nya.", "Try again in a moment, or download the PDF.") };
  }
}
