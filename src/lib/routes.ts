/** Links between pages, so a route can move without hunting for strings. */
export const routes = {
  home: "/",
  login: "/masuk",
  password: "/ganti-sandi",
  /** `month` is a key such as `2026-12`. */
  report: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}`,
  /** The one-page report, and the same page as a PDF. */
  sheet: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}/lembar`,
  sheetPdf: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}/lembar/pdf`,
  desaStatus: (month: string) => `/desa/${month}`,
  desaFigures: (month: string) => `/desa/${month}/angka`,
  desaReport: (month: string) => `/desa/${month}/laporan`,
  desaReportPdf: (month: string) => `/desa/${month}/laporan/pdf`,
};
