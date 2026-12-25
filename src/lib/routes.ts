/** Links between pages, so a route can move without hunting for strings. */
export const routes = {
  home: "/",
  login: "/masuk",
  password: "/ganti-sandi",
  /** `month` is a key such as `2026-12`. */
  report: (kelompokSlug: string, month: string) => `/laporan/${kelompokSlug}/${month}`,
};
