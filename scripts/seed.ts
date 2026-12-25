import "./env";
import { closeDb, getDb } from "@/lib/db/client";
import { DEMO_PASSWORD, seedIfEmpty } from "@/lib/seed";

const seeded = await seedIfEmpty(getDb());
console.log(seeded ? `Demo data added. Every account's password is ${DEMO_PASSWORD}.` : "The database already has accounts, nothing added.");
await closeDb();
