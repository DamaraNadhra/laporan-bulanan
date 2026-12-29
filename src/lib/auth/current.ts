import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import type { Viewer } from "@/lib/permissions";
import { routes, withReturn } from "@/lib/routes";
import { PRINT_COOKIE, readPrintPass } from "./print-pass";
import { RESET_LIMITS } from "./reset";
import { readAccount, readSession, SESSION_COOKIE } from "./session";

export async function sessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

const SAFE_COOKIE = {
  httpOnly: true,
  sameSite: "lax",
  // On by default in production. COOKIE_SECURE=false is only for plain http on your own computer.
  secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
} as const;

export async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, { ...SAFE_COOKIE, path: "/", expires: expiresAt });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

const RESET_COOKIE = { name: "laporan_lupa_sandi", path: routes.forgotPassword };

/** What this browser needs while someone makes a new password with a code: its token, and the login they typed. */
export async function readResetCookie(): Promise<{ token: string; login: string } | null> {
  const [, token, login] = /^([\w-]+)\.([^]*)$/.exec((await cookies()).get(RESET_COOKIE.name)?.value ?? "") ?? [];
  return token && login ? { token, login } : null;
}

export async function setResetCookie({ token, login }: { token: string; login: string }) {
  // Long enough to type a code just before it ends, and then a new password.
  (await cookies()).set({ ...SAFE_COOKIE, ...RESET_COOKIE, value: `${token}.${login}`, maxAge: 2 * RESET_LIMITS.minutes * 60 });
}

export async function clearResetCookie() {
  (await cookies()).delete(RESET_COOKIE);
}

/** Who is signed in, or null. Read once per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  // Cookies first: they mark the page as dynamic, so a build without a database never gets to the query.
  const token = await sessionToken();
  return token ? readSession(getDb(), token) : null;
});

/**
 * The person a PDF is being printed for, when our own Chromium asks with a pass for the page at `path`. Without `path` any
 * pass counts, for the pictures on that page. Whether this person may see it is still up to the page.
 */
export const getPrintViewer = cache(async (path?: string): Promise<Viewer | null> => {
  const pass = readPrintPass((await cookies()).get(PRINT_COOKIE)?.value);
  if (!pass || (path !== undefined && pass.path !== path)) return null;
  const viewer = await readAccount(getDb(), pass.userId);
  return viewer && { ...viewer, mustChangePassword: false };
});

/**
 * Start every page, server action and route handler with this. Sends people without a session to the login page,
 * and those who still have to answer the password question to that page. Pass `returnTo` on pages people open from a
 * link, so they land there afterwards. `printable` is only for a page that goes out as a PDF by WhatsApp.
 */
export async function requireViewer(options: { allowPasswordPrompt?: boolean; returnTo?: string; printable?: boolean } = {}): Promise<Viewer> {
  const viewer = (options.printable && options.returnTo ? await getPrintViewer(options.returnTo) : null) ?? (await getViewer());
  if (!viewer) redirect(withReturn(routes.login, options.returnTo));
  if (viewer.mustChangePassword && !options.allowPasswordPrompt) redirect(withReturn(routes.password, options.returnTo));
  return viewer;
}

/** Address for rate limiting. The last entry is the one added by our own proxy; earlier ones can be made up. */
export async function clientIp() {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",").at(-1)?.trim() || "unknown";
}
