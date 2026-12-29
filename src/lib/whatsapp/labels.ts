import type { TagTone } from "@/components/ui/tag";
import type { OutboxNote } from "./dispatch";
import type { LogFilter, MessageState } from "./log";
import type { NoticeKind } from "./messages";

export const KIND_LABEL: Record<NoticeKind, string> = {
  submitted: "Laporan menunggu KI",
  returned: "Laporan dikembalikan",
  approved: "Laporan disetujui, dengan PDF",
  reopened: "Laporan dibuka lagi",
  own_report: "PDF laporan, diminta sendiri",
  own_desa: "PDF desa, diminta sendiri",
  own_period: "PDF beberapa bulan, diminta sendiri",
  own_desa_period: "PDF desa beberapa bulan, diminta sendiri",
  remind_penerobos: "Pengingat kirim laporan",
  remind_ki_copy: "Tembusan pengingat untuk KI",
  remind_ki_waiting: "Pengingat KI, sudah 24 jam",
  remind_ki_deadline: "Pengingat KI, hari terakhir",
  reset_code: "Kode untuk kata sandi baru",
  password_changed: "Kabar kata sandi diganti",
  test: "Pesan uji",
};

export const MESSAGE_STATE: Record<MessageState, { label: string; tone: TagTone }> = {
  waiting: { label: "Menunggu", tone: "tunggu" },
  sending: { label: "Sedang dikirim", tone: "tunggu" },
  sent: { label: "Terkirim", tone: "ok" },
  failed: { label: "Gagal", tone: "belum" },
  unknown: { label: "Tidak pasti", tone: "cek" },
  logged: { label: "Dicatat saja", tone: "tunggu" },
  obsolete: { label: "Tidak jadi", tone: "tunggu" },
  resent: { label: "Dikirim ulang", tone: "tunggu" },
};

/** Why, and what to do about it. */
export const NOTE_TEXT: Record<OutboxNote, string> = {
  obsolete: "Laporan, akun, atau kodenya sudah berubah sebelum pesan ini sempat dikirim.",
  expired: "Kodenya tidak sempat dikirim selama masih berlaku, jadi dibatalkan. Orangnya bisa meminta kode baru.",
  no_pdf: "PDF-nya tidak bisa dibuat.",
  not_connected: "WhatsApp tidak tersambung selama sehari.",
  no_whatsapp: "Nomor ini tidak terdaftar di WhatsApp. Perbaiki nomor di akunnya.",
  refused: "WhatsApp menolak pesan ini.",
  unreachable: "Server WhatsApp tidak menjawab.",
  no_answer: "WhatsApp tidak memberi jawaban, jadi pesan ini mungkin sudah sampai. Cek dulu di HP yang tersambung.",
};

export const FILTER_LABEL: Record<LogFilter, string> = {
  semua: "Semua",
  menunggu: "Menunggu",
  terkirim: "Terkirim",
  bermasalah: "Bermasalah",
  dicatat: "Dicatat saja",
};
