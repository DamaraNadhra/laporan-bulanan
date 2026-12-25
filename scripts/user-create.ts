import "./env";
import { parseArgs } from "node:util";
import { randomPassword } from "@/lib/auth/default-password";
import { hashPassword } from "@/lib/auth/password";
import { closeDb, getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

const { values } = parseArgs({ options: { username: { type: "string" }, name: { type: "string" } } });
if (!values.username || !values.name) {
  console.error('Usage: pnpm user:create --username admin --name "Admin"');
  process.exit(1);
}

const password = randomPassword();
await getDb()
  .insert(users)
  .values({
    username: values.username.toLowerCase(),
    name: values.name,
    level: "admin",
    passwordHash: await hashPassword(password),
  });
console.log(`Admin ${values.username} created. Password, shown once: ${password}`);
await closeDb();
