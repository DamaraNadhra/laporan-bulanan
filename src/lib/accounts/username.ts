import type { UserLevel, UserRole } from "@/lib/db/schema";

interface Who {
  level: UserLevel;
  role: UserRole | null;
}

/** How a role is written in a user ID. */
const ID_PREFIX: Record<UserRole, string> = { penerobos: "penerobos", ki: "ki", wakil_ki: "wakilki", ku: "ku", pku: "pku", pengurus: "pengurus" };

/** There are usually several of these in one place, so the first one has a letter too. */
const ALWAYS_LETTER: ReadonlySet<UserRole | null> = new Set<UserRole>(["penerobos", "wakil_ki"]);

/** The part before a letter: `penerobos-sydney1`, `ki-sydney1`, `ku-desatimur` or `admin`. */
export function baseUsername(who: Who, placeSlug?: string | null) {
  if (who.level === "admin" || !who.role) return "admin";
  return `${ID_PREFIX[who.role]}-${(placeSlug ?? "desa").replaceAll("-", "")}`;
}

/**
 * The next user ID for this role and place: `ki-sydney1`, then `ki-sydney1-b`, but `penerobos-sydney1-a` from the first.
 * A letter, because a number would read as another kelompok.
 */
export function nextUsername(who: Who, placeSlug: string | null | undefined, taken: { has(username: string): boolean }) {
  const base = baseUsername(who, placeSlug);
  const first = ALWAYS_LETTER.has(who.level === "admin" ? null : who.role) ? 0 : 1;
  if (first === 1 && !taken.has(base)) return base;
  for (let n = first; ; n++) {
    const letters = n < 26 ? String.fromCharCode(97 + n) : `z${n}`;
    if (!taken.has(`${base}-${letters}`)) return `${base}-${letters}`;
  }
}
