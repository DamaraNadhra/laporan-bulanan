import { both } from "@/lib/language";
import { and, eq, like, lt } from "drizzle-orm";
import { unknownFields } from "@/lib/auth/password-pattern";
import { messageOutbox } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { RuleError } from "@/lib/errors";
import { assertAllowed, canManageSettings, type Viewer } from "@/lib/permissions";
import { getSettings, setSetting } from "@/lib/settings";
import { SWITCH_LABEL } from "@/lib/whatsapp/labels";
import { switchKey, type SwitchName } from "@/lib/whatsapp/switches";
import type { Group, WhatsApp } from "@/lib/whatsapp/types";
import { record } from "./history";

export async function setWhatsappSending(db: Db, viewer: Viewer, on: boolean) {
  assertAllowed(canManageSettings(viewer));
  await db.transaction(async (tx) => {
    // Saving the same again would move the moment it was switched on, and messages from before that moment are never sent.
    if ((await getSettings(tx)).whatsappSending === on) return;
    await setSetting(tx, viewer, "whatsappSending", on);
    await record(tx, viewer, on ? "menyalakan pengiriman WhatsApp" : "mematikan pengiriman WhatsApp");
  });
}

/**
 * The bot as a whole, see lib/bot. It sends nothing by itself, and has nothing to do with `whatsappSending`. WhatsApp is asked
 * first when it goes on, so it never looks on while no question can come in.
 */
export async function setBotOn(db: Db, viewer: Viewer, on: boolean, whatsapp: Pick<WhatsApp, "listen">) {
  assertAllowed(canManageSettings(viewer));
  if (on) {
    await whatsapp.listen(true).catch((error) => {
      console.error("The bot could not be turned on:", String(error));
      throw new RuleError("no_whatsapp", both("Server WhatsApp tidak menjawab, jadi bot belum menyala. Tunggu sebentar, lalu coba lagi.", "The WhatsApp server does not answer, so the bot is not on yet. Wait a moment, then try again."));
    });
  }
  await db.transaction(async (tx) => {
    if ((await getSettings(tx)).botOn === on) return;
    await setSetting(tx, viewer, "botOn", on);
    await record(tx, viewer, on ? "menyalakan bot WhatsApp" : "mematikan bot WhatsApp");
  });
  // From here on nothing is answered, also when WhatsApp goes on bringing messages.
  if (!on) await whatsapp.listen(false).catch((error) => console.error("WhatsApp still brings messages for the bot, which is off:", String(error)));
}

export async function setBotPrivate(db: Db, viewer: Viewer, on: boolean) {
  assertAllowed(canManageSettings(viewer));
  await db.transaction(async (tx) => {
    if ((await getSettings(tx)).botPrivate === on) return;
    await setSetting(tx, viewer, "botPrivate", on);
    await record(tx, viewer, on ? "menyalakan bot untuk pesan pribadi" : "mematikan bot untuk pesan pribadi");
  });
}

export async function setBotGroup(db: Db, viewer: Viewer, group: Group, on: boolean) {
  assertAllowed(canManageSettings(viewer));
  await db.transaction(async (tx) => {
    const { botGroups } = await getSettings(tx);
    if (botGroups.includes(group.id) === on) return;
    await setSetting(tx, viewer, "botGroups", on ? [...botGroups, group.id] : botGroups.filter((id) => id !== group.id));
    await record(tx, viewer, on ? "menyalakan bot di grup “{}”" : "mematikan bot di grup “{}”", [group.name]);
  });
}

/** Turns one kind of message on or off. What was held back meanwhile is not sent afterwards. */
export async function setNoticeSwitch(db: Db, viewer: Viewer, name: SwitchName, on: boolean) {
  assertAllowed(canManageSettings(viewer));
  await db.transaction(async (tx) => {
    if ((await getSettings(tx))[switchKey(name)] === on) return;
    await setSetting(tx, viewer, switchKey(name), on);
    await record(tx, viewer, on ? "menyalakan pesan “{}”" : "mematikan pesan “{}”", [SWITCH_LABEL[name].id]);
  });
}

/** Stops every change by anyone but admin, or allows them again. The checks are `assertUnlocked`. No WhatsApp message goes out meanwhile. */
export async function setSystemLocked(db: Db, viewer: Viewer, locked: boolean, { reason = "", now = new Date() }: { reason?: string; now?: Date } = {}) {
  assertAllowed(canManageSettings(viewer));
  const why = (locked && reason.trim().replace(/\s+/g, " ")) || null;
  if (why && why.length > 200) throw new RuleError("reason_long", both("Alasannya paling panjang 200 huruf.", "The reason can be 200 letters at most."));
  await db.transaction(async (tx) => {
    if ((await getSettings(tx)).systemLocked === locked) return;
    await setSetting(tx, viewer, "systemLocked", locked);
    await setSetting(tx, viewer, "systemLockReason", why);
    // A reminder from before the lock is out of date. One that is still due today is made again.
    if (!locked) await tx.delete(messageOutbox).where(and(eq(messageOutbox.status, "pending"), like(messageOutbox.kind, "remind_%")));
    // Other messages that waited are due from now, not given up as a day old.
    if (!locked) await tx.update(messageOutbox).set({ sendAfter: now }).where(and(eq(messageOutbox.status, "pending"), lt(messageOutbox.sendAfter, now)));
    await record(tx, viewer, locked ? "mengunci sistem" : "membuka kunci sistem", [], why);
  });
}

/** Null or blank means a random password for every new account. The pattern itself never goes into the history. */
export async function setPasswordPattern(db: Db, viewer: Viewer, pattern: string | null) {
  const value = pattern?.trim() || null;
  const unknown = value ? unknownFields(value) : [];
  if (unknown.length) throw new RuleError("unknown_field", both(`Bagian ${unknown.join(", ")} tidak dikenal. Pilih dari daftar di bawah kolomnya.`, `${unknown.join(", ")} is not a known part. Choose from the list below the field.`));
  await db.transaction(async (tx) => {
    await setSetting(tx, viewer, "defaultPasswordPattern", value);
    await record(tx, viewer, value ? "mengganti pola kata sandi awal" : "menghapus pola kata sandi awal");
  });
}
