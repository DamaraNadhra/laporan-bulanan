import { both, plural, type Lang, type Translate } from "@/lib/language";
import { rangeLabel, type MonthRange } from "@/lib/report/range";
import { formatDateTime, monthLabel, SYDNEY, type Month } from "@/lib/time";

export const NOTICE_KINDS = [
  "submitted",
  "passed_on",
  "returned",
  "returned_ki",
  "approved",
  "approved_admin",
  "reopened",
  "own_report",
  "own_desa",
  "own_period",
  "own_desa_period",
  "remind_penerobos",
  "remind_ki_copy",
  "remind_ki_waiting",
  "remind_ki_deadline",
  "reset_code",
  "password_changed",
  "test",
] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];

/** Messages with a PDF attached. */
export const hasPdf = (kind: string) => kind === "approved" || kind.startsWith("own_");

/** Go out at any hour and while the system is locked, because someone is waiting for them or has to know at once. */
export const AT_ONCE = ["reset_code", "password_changed", "test"] satisfies NoticeKind[];
export const goesAtOnce = (kind: string) => (AT_ONCE as string[]).includes(kind);

/** Stands in the log where the message had its code. */
export const HIDDEN_CODE = "••••••";

const MAX_NOTE = 600;

/** What every message is about. Status and a link only, never figures: those are only in an attached PDF. */
export interface About {
  kelompok: string;
  month: Month;
  link: string;
}

const CLOSING = both("Pesan otomatis dari Laporan Bulanan. Tidak perlu dibalas.", "Automatic message from Laporan Bulanan. No need to reply.");

/** A message as it reads in WhatsApp, which shows the closing line in italics and hides its marks. Its last line also tells its language. */
export function asRead(body: string): { text: string; closing: string | null; lang: Lang } {
  const [marked, closing] = /\n\n_([^\n]+)_$/.exec(body) ?? [];
  const lang = closing === CLOSING.en ? "en" : "id";
  return marked && closing ? { text: body.slice(0, -marked.length), closing, lang } : { text: body, closing: null, lang };
}

const noted = (note: string) => (note.length > MAX_NOTE ? `${note.slice(0, MAX_NOTE).trimEnd()}...` : note);

