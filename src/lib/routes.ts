/** Links between pages, so a route can move without hunting for strings. */
export const routes = {
  home: "/",
  login: "/masuk",
  password: "/ganti-sandi",
  /** `month` is a key such as `2026-12`. */
  report: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}`,
  notulen: "/notulen",
  notulenUpload: "/notulen/unggah",
  notulenFile: (id: number, download = false) => `/notulen/${id}/berkas${download ? "?unduh=1" : ""}`,
  admin: {
    accounts: "/admin/akun",
    newAccount: "/admin/akun/baru",
    manyAccounts: "/admin/akun/banyak",
    account: (id: number) => `/admin/akun/${id}`,
    kelompok: "/admin/kelompok",
    newKelompok: "/admin/kelompok/baru",
    oneKelompok: (slug: string) => `/admin/kelompok/${slug}`,
    months: "/admin/bulan",
    month: (month: string) => `/admin/bulan/${month}`,
    report: (kelompokSlug: string, month: string) => `/admin/bulan/${month}/${kelompokSlug}`,
    history: "/admin/riwayat",
    settings: "/admin/pengaturan",
  },
};
