import { both } from "@/lib/language";
import { normalizePhone } from "@/lib/phone";

export const PHONE_ERROR = both("Nomor HP tidak benar. Nomor dari negara lain ditulis dengan kodenya, misalnya +62.", "This phone number is not right. Write a number from another country with its code, such as +62.");

/**
 * A phone number as admin types it, stored as digits with country code. Stricter than at login: the length has to fit
 * the country, so an Indonesian number typed as `08...` is refused instead of becoming an Australian one.
 */
export function parsePhone(text: string, countryCode: string): string | null {
  const typed = text.replace(/\D/g, "");
  // Numbers in the Cook Islands have five digits.
  const digits = normalizePhone(countryCode === "682" && typed.length === 5 ? `+682${typed}` : text, countryCode);
  if (!digits) return null;
  if (digits.startsWith("682")) return digits.length === 8 ? digits : null;
  if (digits.startsWith("61")) return digits.length === 11 ? digits : null;
  if (digits.startsWith("64")) return digits.length >= 10 && digits.length <= 12 ? digits : null;
  if (digits.startsWith("62")) return digits.length >= 10 && digits.length <= 14 ? digits : null;
  return digits;
}

/** `+61 400 000 000` */
export function formatPhone(digits: string) {
  if (digits.startsWith("682")) return `+682 ${digits.slice(3, 5)} ${digits.slice(5)}`;
  const rest = digits.slice(2);
  return `+${digits.slice(0, 2)} ${rest.slice(0, 3)} ${rest.slice(3, 6)} ${rest.slice(6)}`.trim();
}
