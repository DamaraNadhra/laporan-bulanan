export const PATTERN_FIELDS = ["peran", "kelompok", "nama", "ki"] as const;
export type PatternField = (typeof PATTERN_FIELDS)[number];
export type PatternValues = Partial<Record<PatternField, string | null>>;

/** Fills a password pattern. Values are lowercased with spaces removed. `missing` lists the ones it needs but did not get. */
export function fillPattern(pattern: string, values: PatternValues): { text: string; missing: PatternField[] } {
  const missing: PatternField[] = [];
  const text = pattern.replace(/\{(peran|kelompok|nama|ki)\}/g, (_, key: PatternField) => {
    const value = values[key]?.toLowerCase().replace(/\s+/g, "");
    if (!value) missing.push(key);
    return value ?? "";
  });
  return { text, missing };
}

/** Anything in braces that is not a known field, such as `{imam}`. */
export function unknownFields(pattern: string) {
  return (pattern.match(/\{[^}]*\}?/g) ?? []).filter((f) => !PATTERN_FIELDS.some((known) => f === `{${known}}`));
}
