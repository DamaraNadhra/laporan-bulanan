/** `1.250` */
export function formatNumber(n: number) {
  return n.toLocaleString("id-ID", { maximumFractionDigits: 0 });
}

/** `48%` or `5,6%`. Pass `""` as the unit to leave the sign out. */
export function formatPercent(n: number, unit = "%") {
  return `${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })}${unit}`;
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
