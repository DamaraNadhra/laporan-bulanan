import type { NotulenType, UserLevel, UserRole } from "@/lib/db/schema";
import { both, indonesian, onlyIndonesian, type Text, type Translate } from "@/lib/language";
import type { ItemKey } from "@/lib/report/types";
import type { RefusedReason, ReportState } from "@/lib/report/state";

export const ITEM_LABEL: Record<ItemKey, Text> = {
  absensi: both("Absensi", "Attendance"),
  infaq: both("Infaq", "Infaq"),
  sensus: both("Sensus", "Census"),
  pembangunan: both("Update pembangunan", "Building update"),
  kendala: both("Kendala", "Problems"),
  usulan: both("Usulan / pertanyaan", "Suggestions / questions"),
  lainnya: both("Laporan lainnya", "Other matters"),
};

/** A bullet item that is finished without points. */
export const NO_POINTS = both("Belum ada", "None yet");

/** What is still to be typed, shown under an unfinished item. */
export const ITEM_HINT: Record<ItemKey, Text> = {
  absensi: both("1 angka dan 4 persentase", "1 number and 4 percentages"),
  infaq: both("1 angka dan 1 persentase", "1 number and 1 percentage"),
  sensus: both("4 angka", "4 numbers"),
  pembangunan: both("Paling banyak 5 poin", "At most 5 points"),
  kendala: both("Paling banyak 5 poin", "At most 5 points"),
  usulan: both("Paling banyak 5 poin", "At most 5 points"),
  lainnya: both("Untuk pertanyaan dari daerah atau pusat. Boleh dikosongkan.", "For questions from the daerah or the central office. May be left empty."),
};

export const STATE_LABEL: Record<ReportState, Text> = {
  upcoming: both("Belum dibuka", "Not open yet"),
  draft: both("Sedang diisi", "Being filled in"),
  returned: both("Dikembalikan", "Sent back"),
  reopened: both("Dibuka lagi oleh admin", "Reopened by admin"),
  submitted: both("Menunggu persetujuan KI", "Waiting for the KI’s approval"),
  approved: both("Disetujui, terkunci", "Approved, locked"),
  closed: both("Ditutup, tidak dikirim", "Closed, never sent"),
};

/** In place of `STATE_LABEL.submitted` once a penerobos has passed the report on. */
export const WITH_WAKIL = both("Menunggu persetujuan Wakil KI", "Waiting for the Wakil KI’s approval");

/** How a report stands, and whose approval it waits for. */
export const stateLabel = (r: { state: ReportState; passedTo: number | null }) => (r.state === "submitted" && r.passedTo !== null ? WITH_WAKIL : STATE_LABEL[r.state]);

/** After the kelompok of a point the desa added to an approved report. */
export const ADDED_BY_DESA = onlyIndonesian("tambahan desa");

/** Above the pages of a report, for someone who uses the app in English. */
export const ALWAYS_INDONESIAN = both("Laporan selalu berbahasa Indonesia.", "The report itself and its PDF are always in Indonesian, because the KI signs it and the desa reads it.");

/** On every page of a report the KI has not approved. */
export const DRAFT_MARK = onlyIndonesian("DRAF - belum disetujui KI");

/** What each number in the form is called. */
export const FIGURE_LABEL = {
  totalJamaah: both("Total jamaah", "Total members"),
  hadirPct: both("Hadir", "Present"),
  terlambatPct: both("Terlambat", "Late"),
  izinPct: both("Izin", "Excused"),
  tanpaKeteranganPct: both("Tanpa keterangan", "No reason given"),
  wajibInfaq: both("Total jamaah yang wajib infaq", "Members who must give infaq"),
  infaqPct: both("Infaq", "Infaq"),
  dewasaLaki: both("Dewasa laki-laki", "Adult men"),
  dewasaWanita: both("Dewasa wanita", "Adult women"),
  generus: both("Generus/muda-mudi", "Youth"),
  balita: both("Balita", "Under fives"),
} as const;

export const ROLE_LABEL: Record<UserRole, Text> = {
  penerobos: both("Penerobos", "Penerobos"),
  ki: both("KI", "KI"),
  wakil_ki: both("Wakil KI", "Wakil KI"),
  ku: both("KU", "KU"),
  pku: both("PKU", "PKU"),
  pengurus: both("Pengurus", "Pengurus"),
};

/** `Penerobos Sydney 1`, `KU Desa Timur`, `Admin`. `place` is the name of the kelompok or desa. */
export function roleLabel(user: { level: UserLevel; role: UserRole | null }, place?: string | null, t: Translate = indonesian) {
  if (user.level === "admin" || !user.role) return "Admin";
  return `${t(ROLE_LABEL[user.role])} ${place ?? (user.level === "desa" ? "desa" : "")}`.trim();
}

export const REFUSED_TEXT: Record<RefusedReason, Text> = {
  upcoming: both("Bulan ini belum bisa diisi.", "This month cannot be filled in yet."),
  closed: both("Bulan ini sudah ditutup. Minta admin membukanya lagi.", "This month is closed. Ask admin to open it again."),
  incomplete: both("Laporan belum lengkap. Isi semua bagian dulu.", "The report is not complete. Fill in every part first."),
  not_editable: both("Laporan sedang tidak bisa diubah.", "The report cannot be changed right now."),
  not_submitted: both("Laporan ini tidak sedang menunggu persetujuan.", "This report is not waiting for approval."),
  not_pullable: both("Laporan ini sudah tidak menunggu KI. Kalau sudah disetujui, hanya admin yang bisa membukanya lagi.", "This report is no longer waiting for the KI. Once it is approved, only admin can open it again."),
  no_wakil: both("Tidak ada Wakil KI berikutnya di kelompok ini.", "There is no next Wakil KI in this kelompok."),
  other_wakil: both("Urutannya sudah berubah sejak Anda membuka halaman ini. Lihat dulu laporan ini sedang di siapa.", "The order has changed since you opened this page. First look at who has the report now."),
  not_locked: both("Laporan ini tidak terkunci.", "This report is not locked."),
  changed: both("Laporan berubah sejak Anda membukanya. Periksa lagi isinya, lalu ulangi.", "The report has changed since you opened it. Check it again, then try once more."),
  note_required: both("Tulis dulu apa yang perlu diperbaiki.", "First write what needs fixing."),
  signature_required: both("Tanda tangani dulu laporannya. Titik saja belum cukup.", "Sign the report first. A dot is not enough."),
};

export const NOTULEN_LABEL: Record<NotulenType, Text> = {
  pleno_desa_kelompok: both("Pleno desa-kelompok", "Desa-kelompok plenary"),
  "4s_desa": both("Musyawarah 4S desa", "Desa 4S musyawarah"),
  pleno_daerah_desa: both("Pleno daerah-desa", "Daerah-desa plenary"),
};
