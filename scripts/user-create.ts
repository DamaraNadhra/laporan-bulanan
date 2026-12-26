import "./env";
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { randomPassword } from "@/lib/auth/default-password";
import { clearFailures } from "@/lib/auth/login";
import { hashPassword } from "@/lib/auth/password";
import { deleteUserSessions } from "@/lib/auth/session";
import { closeDb, getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

const { values } = parseArgs({
  options: { username: { type: "string" }, name: { type: "string" }, reset: { type: "boolean", default: false } },
});
const username = values.username?.trim().toLowerCase();
const name = values.name?.trim();

async function run(): Promise<string> {
  if (!username || (!name && !values.reset)) {
    throw new Error('Usage: --username admin --name "Admin", or --username admin --reset for a new password');
  }
  const db = getDb();
  const password = randomPassword();
  const passwordHash = await hashPassword(password);
  const [existing] = await db.select({ id: users.id, level: users.level }).from(users).where(eq(users.username, username));

  if (values.reset) {
    if (existing?.level !== "admin") throw new Error(`There is no admin called ${username}.`);
    await db.update(users).set({ passwordHash, mustChangePassword: true, active: true, blockedAt: null, updatedAt: new Date() }).where(eq(users.id, existing.id));
    await deleteUserSessions(db, existing.id);
    await clearFailures(db, username);
    return `New password for ${username}, shown once: ${password}`;
  }
  if (existing) throw new Error(`${username} already exists. Forgot the password? Use --reset.`);
  await db.insert(users).values({ username, name: name!, level: "admin", passwordHash });
  return `Admin ${username} created. Password, shown once: ${password}`;
}

try {
  console.log(await run());
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
await closeDb();
