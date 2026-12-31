import { formatDateTime, SYDNEY } from "@/lib/time";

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
  /** `Desember 2026` */
  month: string;
  link: string;
}

/** Several short paragraphs. Dates are written out, so a message that had to wait is still right when it arrives. */
const letter = (...parts: (string | null)[]) =>
  ["Assalamualaikum.", ...parts.filter((p) => p !== null), "_Pesan otomatis dari Laporan Bulanan. Tidak perlu dibalas._"].join("\n\n");

/** A message as it reads in WhatsApp, which shows the closing line in italics and hides its marks. */
export function asRead(body: string): { text: string; closing: string | null } {
  const [marked, closing] = /\n\n_([^\n]+)_$/.exec(body) ?? [];
  return marked && closing ? { text: body.slice(0, -marked.length), closing } : { text: body, closing: null };
}

const noted = (note: string) => (note.length > MAX_NOTE ? `${note.slice(0, MAX_NOTE).trimEnd()}...` : note);
const deadlineLine = (deadline: Date) => `Batas kirim: ${formatDateTime(deadline, SYDNEY)} waktu Sydney.`;

export const messages = {
  submitted: ({ kelompok, month, link }: About) =>
    letter(`Laporan ${month} kelompok ${kelompok} sudah dikirim dan menunggu persetujuan Anda.`, `Periksa laporan:\n${link}`),

  /** To the Wakil KI it was passed to. */
  passed_on: ({ kelompok, month, link }: About) =>
    letter(`Penerobos meneruskan laporan ${month} kelompok ${kelompok} ke Anda sebagai Wakil KI. Laporan ini menunggu persetujuan Anda.`, `Periksa laporan:\n${link}`),

  /** To the KI, when a Wakil KI sent it back. */
  returned_ki: ({ kelompok, month, link }: About, note: string) =>
    letter(
      `Wakil KI mengembalikan laporan ${month} kelompok ${kelompok} ke penerobos untuk diperbaiki.`,
      `Catatan Wakil KI:\n${noted(note)}`,
      "Anda belum perlu melakukan apa pun. Anda dapat pesan lagi setelah laporannya dikirim.",
      `Lihat laporan:\n${link}`,
    ),

  /** `by` is who did it: `KI` or `Wakil KI`. */
  returned: ({ kelompok, month, link }: About, note: string, by = "KI") =>
    letter(`${by} minta laporan ${month} kelompok ${kelompok} diperbaiki.`, `Catatan ${by}:\n${noted(note)}`, `Perbaiki, lalu kirim lagi:\n${link}`),

  /** With the PDF. */
  approved: ({ kelompok, month, link }: About, { replaces, by = "KI" }: { replaces: boolean; by?: string }) =>
    letter(
      `Laporan ${month} kelompok ${kelompok} sudah disetujui ${by} dan masuk ke desa. PDF-nya terlampir.`,
      replaces ? "PDF ini menggantikan yang dikirim sebelumnya. Pakai yang ini, karena laporannya sudah diperbaiki." : null,
      `Lihat laporan:\n${link}`,
    ),

  /** Asks admin to look it over. The report does not wait for it: the KI's approval is final. `link` is the report on admin's side, where he can open it again. */
  approved_admin: ({ kelompok, month, link }: About, by = "KI") =>
    letter(
      `Laporan ${month} kelompok ${kelompok} sudah disetujui ${by} dan masuk ke desa.`,
      `Silakan diperiksa. Kalau ada yang salah, tekan "Buka lagi" di halaman ini:\n${link}`,
    ),

  own_report: ({ kelompok, month, link }: About) =>
    letter(`Ini PDF laporan ${month} kelompok ${kelompok} yang Anda minta.`, `Lihat laporan:\n${link}`),

  /** `desa` is `Desa Timur`. */
  own_desa: ({ desa, month, link }: { desa: string; month: string; link: string }) =>
    letter(
      `Ini PDF laporan ${desa} ${month} yang Anda minta. Isinya laporan kelompok yang sudah disetujui saat pesan ini dikirim.`,
      `Lihat laporan:\n${link}`,
    ),

  /** `period` is `Januari–Maret 2027`. */
  own_period: ({ kelompok, period, link }: { kelompok: string; period: string; link: string }) =>
    letter(
      `Ini PDF laporan ${period} kelompok ${kelompok} yang Anda minta. Isinya laporan bulanan yang sudah disetujui saat pesan ini dikirim.`,
      `Lihat laporan:\n${link}`,
    ),

  own_desa_period: ({ desa, period, link }: { desa: string; period: string; link: string }) =>
    letter(
      `Ini PDF laporan ${desa} ${period} yang Anda minta. Isinya laporan kelompok yang sudah disetujui saat pesan ini dikirim.`,
      `Lihat laporan:\n${link}`,
    ),

  reopened: ({ kelompok, month, link }: About, note: string | null) =>
    letter(
      `Admin membuka lagi laporan ${month} kelompok ${kelompok}. Laporan perlu diperiksa dan dikirim lagi ke KI.`,
      note && `Catatan admin:\n${noted(note)}`,
      `Buka laporan:\n${link}`,
    ),

  remind_penerobos: ({ kelompok, month, link }: About, deadline: Date) =>
    letter(`Pengingat: laporan ${month} kelompok ${kelompok} belum dikirim ke KI.`, deadlineLine(deadline), `Isi laporan:\n${link}`),

  /** The KI only has to know. The first line says so, because on a phone that is all people see before opening it. */
  remind_ki_copy: ({ kelompok, month, link }: About, deadline: Date) =>
    letter(
      "Tembusan untuk KI. Pengingat ini ditujukan ke penerobos.",
      `Laporan ${month} kelompok ${kelompok} masih di penerobos dan belum dikirim ke Anda.`,
      deadlineLine(deadline),
      "Anda belum perlu menyetujui apa pun. Anda dapat pesan lagi setelah laporannya dikirim.",
      `Lihat laporan:\n${link}`,
    ),

  remind_ki_waiting: ({ kelompok, month, link }: About) =>
    letter(`Pengingat: laporan ${month} kelompok ${kelompok} masih menunggu persetujuan Anda.`, `Periksa laporan:\n${link}`),

  remind_ki_deadline: ({ kelompok, month, link }: About, deadline: Date) =>
    letter(
      `Pengingat: laporan ${month} kelompok ${kelompok} masih menunggu persetujuan Anda.`,
      deadlineLine(deadline),
      `Periksa laporan:\n${link}`,
    ),

  /** `code` with the marks for bold around it. It comes first, so it can be read without opening the message. */
  reset_code: (code: string, minutes: number) =>
    letter(
      `${code} adalah kode untuk membuat kata sandi baru di Laporan Bulanan.`,
      `Berlaku ${minutes} menit dan hanya sekali pakai. Jangan berikan kode ini kepada siapa pun, juga tidak kepada admin.`,
      "Tidak meminta kode? Abaikan pesan ini. Kata sandi Anda tidak berubah.",
    ),

  password_changed: (username: string, at: Date) =>
    letter(
      `Kata sandi akun ${username} di Laporan Bulanan sudah diganti dengan kode WhatsApp pada ${formatDateTime(at, SYDNEY)} waktu Sydney.`,
      "Kalau bukan Anda yang menggantinya, segera beri tahu admin.",
    ),

  test: () => letter("Ini pesan uji. Kalau pesan ini sampai, WhatsApp Laporan Bulanan sudah tersambung."),
};
