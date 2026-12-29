/** `desa` is a slug, for admin, who can open every desa. A desa account always gets its own. */
export const ofDesa = (path: string, desa?: string) => (desa ? `${path}?desa=${desa}` : path);

/** Links between pages, so a route can move without hunting for strings. */
export const routes = {
  home: "/",
  login: "/masuk",
  forgotPassword: "/masuk/lupa-sandi",
  password: "/ganti-sandi",
  /** `month` is a key such as `2026-12`. */
  report: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}`,
  /** The one-page report, and the same page as a PDF. */
  sheet: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}/lembar`,
  sheetPdf: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}/lembar/pdf`,
  /** Choosing a report over several months. */
  periods: (kelompokSlug: string) => `/laporan/${kelompokSlug}/periode`,
  /** `range` is a key from lib/report/range.ts, such as `2027-01_2027-03`. */
  period: (kelompokSlug: string, range: string) => `/laporan/${kelompokSlug}/periode/${range}`,
  periodPdf: (kelompokSlug: string, range: string) => `/laporan/${kelompokSlug}/periode/${range}/pdf`,
  desaPeriods: (desa?: string) => ofDesa("/desa/periode", desa),
  desaPeriod: (range: string, desa?: string) => ofDesa(`/desa/periode/${range}`, desa),
  desaPeriodPdf: (range: string, desa?: string) => ofDesa(`/desa/periode/${range}/pdf`, desa),
  desaStatus: (month: string, desa?: string) => ofDesa(`/desa/${month}`, desa),
  desaReport: (month: string, desa?: string) => ofDesa(`/desa/${month}/laporan`, desa),
  desaReportPdf: (month: string, desa?: string) => ofDesa(`/desa/${month}/laporan/pdf`, desa),
  /** The same month with a page for every item. */
  desaItems: (month: string, desa?: string) => ofDesa(`/desa/${month}/laporan/per-bagian`, desa),
  desaItemsPdf: (month: string, desa?: string) => ofDesa(`/desa/${month}/laporan/per-bagian/pdf`, desa),
  /** The form. Add `stepQuery()` to open one item. */
  fill: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}/isi`,
  /** Where the form sends each change. */
  save: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}/simpan`,
  /** Shown once, right after sending. */
  sent: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}/terkirim`,
  notulen: "/notulen",
  faq: "/faq",
  notulenUpload: "/notulen/unggah",
  notulenFile: (id: number, download = false) => `/notulen/${id}/berkas${download ? "?unduh=1" : ""}`,
  admin: {
    accounts: "/admin/akun",
    /** Only the penerobos and KI who get no WhatsApp messages. */
    accountsWithoutPhone: "/admin/akun?phone=missing",
    newAccount: "/admin/akun/baru",
    manyAccounts: "/admin/akun/banyak",
    account: (id: number) => `/admin/akun/${id}`,
    kelompok: "/admin/kelompok",
    newKelompok: "/admin/kelompok/baru",
    oneKelompok: (slug: string) => `/admin/kelompok/${slug}`,
    newDesa: "/admin/desa/baru",
    oneDesa: (slug: string) => `/admin/desa/${slug}`,
    months: "/admin/bulan",
    month: (month: string) => `/admin/bulan/${month}`,
    report: (kelompokSlug: string, month: string) => `/admin/bulan/${month}/${kelompokSlug}`,
    history: "/admin/riwayat",
    settings: "/admin/pengaturan",
    whatsapp: "/admin/whatsapp",
    photos: "/admin/foto",
    faq: "/admin/faq",
    newFaq: "/admin/faq/baru",
    oneFaq: (id: number) => `/admin/faq/${id}`,
  },
};

/** The query parameter that says where to go after logging in. */
export const RETURN_PARAM = "lanjut";

/** `/masuk` or `/ganti-sandi`, remembering where the person was going. */
export function withReturn(path: string, returnTo: string | null | undefined) {
  const safe = safePath(returnTo);
  return safe ? `${path}?${RETURN_PARAM}=${encodeURIComponent(safe)}` : path;
}

/** A path inside this app, or null. Stops a crafted login link from leading to another site. */
export function safePath(path: unknown): string | null {
  if (typeof path !== "string" || !path.startsWith("/") || path === routes.home) return null;
  const base = "http://app.invalid";
  try {
    const url = new URL(path, base);
    return url.origin === base && !url.pathname.startsWith("//") ? url.pathname + url.search : null;
  } catch {
    return null;
  }
}
