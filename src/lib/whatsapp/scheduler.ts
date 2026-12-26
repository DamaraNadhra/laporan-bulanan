import { getDb } from "@/lib/db/client";
import { recoverPhotos } from "@/lib/data/photos";
import { getWhatsApp } from "./client";
import { dispatch } from "./dispatch";
import { queueReminders } from "./notices";

const EVERY_MS = 20_000;
const store = globalThis as unknown as { __laporanScheduler?: boolean };

/** Everything the app does by itself. What was missed while it was off is picked up from the database. */
export async function tick() {
  const jobs = { reminders: () => queueReminders(getDb()), messages: () => dispatch(getDb(), getWhatsApp()), photos: () => recoverPhotos(getDb()) };
  for (const [name, job] of Object.entries(jobs)) {
    try {
      await job();
    } catch (error) {
      console.error(`Scheduler: ${name} failed, trying again shortly.`, error);
    }
  }
}

/** Sends what was just queued without waiting for the next round. For `after()` in an action. */
export async function sendSoon() {
  if (process.env.SCHEDULER === "off") return;
  await dispatch(getDb(), getWhatsApp()).catch((error) => console.error("WhatsApp messages wait for the next round.", error));
}

/** The same for someone who waits for the answer on screen, but not longer than this: other messages may go first, each with a pause. */
export async function sendWithin(ms: number) {
  await Promise.race([sendSoon(), new Promise((done) => setTimeout(done, ms))]);
}

/** Runs inside the app's own server process, so it needs no cron service. Several copies of the app may run it at once. */
export function startScheduler() {
  if (store.__laporanScheduler) return;
  store.__laporanScheduler = true;
  const loop = async () => {
    await tick();
    setTimeout(loop, EVERY_MS).unref();
  };
  setTimeout(loop, 3_000).unref();
}
