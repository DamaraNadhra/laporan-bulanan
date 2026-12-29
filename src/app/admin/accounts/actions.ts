"use server";

import { revalidatePath } from "next/cache";
import type { PasteRow } from "@/lib/accounts/paste";
import { both, english, indonesian, type Text } from "@/lib/language";
import {
  checkPaste,
  createAccounts,
  createFromPaste,
  resetAccountPassword,
  setAccountActive,
  setAccountBlocked,
  updateAccount,
  type AccountInput,
  type Credentials,
} from "@/lib/data/accounts";
import { getDb } from "@/lib/db/client";
import { userRole } from "@/lib/db/schema";
import { messageFor } from "@/lib/errors";
import type { FormState } from "@/lib/form-state";
import type { Viewer } from "@/lib/permissions";
import { change, requireAdmin } from "../access";

/** `place` is `admin`, a kelompok's id, or `desa-` with a desa's id. */
function accountInput(form: FormData): AccountInput {
  const place = String(form.get("place") ?? "");
  const role = userRole.enumValues.find((r) => r === form.get("role")) ?? null;
  const desaId = Number(/^desa-(\d+)$/.exec(place)?.[1]) || null;
  const level = desaId ? "desa" : place === "admin" ? "admin" : "kelompok";
  return {
    level,
    role: level === "admin" ? null : role,
    kelompokId: level === "kelompok" ? Number(place) || null : null,
    desaId,
    name: String(form.get("name") ?? ""),
    phone: String(form.get("phone") ?? ""),
  };
}

export interface CreateState {
  error: Text | null;
  /** Only in this one answer. Nothing keeps the passwords. */
  made: Credentials[] | null;
}

export async function createAccountAction(_: CreateState, form: FormData): Promise<CreateState> {
  const viewer = await requireAdmin();
  try {
    const made = await createAccounts(getDb(), viewer, [accountInput(form)]);
    revalidatePath("/", "layout");
    return { error: null, made };
  } catch (error) {
    return { error: messageFor(error), made: null };
  }
}

export interface PasteState extends CreateState {
  /** The text `rows` belongs to, to notice when it was changed after the check. */
  text: string;
  rows: CheckedPaste[] | null;
}

/** A line with what is wrong in both languages, because it stays on screen when admin switches. */
export type CheckedPaste = Omit<PasteRow, "errors" | "notes"> & { errors: Text[]; notes: Text[] };

async function check(viewer: Viewer, text: string): Promise<CheckedPaste[]> {
  const [first, second] = [await checkPaste(getDb(), viewer, text, indonesian), await checkPaste(getDb(), viewer, text, english)];
  const pair = (mine: string[], other: string[] | undefined) => mine.map((line, i) => both(line, other?.[i] ?? line));
  return first.map((row, i) => ({ ...row, errors: pair(row.errors, second[i]?.errors), notes: pair(row.notes, second[i]?.notes) }));
}

export async function pasteAction(_: PasteState, form: FormData): Promise<PasteState> {
  const viewer = await requireAdmin();
  // Browsers send line breaks as CRLF.
  const text = String(form.get("rows") ?? "").replace(/\r\n/g, "\n").slice(0, 50_000);
  let rows: CheckedPaste[] | null = null;
  try {
    rows = await check(viewer, text);
    if (form.get("intent") !== "save") return { error: null, made: null, text, rows };
    const made = await createFromPaste(getDb(), viewer, text);
    revalidatePath("/", "layout");
    return { error: null, made, text, rows };
  } catch (error) {
    return { error: messageFor(error), made: null, text, rows };
  }
}

export async function updateAccountAction(id: number, state: FormState, form: FormData): Promise<FormState> {
  return change(state, (db, viewer) => updateAccount(db, viewer, id, accountInput(form)));
}

export async function setActiveAction(id: number, active: boolean, state: FormState): Promise<FormState> {
  return change(state, (db, viewer) => setAccountActive(db, viewer, id, active));
}

export async function setBlockedAction(id: number, blocked: boolean, state: FormState): Promise<FormState> {
  return change(state, (db, viewer) => setAccountBlocked(db, viewer, id, blocked));
}

export async function resetPasswordAction(id: number): Promise<CreateState> {
  const viewer = await requireAdmin();
  try {
    return { error: null, made: [await resetAccountPassword(getDb(), viewer, id)] };
  } catch (error) {
    return { error: messageFor(error), made: null };
  }
}
