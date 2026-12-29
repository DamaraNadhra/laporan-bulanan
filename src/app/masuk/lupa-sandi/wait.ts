import { indonesian, plural, type Translate } from "@/lib/language";

/** `40 detik`, `12 menit`, `5 jam` */
export function inWords(seconds: number, t: Translate = indonesian) {
  const [s, m, h] = [Math.max(1, Math.ceil(seconds)), Math.ceil(seconds / 60), Math.ceil(seconds / 3600)];
  if (seconds < 90) return t(`${s} detik`, plural(s, "second"));
  if (seconds < 90 * 60) return t(`${m} menit`, plural(m, "minute"));
  return t(`${h} jam`, plural(h, "hour"));
}
