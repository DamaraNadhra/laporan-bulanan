import { and, asc, eq, isNull, or } from "drizzle-orm";
import { kelompok, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { assertAllowed, canManageSettings, type Viewer } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { SWITCHES, switchKey, type SwitchName } from "@/lib/whatsapp/switches";

/** `ki` and `wakil_ki` in a kelompok: those of a desa get no messages. */
export type Audience = "penerobos" | "ki" | "wakil_ki" | "admin";

export interface NoticeSettings {
  /** The master switch. While it is off nothing goes out, whatever `on` says. */
  sending: boolean;
  on: Record<SwitchName, boolean>;
  /** The system lock stops messages too. */
  locked: boolean;
  /** Accounts in use that should get messages, and those of them that get none because they have no number. */
  people: Record<Audience, { total: number; without: { id: number; name: string }[] }>;
}

/** What admin's page about notifications shows. */
export async function getNoticeSettings(db: Db, viewer: Viewer): Promise<NoticeSettings> {
  assertAllowed(canManageSettings(viewer));
  const chosen = await getSettings(db);
  const rows = await db
    .select({ id: users.id, name: users.name, level: users.level, role: users.role, phone: users.phone })
    .from(users)
    .leftJoin(kelompok, eq(kelompok.id, users.kelompokId))
    .where(and(eq(users.active, true), isNull(users.blockedAt), or(isNull(users.kelompokId), eq(kelompok.active, true))))
    .orderBy(asc(kelompok.sortOrder), asc(users.id));
  const group = (who: Audience) => {
    const all = rows.filter((r) => (who === "admin" ? r.level === "admin" : r.level === "kelompok" && r.role === who));
    return { total: all.length, without: all.filter((r) => !r.phone).map(({ id, name }) => ({ id, name })) };
  };
  return {
    sending: chosen.whatsappSending,
    locked: chosen.systemLocked,
    on: Object.fromEntries(SWITCHES.map((name) => [name, chosen[switchKey(name)]])) as Record<SwitchName, boolean>,
    people: { penerobos: group("penerobos"), ki: group("ki"), wakil_ki: group("wakil_ki"), admin: group("admin") },
  };
}
