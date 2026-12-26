import { getDb } from "@/lib/db/client";
import { runMigrations } from "@/lib/db/migrate";
import { refuseDemoAccounts, seedIfEmpty } from "@/lib/seed";
import { startScheduler } from "@/lib/whatsapp/scheduler";

/**
 * The container migrates itself. `SEED_DEMO_DATA=true` then fills an empty database with demo data, and `never`, for a
 * real server, refuses to run with it. Last comes the scheduler, which sends WhatsApp messages and reminders.
 */
export async function start() {
  if (process.env.MIGRATE_ON_START === "true") {
    try {
      await runMigrations();
      if (process.env.SEED_DEMO_DATA === "true" && (await seedIfEmpty(getDb()))) console.log("Data contoh dibuat.");
      if (process.env.SEED_DEMO_DATA === "never") await refuseDemoAccounts(getDb());
    } catch (error) {
      // Next would keep running and answer every page with an error. Docker starts a stopped container again, which is
      // what helps when the database was not up yet after a reboot.
      console.error("The app cannot start.", error);
      process.exit(1);
    }
  }
  if (process.env.DATABASE_URL && process.env.SCHEDULER !== "off") startScheduler();
}
