import { both } from "@/lib/language";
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
    throw new RuleError("too_short", both(`Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.`, `The new password needs at least ${MIN_PASSWORD_LENGTH} characters.`));
  }
  if (password.length > 200) throw new RuleError("too_long", both("Kata sandi baru terlalu panjang.", "The new password is too long."));
  if (password.toLowerCase() === username) {
    throw new RuleError("is_username", both("Kata sandi tidak boleh sama dengan user ID.", "The password cannot be the same as the user ID."));
  }
}

/** The signed-in person's own password. Signs them out on every other device. */
export async function changeOwnPassword(
  db: Db,
  viewer: Viewer,
  input: { current: string; next: string; sessionToken: string },
) {
  const [user] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, viewer.id));
  if (!user) throw new NotFoundError(both("Akun tidak ditemukan.", "Account not found."));
  if (!(await verifyPassword(input.current, user.hash))) {
    throw new RuleError("wrong_password", both("Kata sandi sekarang salah.", "The current password is wrong."));
  }
  checkNewPassword(input.next, viewer.username);
  if (input.next === input.current) throw new RuleError("same", both("Kata sandi baru harus berbeda dari yang sekarang.", "The new password must be different from the current one."));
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
  if (!user) throw new NotFoundError(both("Akun tidak ditemukan.", "Account not found."));
  await deleteUserSessions(db, userId);
  await clearFailures(db, user.username);
}
