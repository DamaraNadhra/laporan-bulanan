import { both, type Text } from "@/lib/language";
import type { TagTone } from "@/components/ui/tag";
import type { OutboxNote } from "./dispatch";
import type { LogFilter, MessageState } from "./log";
import type { NoticeKind } from "./messages";
import type { SwitchName } from "./switches";

export const KIND_LABEL: Record<NoticeKind, Text> = {
  submitted: both("Laporan menunggu KI", "Report waiting for the KI"),
  passed_on: both("Laporan diteruskan ke Wakil KI", "Report passed to a Wakil KI"),
  returned: both("Laporan dikembalikan", "Report sent back"),
  returned_ki: both("Laporan dikembalikan Wakil KI, untuk KI", "Report sent back by a Wakil KI, for the KI"),
  approved: both("Laporan disetujui, dengan PDF", "Report approved, with PDF"),
  approved_admin: both("Laporan disetujui, untuk diperiksa admin", "Report approved, for admin to check"),
  reopened: both("Laporan dibuka lagi", "Report reopened"),
  own_report: both("PDF laporan, diminta sendiri", "Report PDF, asked for"),
  own_desa: both("PDF desa, diminta sendiri", "Desa PDF, asked for"),
  own_period: both("PDF beberapa bulan, diminta sendiri", "PDF over several months, asked for"),
  own_desa_period: both("PDF desa beberapa bulan, diminta sendiri", "Desa PDF over several months, asked for"),
  remind_penerobos: both("Pengingat kirim laporan", "Reminder to send the report"),
  remind_ki_copy: both("Tembusan pengingat untuk KI", "Copy of the reminder for the KI"),
  remind_ki_waiting: both("Pengingat KI, sudah 24 jam", "KI reminder, after 24 hours"),
  remind_ki_deadline: both("Pengingat KI, hari terakhir", "KI reminder, last day"),
  reset_code: both("Kode untuk kata sandi baru", "Code for a new password"),
  password_changed: both("Kabar kata sandi diganti", "Notice that a password was changed"),
  test: both("Pesan uji", "Test message"),
};

/** What each switch is called, on admin's page and in the history. The history keeps the Indonesian, so do not change that of an existing one. */
export const SWITCH_LABEL: Record<SwitchName, Text> = {
  submitted: both("Laporan menunggu disetujui", "Report waiting for approval"),
  remind_ki_waiting: both("Belum diperiksa sehari", "Not checked for a day"),
  remind_ki_deadline: both("Belum diperiksa, hari terakhir", "Not checked, last day"),
  passed_on: both("Laporan diteruskan ke Wakil KI", "Report passed to a Wakil KI"),
  returned: both("Laporan dikembalikan", "Report sent back"),
  returned_ki: both("Laporan dikembalikan Wakil KI, untuk KI", "Report sent back by a Wakil KI, for the KI"),
  approved_penerobos: both("Laporan disetujui, untuk penerobos", "Report approved, for the penerobos"),
  approved_ki: both("Laporan disetujui, untuk KI", "Report approved, for the KI"),
  approved_admin: both("Laporan disetujui, untuk admin", "Report approved, for admin"),
  reopened: both("Laporan dibuka lagi", "Report reopened"),
  remind_penerobos: both("Pengingat kirim laporan", "Reminder to send the report"),
  remind_ki_copy: both("Tembusan pengingat", "Copy of the reminder"),
  own_pdf: both("PDF ke WhatsApp sendiri", "PDF to one's own WhatsApp"),
};

export const MESSAGE_STATE: Record<MessageState, { label: Text; tone: TagTone }> = {
  waiting: { label: both("Menunggu", "Waiting"), tone: "tunggu" },
  sending: { label: both("Sedang dikirim", "Being sent"), tone: "tunggu" },
  sent: { label: both("Terkirim", "Sent"), tone: "ok" },
  failed: { label: both("Gagal", "Failed"), tone: "belum" },
  unknown: { label: both("Tidak pasti", "Not certain"), tone: "cek" },
  logged: { label: both("Dicatat saja", "Recorded only"), tone: "tunggu" },
  obsolete: { label: both("Tidak jadi", "Dropped"), tone: "tunggu" },
  resent: { label: both("Dikirim ulang", "Sent again"), tone: "tunggu" },
};

/** Why, and what to do about it. */
export const NOTE_TEXT: Record<OutboxNote, Text> = {
  muted: both("Admin mematikan jenis pesan ini di Notifikasi.", "Admin has turned off this kind of message under Notifications."),
  not_wanted: both("Yang menekan tombolnya memilih untuk tidak memberi tahu.", "Whoever pressed the button chose not to tell them."),
  obsolete: both("Laporan, akun, atau kodenya sudah berubah sebelum pesan ini sempat dikirim.", "The report, the account or the code changed before this message could go out."),
  expired: both("Kodenya tidak sempat dikirim selama masih berlaku, jadi dibatalkan. Orangnya bisa meminta kode baru.", "The code could not be sent while it was still valid, so it was cancelled. The person can ask for a new one."),
  no_pdf: both("PDF-nya tidak bisa dibuat.", "The PDF could not be made."),
  not_connected: both("WhatsApp tidak tersambung selama sehari.", "WhatsApp was not connected for a day."),
  no_whatsapp: both("Nomor ini tidak terdaftar di WhatsApp. Perbaiki nomor di akunnya.", "This number is not on WhatsApp. Correct the number in the account."),
  refused: both("WhatsApp menolak pesan ini.", "WhatsApp refused this message."),
  unreachable: both("Server WhatsApp tidak menjawab.", "The WhatsApp server does not answer."),
  no_answer: both("WhatsApp tidak memberi jawaban, jadi pesan ini mungkin sudah sampai. Cek dulu di HP yang tersambung.", "WhatsApp gave no answer, so this message may have arrived. Check on the connected phone first."),
};

export const FILTER_LABEL: Record<LogFilter, Text> = {
  all: both("Semua", "All"),
  waiting: both("Menunggu", "Waiting"),
  sent: both("Terkirim", "Sent"),
  problems: both("Bermasalah", "Problems"),
  logged: both("Dicatat saja", "Recorded only"),
};
