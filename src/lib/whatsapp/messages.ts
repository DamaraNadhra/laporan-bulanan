import { formatDateTime, formatTime, SYDNEY } from "@/lib/time";

export const NOTICE_KINDS = [
  "submitted",
  "returned",
  "approved",
  "reopened",
  "own_report",
  "own_desa",
  "own_period",
  "own_desa_period",
  "remind_penerobos",
  "remind_ki_copy",
  "remind_ki_waiting",
  "remind_ki_deadline",
  "test",
] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];

/** Messages with a PDF attached. */
export const hasPdf = (kind: string) => kind === "approved" || kind.startsWith("own_");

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

const noted = (note: string) => (note.length > MAX_NOTE ? `${note.slice(0, MAX_NOTE).trimEnd()}...` : note);
const deadlineLine = (deadline: Date) => `Batas kirim: ${formatDateTime(deadline, SYDNEY)} waktu Sydney.`;

export const messages = {
  submitted: ({ kelompok, month, link }: About) =>
    letter(`Laporan ${month} kelompok ${kelompok} sudah dikirim dan menunggu persetujuan Anda.`, `Periksa laporan:\n${link}`),

  returned: ({ kelompok, month, link }: About, note: string) =>
    letter(`KI minta laporan ${month} kelompok ${kelompok} diperbaiki.`, `Catatan KI:\n${noted(note)}`, `Perbaiki, lalu kirim lagi:\n${link}`),

  /** With the PDF. `fixUntil` is left out when the message arrives after the time to fix typos has passed. */
  approved: (
    { kelompok, month, link }: About,
    { to, replaces, fixUntil, timeZone }: { to: "penerobos" | "ki"; replaces: boolean; fixUntil: Date | null; timeZone: string },
  ) =>
    letter(
      `Laporan ${month} kelompok ${kelompok} sudah disetujui KI dan masuk ke desa. PDF-nya terlampir.`,
      replaces ? "PDF ini menggantikan yang dikirim sebelumnya. Pakai yang ini, karena laporannya sudah diperbaiki." : null,
      fixUntil &&
        `Kalau ada salah ketik, ${to === "ki" ? "penerobos masih bisa memperbaikinya" : "masih bisa diperbaiki"} sampai pukul ${formatTime(fixUntil, timeZone)} waktu setempat.`,
      `Lihat laporan:\n${link}`,
    ),

  own_report: ({ kelompok, month, link }: About) =>
    letter(`Ini PDF laporan ${month} kelompok ${kelompok} yang Anda minta.`, `Lihat laporan:\n${link}`),

  /** `desa` is `Desa Timur`. */
  own_desa: ({ desa, month, link }: { desa: string; month: string; link: string }) =>
    letter(
      `Ini PDF laporan ${desa} ${month} yang Anda minta. Isinya laporan kelompok yang sudah disetujui KI saat pesan ini dikirim.`,
      `Lihat laporan:\n${link}`,
    ),

  /** `period` is `Januari–Maret 2027`. */
  own_period: ({ kelompok, period, link }: { kelompok: string; period: string; link: string }) =>
    letter(
      `Ini PDF laporan ${period} kelompok ${kelompok} yang Anda minta. Isinya laporan bulanan yang sudah disetujui KI saat pesan ini dikirim.`,
      `Lihat laporan:\n${link}`,
    ),

  own_desa_period: ({ desa, period, link }: { desa: string; period: string; link: string }) =>
    letter(
      `Ini PDF laporan ${desa} ${period} yang Anda minta. Isinya laporan kelompok yang sudah disetujui KI saat pesan ini dikirim.`,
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

  test: () => letter("Ini pesan uji. Kalau pesan ini sampai, WhatsApp Laporan Bulanan sudah tersambung."),
};
