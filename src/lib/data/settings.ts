import { unknownFields } from "@/lib/auth/password-pattern";
import type { Db } from "@/lib/db/types";
import { RuleError } from "@/lib/errors";
import { assertAllowed, canManageSettings, type Viewer } from "@/lib/permissions";
import { getSettings, setSetting } from "@/lib/settings";
import { record } from "./history";

export async function setGraceMinutes(db: Db, viewer: Viewer, minutes: number) {
  await db.transaction(async (tx) => {
    await setSetting(tx, viewer, "graceMinutes", minutes);
    await record(tx, viewer, "mengubah waktu untuk memperbaiki setelah disetujui KI", `Menjadi ${minutes} menit.`);
  });
}

export async function setWhatsappSending(db: Db, viewer: Viewer, on: boolean) {
  assertAllowed(canManageSettings(viewer));
  await db.transaction(async (tx) => {
    // Saving the same again would move the moment it was switched on, and messages from before that moment are never sent.
    if ((await getSettings(tx)).whatsappSending === on) return;
    await setSetting(tx, viewer, "whatsappSending", on);
    await record(tx, viewer, `${on ? "menyalakan" : "mematikan"} pengiriman WhatsApp`);
  });
}

/** Null or blank means a random password for every new account. The pattern itself never goes into the history. */
export async function setPasswordPattern(db: Db, viewer: Viewer, pattern: string | null) {
  const value = pattern?.trim() || null;
  const unknown = value ? unknownFields(value) : [];
  if (unknown.length) throw new RuleError("unknown_field", `Bagian ${unknown.join(", ")} tidak dikenal. Pilih dari daftar di bawah kolomnya.`);
  await db.transaction(async (tx) => {
    await setSetting(tx, viewer, "defaultPasswordPattern", value);
    await record(tx, viewer, value ? "mengganti pola kata sandi awal" : "menghapus pola kata sandi awal");
  });
}
