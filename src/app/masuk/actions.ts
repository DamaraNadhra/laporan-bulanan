"use server";

import { both, plural, type Text } from "@/lib/language";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { clearSessionCookie, clientIp, sessionToken, setSessionCookie } from "@/lib/auth/current";
import { logIn } from "@/lib/auth/login";
import { deleteSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { getLang, rememberLang } from "@/lib/language/server";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";

export interface LoginState {
  login: string;
  error: Text | null;
}

export async function logInAction(_: LoginState, form: FormData): Promise<LoginState> {
  const login = String(form.get("login") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!login || !password) return { login, error: both("Isi user ID dan kata sandi.", "Fill in your user ID and password.") };

  const now = new Date();
  const userAgent = (await headers()).get("user-agent");
  const result = await logIn(getDb(), { login, password, ip: await clientIp(), userAgent }, now);
  if (!result.ok) {
    if (result.error === "locked") {
      const minutes = Math.ceil((result.until.getTime() - now.getTime()) / 60_000);
      return { login, error: both(`Terlalu banyak percobaan. Coba lagi ${minutes} menit lagi, atau minta admin membukanya.`, `Too many tries. Try again in ${plural(minutes, "minute")}, or ask admin to unlock it.`) };
    }
    if (result.error === "ambiguous_phone") {
      return { login, error: both("Nomor ini dipakai lebih dari satu akun. Masuk dengan user ID.", "More than one account uses this number. Log in with your user ID.") };
    }
    if (result.error === "blocked") return { login, error: both("Akun ini sedang diblokir. Hubungi admin.", "This account is blocked. Contact admin.") };
    return { login, error: both("User ID atau kata sandi salah.", "The user ID or password is wrong.") };
  }
  await setSessionCookie(result.token, result.expiresAt);
  redirect(safePath(form.get(RETURN_PARAM)) ?? routes.home);
}

export async function logOutAction() {
  // The login page that follows stays in the language this person used, also when it was chosen on another device.
  await rememberLang(await getLang());
  const token = await sessionToken();
  if (token) await deleteSession(getDb(), token);
  await clearSessionCookie();
  redirect(routes.login);
}
