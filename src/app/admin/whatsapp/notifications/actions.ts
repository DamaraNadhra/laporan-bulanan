"use server";

import { setNoticeSwitch, setWhatsappSending } from "@/lib/data/settings";
import type { FormState } from "@/lib/form-state";
import { NOT_SENT } from "@/lib/form-state";
import { SWITCHES, type SwitchName } from "@/lib/whatsapp/switches";
import { change } from "../../access";

export async function setSendingAction(on: boolean): Promise<FormState> {
  return change(NOT_SENT, (db, viewer) => setWhatsappSending(db, viewer, Boolean(on)));
}

export async function setNoticeAction(name: SwitchName, on: boolean): Promise<FormState> {
  if (!SWITCHES.includes(name)) throw new Error("Unknown switch");
  return change(NOT_SENT, (db, viewer) => setNoticeSwitch(db, viewer, name, Boolean(on)));
}
