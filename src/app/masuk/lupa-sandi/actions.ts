"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { clearResetCookie, clientIp, readResetCookie, setResetCookie, setSessionCookie } from "@/lib/auth/current";
import { askForCode, checkCode, finishReset, sendCode } from "@/lib/auth/reset";
import { getDb } from "@/lib/db/client";
import { messageFor } from "@/lib/errors";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";
import { getWhatsApp } from "@/lib/whatsapp/client";
import { canSendNow } from "@/lib/whatsapp/review-link";
import { sendSoon } from "@/lib/whatsapp/scheduler";
import { inWords } from "./wait";

export interface ResetState {
  error: { title: string; text: string } | null;
  /** Goes up with every answer, so a field can start empty again. */
  answers: number;
  /** Why this code can no longer be typed. */
  closed?: "over" | "used_up";
}

const ASK_ADMIN = "minta admin membuatkan kata sandi baru";

/** The same answer for every login. Whose it is, is looked up after the answer has gone out. */
async function ask(login: string): Promise<ResetState["error"]> {
  const db = getDb();
  if (!(await canSendNow(db, getWhatsApp()))) {
    return { title: "Kode belum bisa dikirim", text: `WhatsApp aplikasi ini sedang tidak mengirim pesan. Coba lagi nanti, atau ${ASK_ADMIN}.` };
  }
  const now = new Date();
  const asked = await askForCode(db, { login, ip: await clientIp() }, now);
  if (!asked.ok) {
    const wait = inWords((asked.until.getTime() - now.getTime()) / 1000);
    const who = asked.because === "address" ? "Dari jaringan internet ini sudah terlalu sering diminta kode." : "Kodenya baru saja atau sudah beberapa kali diminta.";
    return { title: "Tunggu dulu", text: `${who} Coba lagi ${wait} lagi, atau ${ASK_ADMIN}.` };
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
  const error = login ? await ask(login) : { title: "Belum bisa dikirim", text: "Isi user ID atau nomor HP." };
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
  const answer = (title: string, text: string): ResetState => ({ error: { title, text }, answers: before.answers + 1 });
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return answer("Kodenya belum lengkap", "Kodenya 6 angka.");
  const cookie = await readResetCookie();
  const result = await checkCode(getDb(), cookie?.token, code);
  if (result.ok) {
    await setResetCookie({ token: result.token, login: cookie?.login ?? "" });
    return { error: null, answers: before.answers + 1 };
  }
  if (result.error === "wrong") return answer("Kodenya salah", `Pakai kode dari pesan yang paling baru. Masih bisa dicoba ${result.left} kali.`);
  return { error: null, closed: result.error, answers: before.answers + 1 };
}

export async function finishAction(before: ResetState, form: FormData): Promise<ResetState> {
  const refuse = (text: string): ResetState => ({ error: { title: "Belum tersimpan", text }, answers: before.answers + 1 });
  const password = String(form.get("next") ?? "");
  if (password !== String(form.get("repeat") ?? "")) return refuse("Kata sandi baru dan ulangannya tidak sama.");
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
