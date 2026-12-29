import { createHmac, randomBytes } from "node:crypto";
import { and, desc, eq, gt, inArray, lt } from "drizzle-orm";
import { loginAttempts, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { looksLikePhone, phoneCandidates } from "@/lib/phone";
import { hashPassword, verifyPassword } from "./password";
import { createSession } from "./session";

export const LOGIN_LIMITS = {
  /** Wrong tries for one login before it is locked... */
  failures: 5,
  /** ...for this long. The tries count within the same span. */
  minutes: 15,
  /** Wrong tries from one address within the same span, over all logins. A shared Wi-Fi stays well under it. */
  failuresPerIp: 50,
} as const;

const SPAN_MS = LOGIN_LIMITS.minutes * 60_000;

/** When a login opens again, from the times of its wrong tries. Null when it is not locked at `now`. */
export function lockedUntil(failures: Date[], now: Date): Date | null {
  const times = failures.map((d) => d.getTime()).sort((a, b) => a - b);
  let until = 0;
  for (let i = LOGIN_LIMITS.failures - 1; i < times.length; i++) {
    const last = times[i] ?? 0;
    const first = times[i - LOGIN_LIMITS.failures + 1] ?? 0;
    if (last - first <= SPAN_MS) until = last + SPAN_MS;
  }
  return until > now.getTime() ? new Date(until) : null;
}

export type LoginResult =
  | { ok: true; userId: number; token: string; expiresAt: Date }
  /** `blocked` only after the right password, so nobody else learns about it. */
  | { ok: false; error: "invalid" | "ambiguous_phone" | "blocked" }
  | { ok: false; error: "locked"; until: Date };

let dummyHash: Promise<string> | undefined;

/** Kept in memory only, so nobody can work out what was typed from the database. */
const secret = randomBytes(32);
/** For a login that matches no account. People sometimes type their password there, so it is not stored as typed. */
export const disguised = (typed: string) => `tidak-dikenal:${createHmac("sha256", secret).update(typed).digest("hex")}`;

/** A user ID or phone number as someone typed it. */
export const readLogin = (typed: string) => typed.trim().toLowerCase().slice(0, 100);

/** The accounts in use that `typed`, from `readLogin`, can mean. */
export const matchesLogin = (typed: string) =>
  and(looksLikePhone(typed) ? inArray(users.phone, phoneCandidates(typed)) : eq(users.username, typed), eq(users.active, true));

/** `login` is a user ID or a phone number. */
export async function logIn(
  db: Db,
  input: { login: string; password: string; ip: string; userAgent: string | null },
  now = new Date(),
): Promise<LoginResult> {
  const typed = readLogin(input.login);
  const matches = await db
    .select({ id: users.id, username: users.username, passwordHash: users.passwordHash, blockedAt: users.blockedAt })
    .from(users)
    .where(matchesLogin(typed))
    .limit(2);
  const account = matches.length === 1 ? matches[0] : undefined;
  const login = account?.username ?? disguised(typed);

  // Count this try as wrong before checking the password, so parallel tries cannot slip past the limit.
  const [attempt] = await db
    .insert(loginAttempts)
    .values({ login, ip: input.ip, outcome: "failed", createdAt: now })
    .returning({ id: loginAttempts.id });
  if (!attempt) throw new Error("Could not record the login attempt");
  const setOutcome = (outcome: "succeeded" | "blocked") =>
    db.update(loginAttempts).set({ outcome }).where(eq(loginAttempts.id, attempt.id));

  const earlier = and(lt(loginAttempts.id, attempt.id), eq(loginAttempts.outcome, "failed"));
  const forLogin = await db
    .select({ at: loginAttempts.createdAt })
    .from(loginAttempts)
    .where(and(earlier, eq(loginAttempts.login, login), gt(loginAttempts.createdAt, new Date(now.getTime() - 2 * SPAN_MS))));
  const forIp = await db
    .select({ at: loginAttempts.createdAt })
    .from(loginAttempts)
    .where(and(earlier, eq(loginAttempts.ip, input.ip), gt(loginAttempts.createdAt, new Date(now.getTime() - SPAN_MS))))
    .orderBy(desc(loginAttempts.createdAt))
    .limit(LOGIN_LIMITS.failuresPerIp);

  const ipUntil = forIp.length >= LOGIN_LIMITS.failuresPerIp ? new Date((forIp.at(-1)?.at ?? now).getTime() + SPAN_MS) : null;
  const until = lockedUntil(forLogin.map((f) => f.at), now) ?? ipUntil;
  if (until) {
    await setOutcome("blocked");
    return { ok: false, error: "locked", until };
  }

  if (matches.length > 1) return { ok: false, error: "ambiguous_phone" };

  // Hash even for an unknown login, so the answer takes as long as for a real one.
  dummyHash ??= hashPassword("tidak-ada-akun");
  const correct = await verifyPassword(input.password, account?.passwordHash ?? (await dummyHash));
  if (!account || !correct) return { ok: false, error: "invalid" };

  await setOutcome("succeeded");
  await clearFailures(db, login);
  if (account.blockedAt) return { ok: false, error: "blocked" };
  return { ok: true, userId: account.id, ...(await createSession(db, account.id, input.userAgent, now)) };
}

/** Unlocks a login at once. Used after a correct password and by an admin reset. */
export async function clearFailures(db: Db, username: string) {
  await db.delete(loginAttempts).where(and(eq(loginAttempts.login, username), eq(loginAttempts.outcome, "failed")));
}
