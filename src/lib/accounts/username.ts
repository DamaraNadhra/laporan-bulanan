import type { UserLevel, UserRole } from "@/lib/db/schema";

/** `penerobos-sydney-1`, `ku-desa` or `admin`. */
export function baseUsername(who: { level: UserLevel; role: UserRole | null }, kelompokSlug?: string | null) {
  if (who.level === "admin" || !who.role) return "admin";
  return `${who.role}-${who.level === "desa" ? "desa" : kelompokSlug}`;
}

/**
 * The base, or with a letter when someone has it: `pengurus-sydney-1-b`. A letter, because a number would
 * read as another kelompok.
 */
export function freeUsername(base: string, taken: { has(username: string): boolean }) {
  if (!taken.has(base)) return base;
  for (let n = 1; ; n++) {
    const letters = n < 26 ? String.fromCharCode(97 + n) : `z${n}`;
    if (!taken.has(`${base}-${letters}`)) return `${base}-${letters}`;
  }
}
