"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { clearSessionCookie, clientIp, sessionToken, setSessionCookie } from "@/lib/auth/current";
import { logIn } from "@/lib/auth/login";
import { deleteSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { RETURN_PARAM, routes, safePath } from "@/lib/routes";

export interface LoginState {
  login: string;
  error: string | null;
}

export async function logInAction(_: LoginState, form: FormData): Promise<LoginState> {
  const login = String(form.get("login") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!login || !password) return { login, error: "Isi user ID dan kata sandi." };

  const now = new Date();
  const userAgent = (await headers()).get("user-agent");
  const result = await logIn(getDb(), { login, password, ip: await clientIp(), userAgent }, now);
  if (!result.ok) {
    if (result.error === "locked") {
      const minutes = Math.ceil((result.until.getTime() - now.getTime()) / 60_000);
      return { login, error: `Terlalu banyak percobaan. Coba lagi ${minutes} menit lagi, atau minta admin membukanya.` };
    }
    if (result.error === "ambiguous_phone") {
      return { login, error: "Nomor ini dipakai lebih dari satu akun. Masuk dengan user ID." };
    }
    if (result.error === "blocked") return { login, error: "Akun ini sedang diblokir. Hubungi admin." };
    return { login, error: "User ID atau kata sandi salah." };
  }
  await setSessionCookie(result.token, result.expiresAt);
  redirect(safePath(form.get(RETURN_PARAM)) ?? routes.home);
}

export async function logOutAction() {
  const token = await sessionToken();
  if (token) await deleteSession(getDb(), token);
  await clearSessionCookie();
  redirect(routes.login);
}
