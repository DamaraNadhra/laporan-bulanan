"use server";

import { both, type Text } from "@/lib/language";
import { redirect } from "next/navigation";
import { changeOwnPassword, skipPasswordPrompt } from "@/lib/auth/account";
import { requireViewer, sessionToken } from "@/lib/auth/current";
import { getDb } from "@/lib/db/client";
import { messageFor } from "@/lib/errors";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";

export interface PasswordState {
  error: Text | null;
  done: boolean;
}

export async function changePasswordAction(_: PasswordState, form: FormData): Promise<PasswordState> {
  const viewer = await requireViewer({ allowPasswordPrompt: true });
  const next = String(form.get("next") ?? "");
  if (next !== String(form.get("repeat") ?? "")) {
    return { error: both("Kata sandi baru dan ulangannya tidak sama.", "The new password and its repeat are not the same."), done: false };
  }
  try {
    await changeOwnPassword(getDb(), viewer, {
      current: String(form.get("current") ?? ""),
      next,
      sessionToken: (await sessionToken()) ?? "",
    });
  } catch (error) {
    return { error: messageFor(error), done: false };
  }
  if (viewer.mustChangePassword) redirect(safePath(form.get(RETURN_PARAM)) ?? routes.home);
  return { error: null, done: true };
}

export async function skipPasswordAction(form: FormData) {
  await skipPasswordPrompt(getDb(), await requireViewer({ allowPasswordPrompt: true }));
  redirect(safePath(form.get(RETURN_PARAM)) ?? routes.home);
}
