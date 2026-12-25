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
  /** The form. Add `stepQuery()` to open one item. */
  fill: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}/isi`,
  /** Where the form sends each change. */
  save: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}/simpan`,
  /** Shown once, right after sending. */
  sent: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}/terkirim`,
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
