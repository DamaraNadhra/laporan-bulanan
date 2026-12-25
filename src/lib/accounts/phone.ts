import { normalizePhone } from "@/lib/phone";

export const PHONE_ERROR = "Nomor HP tidak benar. Nomor dari negara lain ditulis dengan kodenya, misalnya +62.";

/**
 * A phone number as admin types it, stored as digits with country code. Stricter than at login: the length has to fit
 * the country, so an Indonesian number typed as `08...` is refused instead of becoming an Australian one.
 */
export function parsePhone(text: string, countryCode: string): string | null {
  const digits = normalizePhone(text, countryCode);
  if (!digits) return null;
  if (digits.startsWith("61")) return digits.length === 11 ? digits : null;
  if (digits.startsWith("64")) return digits.length >= 10 && digits.length <= 12 ? digits : null;
  if (digits.startsWith("62")) return digits.length >= 10 && digits.length <= 14 ? digits : null;
  return digits;
}

/** `+61 400 000 000` */
export function formatPhone(digits: string) {
  const rest = digits.slice(2);
  return `+${digits.slice(0, 2)} ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`.trim();
}
