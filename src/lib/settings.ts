import { both } from "@/lib/language";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { settings } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { RuleError } from "@/lib/errors";
import { assertAllowed, canChangeWhileLocked, canManageSettings, type Viewer } from "@/lib/permissions";
import { SWITCHES, switchKey, type SwitchName } from "@/lib/whatsapp/switches";

type SwitchKey = ReturnType<typeof switchKey<SwitchName>>;
const switches = Object.fromEntries(SWITCHES.map((name) => [switchKey(name), z.boolean().default(true)])) as Record<SwitchKey, z.ZodDefault<z.ZodBoolean>>;

/** Every setting with its type and default. Add a line here for a new one; no migration needed. */
const schema = {
  /** First month that has a report, as `YYYY-MM`. */
  firstMonth: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/).default("2027-01"),
  /** Prefilled deadline: this day of the following month, Sydney time. */
  deadlineDay: z.number().int().min(1).max(28).default(7),
  deadlineTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("23:59"),
  /**
   * Pattern for a new account's password, filled in by `defaultPassword` in lib/auth/default-password.ts.
   * Null means a random password. The real pattern is set by admin and never belongs in this repo.
   */
  defaultPasswordPattern: z.string().min(1).max(100).nullable().default(null),
  /** The one switch for real WhatsApp messages. While off, due messages are only logged. */
  whatsappSending: z.boolean().default(false),
  /** Answering questions in WhatsApp, see lib/bot. Apart from `whatsappSending`: neither turns the other on. */
  botOn: z.boolean().default(false),
  /** Below `botOn`: answering in private chats. */
  botPrivate: z.boolean().default(false),
  /** Below `botOn`: the groups it answers in, by WhatsApp's id. */
  botGroups: z.array(z.string().max(100)).max(200).default([]),
  /** While on, only admin can change anything. Viewing and PDFs keep working. */
  systemLocked: z.boolean().default(false),
  /** Shown to everyone with the notice, when admin gave one. */
  systemLockReason: z.string().max(200).nullable().default(null),
  /** One for each kind of WhatsApp message, below `whatsappSending`: while that is off, none of them goes out. */
  ...switches,
};

const all = z.object(schema);
export type Settings = z.infer<typeof all>;

export async function getSettings(db: Db): Promise<Settings> {
  const rows = await db.select({ key: settings.key, value: settings.value }).from(settings);
  return all.parse(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

export interface SystemLock {
  reason: string | null;
}

/** The system lock as it applies to this person. Null while it is off, and always for admin. */
export async function lockFor(db: Db, viewer: Viewer): Promise<SystemLock | null> {
  if (canChangeWhileLocked(viewer)) return null;
  const { systemLocked, systemLockReason } = await getSettings(db);
  return systemLocked ? { reason: systemLockReason } : null;
}

/** Start everything that changes a report, its photos or the notulen with this. */
export async function assertUnlocked(db: Db, viewer: Viewer) {
  const lock = await lockFor(db, viewer);
  if (!lock) return;
  throw new RuleError("system_locked", both(
    `Sistem sedang dikunci admin, jadi belum bisa mengubah apa pun.${lock.reason ? ` Alasan: ${lock.reason}` : ""}`,
    `Admin has locked the system, so nothing can be changed for now.${lock.reason ? ` Reason: ${lock.reason}` : ""}`,
  ));
}

export async function setSetting<K extends keyof Settings>(db: Db, viewer: Viewer, key: K, value: Settings[K]) {
  assertAllowed(canManageSettings(viewer));
  // Null is a value here, such as no password pattern. Passed as it is, it would become an empty column.
  const parsed = schema[key].parse(value) ?? sql`'null'::jsonb`;
  await db
    .insert(settings)
    .values({ key, value: parsed, updatedBy: viewer.id })
    .onConflictDoUpdate({ target: settings.key, set: { value: parsed, updatedBy: viewer.id, updatedAt: new Date() } });
}
