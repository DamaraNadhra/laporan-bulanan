import { indonesian, type Translate } from "@/lib/language";

const locale = (t: Translate) => t("id-ID", "en-AU");

/** `1.250`, or `1,250` */
export function formatNumber(n: number, t: Translate = indonesian) {
  return n.toLocaleString(locale(t), { maximumFractionDigits: 0 });
}

/** `48%` or `5,6%`, in English `5.6%`. Pass `""` as the unit to leave the sign out. */
export function formatPercent(n: number, t: Translate = indonesian, unit = "%") {
  return `${n.toLocaleString(locale(t), { maximumFractionDigits: 1 })}${unit}`;
}

/** Reads what people type: 0 to 100, at most one decimal, comma or point. Null when it is anything else. */
export function parsePercent(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d)?$/.test(t)) return null;
  const n = Number(t);
  return n <= 100 ? n : null;
}

/** Reads a whole number of people. Null when it is anything else. */
export function parseCount(text: string): number | null {
  const t = text.trim();
  return /^\d{1,6}$/.test(t) ? Number(t) : null;
}

/** `16 KB` or `2,4 MB`, in English `2.4 MB` */
export function formatBytes(bytes: number, t: Translate = indonesian) {
  const kb = bytes / 1024;
  return kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(1).replace(".", t(",", "."))} MB`;
}
