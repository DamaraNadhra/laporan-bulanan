import "./env";
import { closeDb, getDb } from "@/lib/db/client";
import { runMigrations } from "@/lib/db/migrate";
import { refuseDemoAccounts } from "@/lib/seed";

await runMigrations();
if (process.env.SEED_DEMO_DATA === "never") await refuseDemoAccounts(getDb());
console.log("Migrations applied.");
await closeDb();