/** Every message, in the language of whoever gets it: `messages(translate(person.language))`. What people wrote themselves stays as it is. */
export function messages(t: Translate) {
  /** Several short paragraphs. Dates are written out, so a message that had to wait is still right when it arrives. */
  const letter = (...parts: (string | null)[]) => ["Assalamualaikum.", ...parts.filter((p) => p !== null), `_${t(CLOSING)}_`].join("\n\n");
  const sydney = (at: Date) => `${formatDateTime(at, SYDNEY, t)} ${t("waktu Sydney", "Sydney time")}`;
  const deadlineLine = (deadline: Date) => t(`Batas kirim: ${sydney(deadline)}.`, `Deadline: ${sydney(deadline)}.`);
  /** `laporan Maret 2027 kelompok Satu` */
  const reportOf = ({ kelompok, month }: Pick<About, "kelompok" | "month">) => t(`laporan ${monthLabel(month)} kelompok ${kelompok}`, `the ${monthLabel(month, t)} report of kelompok ${kelompok}`);
  const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
  const check = (link: string) => t(`Periksa laporan:\n${link}`, `Check the report:\n${link}`);
  const see = (link: string) => t(`Lihat laporan:\n${link}`, `See the report:\n${link}`);

  return {
    submitted: (about: About) =>
      letter(capital(t(`${reportOf(about)} sudah dikirim dan menunggu persetujuan Anda.`, `${reportOf(about)} has been sent and is waiting for your approval.`)), check(about.link)),

    /** To the Wakil KI it was passed to. */
    passed_on: (about: About) =>
      letter(
        t(`Penerobos meneruskan ${reportOf(about)} ke Anda sebagai Wakil KI. Laporan ini menunggu persetujuan Anda.`, `The penerobos passed ${reportOf(about)} to you as Wakil KI. It is waiting for your approval.`),
        check(about.link),
      ),

    /** To the KI, when a Wakil KI sent it back. */
    returned_ki: (about: About, note: string) =>
      letter(
        t(`Wakil KI mengembalikan ${reportOf(about)} ke penerobos untuk diperbaiki.`, `The Wakil KI sent ${reportOf(about)} back to the penerobos to be fixed.`),
        t(`Catatan Wakil KI:\n${noted(note)}`, `Note from the Wakil KI:\n${noted(note)}`),
        t("Anda belum perlu melakukan apa pun. Anda dapat pesan lagi setelah laporannya dikirim.", "You do not need to do anything yet. You get another message once the report has been sent."),
        see(about.link),
      ),

    /** `by` is who did it: `KI` or `Wakil KI`. */
    returned: (about: About, note: string, by = "KI") =>
      letter(
        t(`${by} minta ${reportOf(about)} diperbaiki.`, `The ${by} asked for ${reportOf(about)} to be fixed.`),
        t(`Catatan ${by}:\n${noted(note)}`, `Note from the ${by}:\n${noted(note)}`),
        t(`Perbaiki, lalu kirim lagi:\n${about.link}`, `Fix it, then send it again:\n${about.link}`),
      ),

    /** With the PDF. */
    approved: (about: About, { replaces, by = "KI" }: { replaces: boolean; by?: string }) =>
      letter(
        capital(t(`${reportOf(about)} sudah disetujui ${by} dan masuk ke desa. PDF-nya terlampir.`, `${reportOf(about)} has been approved by the ${by} and is now with the desa. The PDF is attached.`)),
        replaces ? t("PDF ini menggantikan yang dikirim sebelumnya. Pakai yang ini, karena laporannya sudah diperbaiki.", "This PDF replaces the one sent before. Use this one, because the report has been corrected.") : null,
        see(about.link),
      ),

    /** Asks admin to look it over. The report does not wait for it: the KI's approval is final. `link` is the report on admin's side, where he can open it again. */
    approved_admin: (about: About, by = "KI") =>
      letter(
        capital(t(`${reportOf(about)} sudah disetujui ${by} dan masuk ke desa.`, `${reportOf(about)} has been approved by the ${by} and is now with the desa.`)),
        t(`Silakan diperiksa. Kalau ada yang salah, tekan "Buka lagi" di halaman ini:\n${about.link}`, `Please check it. If something is wrong, press "Reopen" on this page:\n${about.link}`),
      ),

    own_report: (about: About) => letter(t(`Ini PDF ${reportOf(about)} yang Anda minta.`, `Here is the PDF you asked for: ${reportOf(about)}.`), see(about.link)),

    /** `desa` is `Desa Timur`. */
    own_desa: ({ desa, month, link }: { desa: string; month: Month; link: string }) =>
      letter(
        t(
          `Ini PDF laporan ${desa} ${monthLabel(month)} yang Anda minta. Isinya laporan kelompok yang sudah disetujui saat pesan ini dikirim.`,
          `Here is the PDF you asked for: the ${monthLabel(month, t)} report of ${desa}. It has the kelompok reports that were approved when this message was sent.`,
        ),
        see(link),
      ),

    own_period: ({ kelompok, range, link }: { kelompok: string; range: MonthRange; link: string }) =>
      letter(
        t(
          `Ini PDF laporan ${rangeLabel(range)} kelompok ${kelompok} yang Anda minta. Isinya laporan bulanan yang sudah disetujui saat pesan ini dikirim.`,
          `Here is the PDF you asked for: the ${rangeLabel(range, t)} report of kelompok ${kelompok}. It has the monthly reports that were approved when this message was sent.`,
        ),
        see(link),
      ),

    own_desa_period: ({ desa, range, link }: { desa: string; range: MonthRange; link: string }) =>
      letter(
        t(
          `Ini PDF laporan ${desa} ${rangeLabel(range)} yang Anda minta. Isinya laporan kelompok yang sudah disetujui saat pesan ini dikirim.`,
          `Here is the PDF you asked for: the ${rangeLabel(range, t)} report of ${desa}. It has the kelompok reports that were approved when this message was sent.`,
        ),
        see(link),
      ),

    reopened: (about: About, note: string | null) =>
      letter(
        t(`Admin membuka lagi ${reportOf(about)}. Laporan perlu diperiksa dan dikirim lagi ke KI.`, `Admin reopened ${reportOf(about)}. It has to be checked and sent to the KI again.`),
        note && t(`Catatan admin:\n${noted(note)}`, `Note from admin:\n${noted(note)}`),
        t(`Buka laporan:\n${about.link}`, `Open the report:\n${about.link}`),
      ),

    remind_penerobos: (about: About, deadline: Date) =>
      letter(
        t(`Pengingat: ${reportOf(about)} belum dikirim ke KI.`, `Reminder: ${reportOf(about)} has not been sent to the KI yet.`),
        deadlineLine(deadline),
        t(`Isi laporan:\n${about.link}`, `Fill in the report:\n${about.link}`),
      ),

    /** The KI only has to know. The first line says so, because on a phone that is all people see before opening it. */
    remind_ki_copy: (about: About, deadline: Date) =>
      letter(
        t("Tembusan untuk KI. Pengingat ini ditujukan ke penerobos.", "Copy for the KI. This reminder is for the penerobos."),
        capital(t(`${reportOf(about)} masih di penerobos dan belum dikirim ke Anda.`, `${reportOf(about)} is still with the penerobos and has not been sent to you yet.`)),
        deadlineLine(deadline),
        t("Anda belum perlu menyetujui apa pun. Anda dapat pesan lagi setelah laporannya dikirim.", "You do not need to approve anything yet. You get another message once the report has been sent."),
        see(about.link),
      ),

    remind_ki_waiting: (about: About) => letter(t(`Pengingat: ${reportOf(about)} masih menunggu persetujuan Anda.`, `Reminder: ${reportOf(about)} is still waiting for your approval.`), check(about.link)),

    remind_ki_deadline: (about: About, deadline: Date) =>
      letter(t(`Pengingat: ${reportOf(about)} masih menunggu persetujuan Anda.`, `Reminder: ${reportOf(about)} is still waiting for your approval.`), deadlineLine(deadline), check(about.link)),

    /** `code` with the marks for bold around it. It comes first, so it can be read without opening the message. */
    reset_code: (code: string, minutes: number) =>
      letter(
        t(`${code} adalah kode untuk membuat kata sandi baru di Laporan Bulanan.`, `${code} is your code to make a new password in Laporan Bulanan.`),
        t(
          `Berlaku ${minutes} menit dan hanya sekali pakai. Jangan berikan kode ini kepada siapa pun, juga tidak kepada admin.`,
          `It works for ${plural(minutes, "minute")} and only once. Do not give this code to anyone, not even admin.`,
        ),
        t("Tidak meminta kode? Abaikan pesan ini. Kata sandi Anda tidak berubah.", "Did you not ask for a code? Ignore this message. Your password has not changed."),
      ),

    password_changed: (username: string, at: Date) =>
      letter(
        t(
          `Kata sandi akun ${username} di Laporan Bulanan sudah diganti dengan kode WhatsApp pada ${sydney(at)}.`,
          `The password of the account ${username} in Laporan Bulanan was changed with a WhatsApp code on ${sydney(at)}.`,
        ),
        t("Kalau bukan Anda yang menggantinya, segera beri tahu admin.", "If it was not you, tell admin straight away."),
      ),

    test: () => letter(t("Ini pesan uji. Kalau pesan ini sampai, WhatsApp Laporan Bulanan sudah tersambung.", "This is a test message. If it arrives, WhatsApp for Laporan Bulanan is connected.")),
  };
}
