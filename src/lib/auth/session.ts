import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";
import { kelompok, sessions, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import type { Viewer } from "@/lib/permissions";

export const SESSION_COOKIE = "laporan_session";
export const SESSION_DAYS = 30;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(db: Db, userId: number, userAgent: string | null, now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId,
    userAgent: userAgent?.slice(0, 300) ?? null,
    createdAt: now,
    expiresAt,
  });
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
  return { token, expiresAt };
}

const VIEWER = {
  id: users.id,
  username: users.username,
  name: users.name,
  level: users.level,
  role: users.role,
  kelompokId: users.kelompokId,
  /** Needs `kelompok` joined. */
  desaId: sql<number | null>`coalesce(${users.desaId}, ${kelompok.desaId})`,
  mustChangePassword: users.mustChangePassword,
  language: users.language,
};
/** Who may use the app at all: not deregistered and not blocked. */
const inUse = and(eq(users.active, true), isNull(users.blockedAt));

/** The account as it is now, for something done in its name while nobody is signed in. Null when it may not sign in. */
export async function readAccount(db: Db, userId: number): Promise<Viewer | null> {
  const [row] = await db
    .select(VIEWER)
    .from(users)
    .leftJoin(kelompok, eq(kelompok.id, users.kelompokId))
    .where(and(eq(users.id, userId), inUse));
  return row ?? null;
}

/** The account behind a session cookie. Null when it is unknown, expired, or the account is switched off or blocked. */
export async function readSession(db: Db, token: string | undefined, now = new Date()): Promise<Viewer | null> {
  if (!token) return null;
  const [row] = await db
    .select(VIEWER)
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(kelompok, eq(kelompok.id, users.kelompokId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now), inUse))
    .limit(1);
  return row ?? null;
}

export async function deleteSession(db: Db, token: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

/** Signs a user out everywhere, except the session with `keepToken`. */
export async function deleteUserSessions(db: Db, userId: number, keepToken?: string) {
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), keepToken ? ne(sessions.tokenHash, hashToken(keepToken)) : undefined));
}
