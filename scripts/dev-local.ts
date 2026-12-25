import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

/**
 * The app with its own Postgres in `.data/`, without Docker. Each checkout has its own database and takes the
 * next free ports, so several can run side by side. Delete `.data/` to start over.
 */
async function freePort(from: number): Promise<number> {
  const free = await new Promise<boolean>((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen(from, "127.0.0.1", () => server.close(() => resolve(true)));
  });
  return free ? from : freePort(from + 1);
}

const databaseDir = path.resolve(".data/postgres");
const dbPort = await freePort(Number(process.env.POSTGRES_PORT ?? 5470));
const appPort = await freePort(Number(process.env.APP_PORT ?? 3100));

const postgres = new EmbeddedPostgres({
  databaseDir,
  port: dbPort,
  user: "laporan",
  password: "laporan",
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
  onLog: () => {},
  onError: (message) => message && console.error(message),
});

const isNew = !fs.existsSync(path.join(databaseDir, "PG_VERSION"));
if (isNew) await postgres.initialise();
await postgres.start();
if (isNew) await postgres.createDatabase("laporan");

process.env.DATABASE_URL = `postgres://laporan:laporan@127.0.0.1:${dbPort}/laporan`;
const { runMigrations } = await import("@/lib/db/migrate");
const { closeDb, getDb } = await import("@/lib/db/client");
const { DEMO_PASSWORD, seedIfEmpty } = await import("@/lib/seed");
await runMigrations();
await seedIfEmpty(getDb());
await closeDb();

// Photos are held for admin without the model, so an offline computer can still start.
await import("./photo-model.mjs" as string).catch((error) => console.error("The photo model could not be downloaded:", String(error)));

// Never a real WhatsApp from here, whatever is set in the shell. `POST /fake {"status":"WORKING"}` pretends a number was linked.
const { startFakeWaha } = await import("./fake-waha");
const waha = await startFakeWaha({ port: await freePort(Number(process.env.FAKE_WAHA_PORT ?? 3180)) });
process.env.WAHA_URL = waha.url;
process.env.WAHA_API_KEY = waha.apiKey;
process.env.APP_URL = `http://localhost:${appPort}`;

console.log(`\nApp:      http://localhost:${appPort}`);
console.log(`WhatsApp: ${waha.url}/fake shows what the fake would have sent`);
console.log(`Database: ${process.env.DATABASE_URL}`);
console.log(`Accounts: admin, pengurus-desa, penerobos-sydney-1, imam-sydney-1, ... Password: ${DEMO_PASSWORD}\n`);

const next = spawn("pnpm", ["exec", "next", "dev", "--hostname", "127.0.0.1", "--port", String(appPort)], { stdio: "inherit", env: process.env });
let stopping = false;
async function stop(code: number) {
  if (stopping) return;
  stopping = true;
  next.kill();
  await postgres.stop();
  process.exit(code);
}
next.on("exit", (code) => stop(code ?? 0));
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
