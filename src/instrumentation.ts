/**
 * Runs once when the server starts. The container migrates itself; `SEED_DEMO_DATA` fills an empty database.
 * Then the scheduler starts, which sends WhatsApp messages and reminders.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.MIGRATE_ON_START === "true") {
    const { runMigrations } = await import("./lib/db/migrate");
    await runMigrations();
    if (process.env.SEED_DEMO_DATA === "true") {
      const { getDb } = await import("./lib/db/client");
      const { seedIfEmpty } = await import("./lib/seed");
      if (await seedIfEmpty(getDb())) console.log("Data contoh dibuat.");
    }
  }
  if (process.env.DATABASE_URL && process.env.SCHEDULER !== "off") {
    const { startScheduler } = await import("./lib/whatsapp/scheduler");
    startScheduler();
  }
}
