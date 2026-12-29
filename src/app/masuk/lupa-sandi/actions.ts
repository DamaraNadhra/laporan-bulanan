"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { clearResetCookie, clientIp, readResetCookie, setResetCookie, setSessionCookie } from "@/lib/auth/current";
import { askForCode, checkCode, finishReset, sendCode } from "@/lib/auth/reset";
import { getDb } from "@/lib/db/client";
import { messageFor } from "@/lib/errors";
import { both, inBoth, plural, type Text } from "@/lib/language";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { canSendNow } from "@/lib/whatsapp/review-link";
import { sendSoon } from "@/lib/whatsapp/scheduler";
import { inWords } from "./wait";

export interface ResetState {
  error: { title: Text; text: Text } | null;
  /** Goes up with every answer, so a field can start empty again. */
  answers: number;
  /** Why this code can no longer be typed. */
  closed?: "over" | "used_up";
}

/** The same answer for every login. Whose it is, is looked up after the answer has gone out. */
async function ask(login: string): Promise<ResetState["error"]> {
  const db = getDb();
  if (!(await canSendNow(db, getWhatsApp()))) {
    return { title: both("Kode belum bisa dikirim", "The code cannot be sent yet"), text: both("WhatsApp aplikasi ini sedang tidak mengirim pesan. Coba lagi nanti, atau minta admin membuatkan kata sandi baru.", "The WhatsApp of this app is not sending messages now. Try again later, or ask admin to make a new password for you.") };
  }
  const now = new Date();
  const asked = await askForCode(db, { login, ip: await clientIp() }, now);
  if (!asked.ok) {
    const seconds = (asked.until.getTime() - now.getTime()) / 1000;
    const text = inBoth((t) => {
      const wait = inWords(seconds, t);
      const why =
        asked.because === "address"
          ? t("Dari jaringan internet ini sudah terlalu sering diminta kode.", "Codes were asked for too often from this internet connection.")
          : t("Kodenya baru saja atau sudah beberapa kali diminta.", "A code was asked for just now, or several times already.");
      return `${why} ${t(`Coba lagi ${wait} lagi, atau minta admin membuatkan kata sandi baru.`, `Try again in ${wait}, or ask admin to make a new password for you.`)}`;
    });
    return { title: both("Tunggu dulu", "Please wait"), text };
  }
  await setResetCookie({ token: asked.token, login });
  after(async () => {
    try {
      if (await sendCode(getDb(), asked.id, login)) await sendSoon();
    } catch (error) {
      console.error("A code for a new password could not be prepared:", error instanceof Error ? error.name : "unknown error");
    }
  });
  return null;
}

export async function askAction(before: ResetState & { login: string }, form: FormData): Promise<ResetState & { login: string }> {
  const login = String(form.get("login") ?? "").trim().slice(0, 100);
  const error = login ? await ask(login) : { title: both("Belum bisa dikirim", "Cannot be sent yet"), text: both("Isi user ID atau nomor HP.", "Fill in your user ID or phone number.") };
  return { login, error, answers: before.answers + 1 };
}

export async function askAgainAction(before: ResetState): Promise<ResetState> {
  const cookie = await readResetCookie();
  if (!cookie) redirect(routes.forgotPassword);
  return { error: await ask(cookie.login), answers: before.answers + 1 };
}

/** Back to the first question, for someone who typed the wrong login. */
export async function startOverAction() {
  await clearResetCookie();
}

export async function checkCodeAction(before: ResetState, form: FormData): Promise<ResetState> {
  const answer = (title: Text, text: Text): ResetState => ({ error: { title, text }, answers: before.answers + 1 });
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return answer(both("Kodenya belum lengkap", "The code is not complete"), both("Kodenya 6 angka.", "The code has 6 digits."));
  const cookie = await readResetCookie();
  const result = await checkCode(getDb(), cookie?.token, code);
  if (result.ok) {
    await setResetCookie({ token: result.token, login: cookie?.login ?? "" });
    return { error: null, answers: before.answers + 1 };
  }
  if (result.error === "wrong") return answer(both("Kodenya salah", "The code is wrong"), both(`Pakai kode dari pesan yang paling baru. Masih bisa dicoba ${result.left} kali.`, `Use the code from the newest message. You have ${plural(result.left, "try", "tries")} left.`));
  return { error: null, closed: result.error, answers: before.answers + 1 };
}

export async function finishAction(before: ResetState, form: FormData): Promise<ResetState> {
  const refuse = (text: Text): ResetState => ({ error: { title: both("Belum tersimpan", "Not saved"), text }, answers: before.answers + 1 });
  const password = String(form.get("next") ?? "");
  if (password !== String(form.get("repeat") ?? "")) return refuse(both("Kata sandi baru dan ulangannya tidak sama.", "The new password and its repeat are not the same."));
  const chosen = Number(form.get("account"));
  try {
    const session = await finishReset(getDb(), {
      token: (await readResetCookie())?.token,
      userId: Number.isSafeInteger(chosen) && chosen > 0 ? chosen : null,
      password,
      userAgent: (await headers()).get("user-agent"),
    });
    await setSessionCookie(session.token, session.expiresAt);
  } catch (error) {
    return refuse(messageFor(error));
  }
  await clearResetCookie();
  after(sendSoon);
  redirect(safePath(form.get(RETURN_PARAM)) ?? routes.home);
}
