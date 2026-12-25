/** What a pattern can take from an account. `ki` is the short way to write `nama ki`. */
export type PatternField = "peran" | "kelompok" | "nama" | "ki";
export type PatternValues = Partial<Record<PatternField, string | null>>;

const FIELDS: Record<string, PatternField> = { "nama ki": "ki", ki: "ki", nama: "nama", kelompok: "kelompok", peran: "peran" };

const upperFirst = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const capitals = (text: string) => text.split(" ").map(upperFirst).join(" ");

/** `{nama ki}` gives `contohimam`, `{Nama KI}` gives `ContohImam`. Null when it is no known field. */
function readField(inside: string): { field: PatternField; capital: boolean } | null {
  const field = FIELDS[inside.toLowerCase()];
  if (!field) return null;
  if (inside === inside.toLowerCase()) return { field, capital: false };
  // Only the spelling on the buttons, so a slip like `{nama KI}` is pointed out instead of guessed.
  return inside === capitals(inside.toLowerCase()) || inside === "Nama KI" || inside === "KI" ? { field, capital: true } : null;
}

/**
 * Fills a password pattern. Spaces in a value are removed. A field in lowercase gives lowercase; with capitals,
 * each word of the value starts with one. Everything outside braces stays as it is.
 * `missing` lists the fields it needs but did not get.
 */
export function fillPattern(pattern: string, values: PatternValues): { text: string; missing: PatternField[] } {
  const missing: PatternField[] = [];
  const text = pattern.replace(/\{([^{}]*)\}/g, (whole, inside: string) => {
    const known = readField(inside);
    if (!known) return whole;
    const words = values[known.field]?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
    if (!words.length) missing.push(known.field);
    return (known.capital ? words.map(upperFirst) : words).join("");
  });
  return { text, missing };
}

/** Anything in braces that is not a known field, such as `{imam}`. */
export function unknownFields(pattern: string) {
  return (pattern.match(/\{[^{}]*\}?|\}/g) ?? []).filter((f) => !f.startsWith("{") || !f.endsWith("}") || !readField(f.slice(1, -1)));
}
