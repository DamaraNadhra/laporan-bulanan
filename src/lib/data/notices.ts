import { and, asc, eq, isNull, or } from "drizzle-orm";
import { kelompok, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { assertAllowed, canManageSettings, type Viewer } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { RECEIVERS, SWITCHES, switchKey, type Audience, type SwitchName } from "@/lib/whatsapp/switches";

export type { Audience };

export interface NoticeSettings {
  /** The master switch. While it is off nothing goes out, whatever `on` says. */
  sending: boolean;
  on: Record<SwitchName, boolean>;
  /** The system lock stops messages too. */
  locked: boolean;
  /** How many people messages reach without asking, by the switches that are on. Someone with two accounts on one number counts once. */
  reach: Record<Audience, number>;
  /** Accounts in use that should get messages, those of a kelompok and admin, and those of them that get none because they have no number. */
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
  const accounts = (who: Audience) => rows.filter((r) => (who === "admin" ? r.level === "admin" : r.level === "kelompok" && r.role === who));
  const on = Object.fromEntries(SWITCHES.map((name) => [name, chosen[switchKey(name)]])) as Record<SwitchName, boolean>;
  const told = new Set(SWITCHES.filter((name) => on[name]).flatMap((name) => RECEIVERS[name]));
  const counted = new Set<string>();
  const reach = (who: Audience) => {
    if (!told.has(who)) return 0;
    const before = counted.size;
    for (const { phone } of accounts(who)) if (phone) counted.add(phone);
    return counted.size - before;
  };
  const group = (who: Audience) => {
    const all = accounts(who);
    return { total: all.length, without: all.filter((r) => !r.phone).map(({ id, name }) => ({ id, name })) };
  };
  return {
    sending: chosen.whatsappSending,
    locked: chosen.systemLocked,
    on,
    reach: { penerobos: reach("penerobos"), ki: reach("ki"), wakil_ki: reach("wakil_ki"), admin: reach("admin") },
    people: { penerobos: group("penerobos"), ki: group("ki"), wakil_ki: group("wakil_ki"), admin: group("admin") },
  };
}
