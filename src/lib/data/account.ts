import { count, eq } from "drizzle-orm";
import { kelompok, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { roleLabel } from "@/lib/labels";
import { assertAllowed, canManageAccounts, type Viewer } from "@/lib/permissions";

/** What the account menu in the app shell shows. */
export async function getAccount(db: Db, viewer: Viewer) {
  const [own] = viewer.kelompokId
    ? await db.select({ name: kelompok.name }).from(kelompok).where(eq(kelompok.id, viewer.kelompokId))
    : [];
  return { name: viewer.name, username: viewer.username, role: roleLabel(viewer, own?.name) };
}

export async function countAccounts(db: Db, viewer: Viewer) {
  assertAllowed(canManageAccounts(viewer));
  const [row] = await db.select({ n: count() }).from(users).where(eq(users.active, true));
  return row?.n ?? 0;
}
