"use server";

import { setPasswordPattern, setSystemLocked } from "@/lib/data/settings";
import type { FormState } from "@/lib/form-state";
import { change } from "../access";

export async function setPatternAction(state: FormState, form: FormData): Promise<FormState> {
  return change(state, (db, viewer) => setPasswordPattern(db, viewer, String(form.get("pattern") ?? "")));
}

export async function setLockedAction(locked: boolean, state: FormState, form: FormData): Promise<FormState> {
  return change(state, (db, viewer) => setSystemLocked(db, viewer, locked, { reason: String(form.get("reason") ?? "") }));
}
