import type { NotulenType, UserLevel, UserRole } from "@/lib/db/schema";
import type { ItemKey } from "@/lib/report/types";
import type { RefusedReason, ReportState } from "@/lib/report/state";

export const ITEM_LABEL: Record<ItemKey, string> = {
  absensi: "Absensi",
  infaq: "Infaq",
  sensus: "Sensus",
  pembangunan: "Update pembangunan",
  kendala: "Kendala",
  usulan: "Usulan / pertanyaan",
  lainnya: "Laporan lainnya",
};

/** A bullet item that is finished without points. */
export const NO_POINTS = "Belum ada";

/** What is still to be typed, shown under an unfinished item. */
export const ITEM_HINT: Record<ItemKey, string> = {
  absensi: "1 angka dan 4 persentase",
  infaq: "1 angka dan 1 persentase",
  sensus: "4 angka",
  pembangunan: "Paling banyak 5 poin",
  kendala: "Paling banyak 5 poin",
  usulan: "Paling banyak 5 poin",
  lainnya: "Untuk pertanyaan dari daerah atau pusat. Boleh dikosongkan.",
};

export const STATE_LABEL: Record<ReportState, string> = {
  upcoming: "Belum dibuka",
  draft: "Sedang diisi",
  returned: "Dikembalikan KI",
  reopened: "Dibuka lagi oleh admin",
  submitted: "Menunggu persetujuan KI",
  approved: "Disetujui, terkunci",
  closed: "Ditutup, tidak dikirim",
};

/** On every page of a report the KI has not approved. */
export const DRAFT_MARK = "DRAF - belum disetujui KI";

/** What each number in the form is called. */
export const FIGURE_LABEL = {
  totalJamaah: "Total jamaah",
  hadirPct: "Hadir",
  terlambatPct: "Terlambat",
  izinPct: "Izin",
  tanpaKeteranganPct: "Tanpa keterangan",
  wajibInfaq: "Total jamaah yang wajib infaq",
  infaqPct: "Infaq",
  dewasaLaki: "Dewasa laki-laki",
  dewasaWanita: "Dewasa wanita",
  generus: "Generus/muda-mudi",
  balita: "Balita",
} as const;

export const ROLE_LABEL: Record<UserRole, string> = {
  penerobos: "Penerobos",
  ki: "KI",
  ku: "KU",
  pengurus: "Pengurus",
};

/** `Penerobos Sydney 1`, `KU Desa Timur`, `Admin`. `place` is the name of the kelompok or desa. */
export function roleLabel(user: { level: UserLevel; role: UserRole | null }, place?: string | null) {
  if (user.level === "admin" || !user.role) return "Admin";
  return `${ROLE_LABEL[user.role]} ${place ?? (user.level === "desa" ? "desa" : "")}`.trim();
}

export const REFUSED_TEXT: Record<RefusedReason, string> = {
  upcoming: "Bulan ini belum bisa diisi.",
  closed: "Bulan ini sudah ditutup. Minta admin membukanya lagi.",
  incomplete: "Laporan belum lengkap. Isi semua bagian dulu.",
  not_editable: "Laporan sedang tidak bisa diubah.",
  not_submitted: "Laporan ini tidak sedang menunggu persetujuan.",
  not_pullable: "Laporan ini sudah tidak menunggu KI. Kalau sudah disetujui, hanya admin yang bisa membukanya lagi.",
  not_locked: "Laporan ini tidak terkunci.",
  changed: "Laporan berubah sejak Anda membukanya. Periksa lagi isinya, lalu ulangi.",
  note_required: "Tulis dulu apa yang perlu diperbaiki.",
  signature_required: "Tanda tangani dulu laporannya. Titik saja belum cukup.",
};

export const NOTULEN_LABEL: Record<NotulenType, string> = {
  pleno_desa_kelompok: "Pleno desa-kelompok",
  "4s_desa": "Musyawarah 4S desa",
  pleno_daerah_desa: "Pleno daerah-desa",
};
