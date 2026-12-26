import { expect, it } from "vitest";
import { hashPassword } from "@/lib/auth/password";
import { users } from "@/lib/db/schema";
import { refuseDemoAccounts, seedIfEmpty } from "@/lib/seed";
import { testDb } from "./helpers";

it("a real server refuses a database with demo accounts", async () => {
  const db = await testDb();
  await expect(refuseDemoAccounts(db)).resolves.toBeUndefined();
  await seedIfEmpty(db);
  await expect(refuseDemoAccounts(db)).rejects.toThrow("demo accounts");
});

it("a real person whose name starts the same way is fine", async () => {
  const db = await testDb();
  const passwordHash = await hashPassword("sandi-untuk-tes");
  await db.insert(users).values({ username: "contoh", name: "Contoh Nama", level: "admin", passwordHash });
  await expect(refuseDemoAccounts(db)).resolves.toBeUndefined();
});
