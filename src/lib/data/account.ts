import { inBoth, type Lang } from "@/lib/language";
import { count, eq } from "drizzle-orm";
import { desa, kelompok, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { roleLabel } from "@/lib/labels";
import { assertAllowed, canManageAccounts, type Viewer } from "@/lib/permissions";
import { lockFor } from "@/lib/settings";

/** What the account menu in the app shell shows, and the system lock for its notice. */
export async function getAccount(db: Db, viewer: Viewer) {
  const [own] = viewer.kelompokId
    ? await db.select({ name: kelompok.name }).from(kelompok).where(eq(kelompok.id, viewer.kelompokId))
    : viewer.level === "desa" && viewer.desaId
      ? await db.select({ name: desa.name }).from(desa).where(eq(desa.id, viewer.desaId))
      : [];
  return { name: viewer.name, username: viewer.username, role: inBoth((t) => roleLabel(viewer, own?.name, t)), lock: await lockFor(db, viewer) };
}

/** From now on this person sees the app in this language, on every device. */
export async function setLanguage(db: Db, viewer: Viewer, language: Lang) {
  await db.update(users).set({ language }).where(eq(users.id, viewer.id));
}

export async function countAccounts(db: Db, viewer: Viewer) {
  assertAllowed(canManageAccounts(viewer));
  const [row] = await db.select({ n: count() }).from(users).where(eq(users.active, true));
  return row?.n ?? 0;
}
