import { ITEM_PARAM, NOTULEN_PARAM, RETURN_PARAM, safePath } from "./routes";

/**
 * Addresses were Indonesian until December 2026, and a page may have moved since. The old ones are in WhatsApp messages,
 * bookmarks and pages that are still open, so they keep leading to the new ones. `*` is one part that stays as it is. The first line that fits counts.
 */
const PATHS: [old: string, now: string][] = [
  ["/masuk", "/login"],
  ["/masuk/lupa-sandi", "/forgot-password"],
  ["/ganti-sandi", "/change-password"],
  ["/laporan/*/periode", "/reports/*/period"],
  ["/laporan/*/periode/*", "/reports/*/period/*"],
  ["/laporan/*/periode/*/pdf", "/reports/*/period/*/pdf"],
  ["/laporan/*/*", "/reports/*/*"],
  ["/laporan/*/*/isi", "/reports/*/*/edit"],
  ["/laporan/*/*/simpan", "/reports/*/*/save"],
  ["/laporan/*/*/foto", "/reports/*/*/photos"],
  ["/laporan/*/*/terkirim", "/reports/*/*/sent"],
  ["/laporan/*/*/lembar", "/reports/*/*/sheet"],
  ["/laporan/*/*/lembar/pdf", "/reports/*/*/sheet/pdf"],
  ["/desa/periode", "/desa/period"],
  ["/desa/periode/*", "/desa/period/*"],
  ["/desa/periode/*/pdf", "/desa/period/*/pdf"],
  ["/desa/*/laporan", "/desa/*/report"],
  ["/desa/*/laporan/pdf", "/desa/*/report/pdf"],
  ["/desa/*/laporan/per-bagian", "/desa/*/report/items"],
  ["/desa/*/laporan/per-bagian/pdf", "/desa/*/report/items/pdf"],
  ["/notulen", "/minutes"],
  ["/notulen/unggah", "/minutes/upload"],
  ["/notulen/*/berkas", "/minutes/*/file"],
  ["/foto/*", "/photos/*"],
  ["/admin/akun", "/admin/accounts"],
  ["/admin/akun/baru", "/admin/accounts/new"],
  ["/admin/akun/banyak", "/admin/accounts/bulk"],
  ["/admin/akun/*", "/admin/accounts/*"],
  ["/admin/kelompok/baru", "/admin/kelompok/new"],
  ["/admin/desa/baru", "/admin/desa/new"],
  ["/admin/bulan", "/admin/months"],
  ["/admin/bulan/*", "/admin/months/*"],
  ["/admin/bulan/*/*", "/admin/months/*/*"],
  ["/admin/riwayat", "/admin/history"],
  ["/admin/pengaturan", "/admin/settings"],
  ["/admin/settings/notifications", "/admin/whatsapp/notifications"],
  ["/admin/whatsapp/sambungan", "/admin/whatsapp/connection"],
  ["/admin/foto", "/admin/photos"],
  ["/admin/faq/baru", "/admin/faq/new"],
];

const oneOf = (values: Record<string, string>) => {
  const known = new Map(Object.entries(values));
  return (value: string) => known.get(value) ?? value;
};

const QUERY = new Map<string, { now: string; value?: (old: string) => string }>([
  // Not one of ours: left as it is, so the login page refuses it.
  ["lanjut", { now: RETURN_PARAM, value: (old) => newAddress(safePath(old) ?? "") ?? old }],
  ["bagian", { now: "item", value: oneOf(ITEM_PARAM) }],
  ["jenis", { now: "type", value: oneOf(NOTULEN_PARAM) }],
  ["pesan", { now: "messages", value: oneOf({ semua: "all", menunggu: "waiting", terkirim: "sent", bermasalah: "problems", dicatat: "logged" }) }],
  ["sebelum", { now: "before" }],
  ["halaman", { now: "page" }],
  ["peran", { now: "role" }],
  ["bulan", { now: "month" }],
  ["tahun", { now: "year" }],
  ["kecil", { now: "small" }],
  ["unduh", { now: "download" }],
  ["pdf-gagal", { now: "pdf-failed" }],
]);

function newPath(pathname: string): string | null {
  const parts = pathname.split("/");
  for (const [old, now] of PATHS) {
    const pattern = old.split("/");
    if (pattern.length !== parts.length || !pattern.every((p, i) => p === "*" || p === parts[i])) continue;
    const kept = parts.filter((_, i) => pattern[i] === "*");
    return now.replace(/\*/g, () => kept.shift() ?? "");
  }
  return null;
}

/**
 * Where an address from before leads now, with its query. Null when there is nothing old in it. It looks at the address
 * only, never at who asks or whether something is there: the new page decides that.
 */
export function newAddress(address: string): string | null {
  const { pathname, searchParams } = new URL(address, "http://app.invalid");
  const path = newPath(pathname);
  if (!path && ![...searchParams.keys()].some((name) => QUERY.has(name))) return null;
  const query = new URLSearchParams();
  for (const [name, value] of searchParams) {
    const known = QUERY.get(name);
    query.append(known?.now ?? name, known?.value?.(value) ?? value);
  }
  return `${path ?? pathname}${query.size ? `?${query}` : ""}`;
}
