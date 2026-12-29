import { eq } from "drizzle-orm";
import { users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { assertAllowed, canManageAccounts, type Viewer } from "@/lib/permissions";
import { clearFailures } from "./login";
import { hashPassword, verifyPassword } from "./password";
import { deleteUserSessions } from "./session";

export const MIN_PASSWORD_LENGTH = 8;

/** Throws with what is wrong with a password someone chose. */
export function checkNewPassword(password: string, username: string) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new RuleError("too_short", `Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.`);
  }
  if (password.length > 200) throw new RuleError("too_long", "Kata sandi baru terlalu panjang.");
  if (password.toLowerCase() === username) {
    throw new RuleError("is_username", "Kata sandi tidak boleh sama dengan user ID.");
  }
}

/** The signed-in person's own password. Signs them out on every other device. */
export async function changeOwnPassword(
  db: Db,
  viewer: Viewer,
  input: { current: string; next: string; sessionToken: string },
) {
  const [user] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, viewer.id));
  if (!user) throw new NotFoundError("Akun tidak ditemukan.");
  if (!(await verifyPassword(input.current, user.hash))) {
    throw new RuleError("wrong_password", "Kata sandi sekarang salah.");
  }
  checkNewPassword(input.next, viewer.username);
  if (input.next === input.current) throw new RuleError("same", "Kata sandi baru harus berbeda dari yang sekarang.");
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(input.next),
      mustChangePassword: false,
      passwordChangedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, viewer.id));
  await deleteUserSessions(db, viewer.id, input.sessionToken);
}

/** "Nanti saja" on the first-login question. Admin has to change it. */
export async function skipPasswordPrompt(db: Db, viewer: Viewer) {
  assertAllowed(viewer.level !== "admin");
  await db.update(users).set({ mustChangePassword: false, updatedAt: new Date() }).where(eq(users.id, viewer.id));
}

/** Admin gives someone a new password: signs them out, unlocks the login, and asks for a change at the next login. */
export async function resetPassword(db: Db, viewer: Viewer, userId: number, password: string) {
  assertAllowed(canManageAccounts(viewer));
  const [user] = await db
    .update(users)
    .set({ passwordHash: await hashPassword(password), mustChangePassword: true, updatedAt: new Date() })
    .where(eq(users.id, userId))
    .returning({ username: users.username });
  if (!user) throw new NotFoundError("Akun tidak ditemukan.");
  await deleteUserSessions(db, userId);
  await clearFailures(db, user.username);
}
