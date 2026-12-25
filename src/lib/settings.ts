import { z } from "zod";
import { settings } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { assertAllowed, canManageSettings, type Viewer } from "@/lib/permissions";

/** Every setting with its type and default. Add a line here for a new one; no migration needed. */
const schema = {
  /** First month that has a report, as `YYYY-MM`. */
  firstMonth: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/).default("2026-12"),
  /** How long "Perbaiki" stays possible after the KI approves. */
  graceMinutes: z.number().int().min(0).max(1440).default(120),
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
};

const all = z.object(schema);
export type Settings = z.infer<typeof all>;

export async function getSettings(db: Db): Promise<Settings> {
  const rows = await db.select({ key: settings.key, value: settings.value }).from(settings);
  return all.parse(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

export async function setSetting<K extends keyof Settings>(db: Db, viewer: Viewer, key: K, value: Settings[K]) {
  assertAllowed(canManageSettings(viewer));
  const parsed = schema[key].parse(value);
  await db
    .insert(settings)
    .values({ key, value: parsed, updatedBy: viewer.id })
    .onConflictDoUpdate({ target: settings.key, set: { value: parsed, updatedBy: viewer.id, updatedAt: new Date() } });
}
