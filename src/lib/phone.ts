/** Country codes a number may be stored with: Australia, New Zealand, Indonesia. */
const COUNTRY_CODES = ["61", "64", "62"];

/** True for something typed as a phone number rather than a user ID. */
export function looksLikePhone(input: string) {
  return /^[+()\d\s.-]+$/.test(input) && input.replace(/\D/g, "").length >= 6;
}

/**
 * Digits with country code, as stored in `users.phone`: `0400 000 000` becomes `61400000000`.
 * `countryCode` is used when the number was typed without one. Null when it is not a phone number.
 */
export function normalizePhone(input: string, countryCode = "61"): string | null {
  if (!looksLikePhone(input)) return null;
  let digits = input.replace(/\D/g, "").replace(/^00/, "");
  const international = input.trim().startsWith("+") || input.trim().startsWith("00");
  if (digits.startsWith("0")) digits = countryCode + digits.slice(1);
  else if (!international && !COUNTRY_CODES.some((c) => digits.startsWith(c) && digits.length >= c.length + 8)) {
    digits = countryCode + digits;
  }
  for (const code of COUNTRY_CODES) {
    if (digits.startsWith(`${code}0`)) digits = code + digits.slice(code.length + 1);
  }
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/** Every stored form a typed number could mean, since the country is unknown at login. */
export function phoneCandidates(input: string): string[] {
  const found = COUNTRY_CODES.map((c) => normalizePhone(input, c)).filter((p) => p !== null);
  return [...new Set(found)];
}
