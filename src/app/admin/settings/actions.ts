"use server";

import { setPasswordPattern, setSystemLocked, setWhatsappSending } from "@/lib/data/settings";
import type { FormState } from "@/lib/form-state";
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
