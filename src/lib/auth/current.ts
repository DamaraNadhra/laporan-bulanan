import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import type { Viewer } from "@/lib/permissions";
import { routes, withReturn } from "@/lib/routes";
import { readSession, SESSION_COOKIE } from "./session";

export async function sessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // On by default in production. COOKIE_SECURE=false is only for plain http on your own computer.
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Who is signed in, or null. Read once per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  // Cookies first: they mark the page as dynamic, so a build without a database never gets to the query.
  const token = await sessionToken();
  return token ? readSession(getDb(), token) : null;
});

/**
 * Start every page, server action and route handler with this. Sends people without a session to the login page,
 * and those who still have to answer the password question to that page. Pass `returnTo` on pages people open from a
 * link, so they land there afterwards.
 */
export async function requireViewer(options: { allowPasswordPrompt?: boolean; returnTo?: string } = {}): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(withReturn(routes.login, options.returnTo));
  if (viewer.mustChangePassword && !options.allowPasswordPrompt) redirect(withReturn(routes.password, options.returnTo));
  return viewer;
}

/** Address for rate limiting. The last entry is the one added by our own proxy; earlier ones can be made up. */
export async function clientIp() {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",").at(-1)?.trim() || "unknown";
}
