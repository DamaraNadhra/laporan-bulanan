import type { NotulenType } from "@/lib/db/schema";
import type { ItemKey } from "@/lib/report/types";

/** `desa` is a slug, for admin, who can open every desa. A desa account always gets its own. */
export const ofDesa = (path: string, desa?: string) => (desa ? `${path}?desa=${desa}` : path);

/** Links between pages, so a route can move without hunting for strings. */
export const routes = {
  home: "/",
  login: "/login",
  forgotPassword: "/forgot-password",
  password: "/change-password",
  /** `month` is a key such as `2026-12`. */
  report: (kelompokSlug: string, month: string) => `/reports/${kelompokSlug}/${month}`,
  /** The one-page report, and the same page as a PDF. */
  sheet: (kelompokSlug: string, month: string) => `/reports/${kelompokSlug}/${month}/sheet`,
  sheetPdf: (kelompokSlug: string, month: string) => `/reports/${kelompokSlug}/${month}/sheet/pdf`,
  /** Choosing a report over several months. */
  periods: (kelompokSlug: string) => `/reports/${kelompokSlug}/period`,
  /** `range` is a key from lib/report/range.ts, such as `2027-01_2027-03`. */
  period: (kelompokSlug: string, range: string) => `/reports/${kelompokSlug}/period/${range}`,
  periodPdf: (kelompokSlug: string, range: string) => `/reports/${kelompokSlug}/period/${range}/pdf`,
  desaPeriods: (desa?: string) => ofDesa("/desa/period", desa),
  desaPeriod: (range: string, desa?: string) => ofDesa(`/desa/period/${range}`, desa),
  desaPeriodPdf: (range: string, desa?: string) => ofDesa(`/desa/period/${range}/pdf`, desa),
  desaStatus: (month: string, desa?: string) => ofDesa(`/desa/${month}`, desa),
  desaReport: (month: string, desa?: string) => ofDesa(`/desa/${month}/report`, desa),
  desaReportPdf: (month: string, desa?: string) => ofDesa(`/desa/${month}/report/pdf`, desa),
  /** The same month with a page for every item. */
  desaItems: (month: string, desa?: string) => ofDesa(`/desa/${month}/report/items`, desa),
  desaItemsPdf: (month: string, desa?: string) => ofDesa(`/desa/${month}/report/items/pdf`, desa),
  /** The form. Add `stepQuery()` to open one item. */
  fill: (kelompokSlug: string, month: string) => `/reports/${kelompokSlug}/${month}/edit`,
  /** Where the form sends each change. */
  save: (kelompokSlug: string, month: string) => `/reports/${kelompokSlug}/${month}/save`,
  /** Shown once, right after sending. */
  sent: (kelompokSlug: string, month: string) => `/reports/${kelompokSlug}/${month}/sent`,
  /** Where the form sends a photo. */
  addPhoto: (kelompokSlug: string, month: string) => `/reports/${kelompokSlug}/${month}/photos`,
  photo: (id: number, small = false) => `/photos/${id}${small ? "?small=1" : ""}`,
  notulen: "/minutes",
  faq: "/faq",
  /** The questions with this one open. */
  faqQuestion: (id: number) => `/faq?question=${id}#question-${id}`,
  search: "/api/search",
  notulenUpload: "/minutes/upload",
  notulenFile: (id: number, download = false) => `/minutes/${id}/file${download ? "?download=1" : ""}`,
  admin: {
    accounts: "/admin/accounts",
    /** Only the penerobos and KI who get no WhatsApp messages. */
    accountsWithoutPhone: "/admin/accounts?phone=missing",
    newAccount: "/admin/accounts/new",
    manyAccounts: "/admin/accounts/bulk",
    account: (id: number) => `/admin/accounts/${id}`,
    kelompok: "/admin/kelompok",
    newKelompok: "/admin/kelompok/new",
    oneKelompok: (slug: string) => `/admin/kelompok/${slug}`,
    newDesa: "/admin/desa/new",
    oneDesa: (slug: string) => `/admin/desa/${slug}`,
    months: "/admin/months",
    month: (month: string) => `/admin/months/${month}`,
    report: (kelompokSlug: string, month: string) => `/admin/months/${month}/${kelompokSlug}`,
    history: "/admin/history",
    settings: "/admin/settings",
    whatsapp: "/admin/whatsapp",
    /** The linked number. */
    whatsappNumber: "/admin/whatsapp/number",
    /** Which WhatsApp messages go out, and to whom. */
    notices: "/admin/whatsapp/notifications",
    bot: "/admin/whatsapp/bot",
    testMessage: "/admin/whatsapp/test",
    messageLog: "/admin/whatsapp/log",
    photos: "/admin/photos",
    faq: "/admin/faq",
    newFaq: "/admin/faq/new",
    oneFaq: (id: number) => `/admin/faq/${id}`,
  },
};

/** The query parameter that says where to go after logging in. */
export const RETURN_PARAM = "continue";

/** What an item of the report is called in an address: `?item=attendance`. */
export const ITEM_PARAM: Record<ItemKey, string> = {
  absensi: "attendance",
  infaq: "infaq",
  sensus: "census",
  pembangunan: "building",
  kendala: "problems",
  usulan: "suggestions",
  lainnya: "other",
};

/** The same for a kind of notulen: `/minutes?type=desa-4s`. */
export const NOTULEN_PARAM: Record<NotulenType, string> = {
  pleno_desa_kelompok: "desa-kelompok-plenary",
  "4s_desa": "desa-4s",
  pleno_daerah_desa: "daerah-desa-plenary",
};

/** `/login` or `/change-password`, remembering where the person was going. */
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
