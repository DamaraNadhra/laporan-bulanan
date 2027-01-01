"use server";

import { setBotGroup, setBotOn, setBotPrivate, setNoticeSwitch, setPasswordPattern, setSystemLocked, setWhatsappSending } from "@/lib/data/settings";
import type { FormState } from "@/lib/form-state";
import { NOT_SENT } from "@/lib/form-state";
import { both } from "@/lib/language";
import { RuleError } from "@/lib/errors";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { SWITCHES, type SwitchName } from "@/lib/whatsapp/switches";
import { change } from "../access";

export async function setPatternAction(state: FormState, form: FormData): Promise<FormState> {
  return change(state, (db, viewer) => setPasswordPattern(db, viewer, String(form.get("pattern") ?? "")));
}

export async function setLockedAction(locked: boolean, state: FormState, form: FormData): Promise<FormState> {
  return change(state, (db, viewer) => setSystemLocked(db, viewer, locked, { reason: String(form.get("reason") ?? "") }));
}

export async function setSendingAction(on: boolean, state: FormState): Promise<FormState> {
  return change(state, (db, viewer) => setWhatsappSending(db, viewer, on));
}

export async function setNoticeAction(name: SwitchName, on: boolean): Promise<FormState> {
  if (!SWITCHES.includes(name)) throw new Error("Unknown switch");
  return change(NOT_SENT, (db, viewer) => setNoticeSwitch(db, viewer, name, Boolean(on)));
}

export async function setBotAction(on: boolean): Promise<FormState> {
  return change(NOT_SENT, (db, viewer) => setBotOn(db, viewer, Boolean(on), getWhatsApp()));
}

export async function setBotPrivateAction(on: boolean): Promise<FormState> {
  return change(NOT_SENT, (db, viewer) => setBotPrivate(db, viewer, Boolean(on)));
}

const NO_GROUPS = both("Server WhatsApp tidak menjawab. Tunggu sebentar, lalu coba lagi.", "The WhatsApp server does not answer. Wait a moment, then try again.");

export async function setBotGroupAction(id: string, on: boolean): Promise<FormState> {
  return change(NOT_SENT, async (db, viewer) => {
    const groups = await getWhatsApp().groups().catch(() => null);
    const group = groups?.find((g) => g.id === id);
    if (!group) throw new RuleError("no_group", groups ? both("Nomor ini tidak ada lagi di grup itu. Perbarui daftarnya.", "This number is no longer in that group. Refresh the list.") : NO_GROUPS);
    await setBotGroup(db, viewer, group, Boolean(on));
  });
}

export async function refreshGroupsAction(state: FormState): Promise<FormState> {
  return change(state, async () => {
    await getWhatsApp().refreshGroups().catch((error) => {
      console.error("The groups could not be asked for:", String(error));
      throw new RuleError("no_groups", NO_GROUPS);
    });
  });
}
