import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

/**
 * The app with its own Postgres in `.data/`, without Docker. Each checkout has its own database and takes the
 * next free ports, so several can run side by side. Delete `.data/` to start over.
 *
 * `--production` runs what `next build` made, as on a server. `--wifi` also lets phones on the same Wi-Fi in: every
 * demo account shares one known password, so use it only on a network you trust.
 */
const production = process.argv.includes("--production");
const wifi = process.argv.includes("--wifi");
if (wifi && !production) throw new Error("--wifi needs the production build: pnpm start:local --wifi");
const address = wifi
  ? Object.values(os.networkInterfaces()).flat().find((a) => a?.family === "IPv4" && !a.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address))?.address
  : "localhost";
if (!address) throw new Error("This computer is not on a Wi-Fi or other local network.");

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

const answers = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = net.connect(port, "127.0.0.1", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });

/** Waits for a copy that is just stopping. One database can only be used by one copy at a time. */
async function others() {
  const lock = path.join(databaseDir, "postmaster.pid");
  const running = () => {
    try {
      return process.kill(Number(fs.readFileSync(lock, "utf8").split("\n")[0]), 0);
    } catch {
      return false;
    }
  };
  for (let i = 0; i < 20 && running(); i++) await new Promise((r) => setTimeout(r, 500));
  // After a crash the file stays, and its number may by now belong to another program. That one does not answer on the port.
  if (!running() || !(await answers(Number(fs.readFileSync(lock, "utf8").split("\n")[3])))) return;
  console.error("\nThe app is already running from this folder. Use that one, or stop it first with Ctrl+C in its terminal.\n");
  process.exit(1);
}

const isNew = !fs.existsSync(path.join(databaseDir, "PG_VERSION"));
if (isNew) await postgres.initialise();
await others();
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
process.env.WAHA_HOOK_URL = `http://127.0.0.1:${appPort}/api/whatsapp/incoming`;
process.env.APP_URL = `http://${address}:${appPort}`;
// Understands simple questions by their words, for nothing. With a key in the shell it is the real AI.
if (!process.env.ANTHROPIC_API_KEY) {
  const { startFakeAi } = await import("./fake-ai");
  process.env.ANTHROPIC_URL = (await startFakeAi()).url;
  process.env.ANTHROPIC_API_KEY = "fake";
}

console.log(`\nApp:      ${process.env.APP_URL}`);
console.log(`WhatsApp: ${waha.url}/fake shows what the fake would have sent`);
console.log(`Database: ${process.env.DATABASE_URL}`);
console.log(`Accounts: admin, pengurus-desatimur, penerobos-sydney1-a, ki-sydney1, ... Password: ${DEMO_PASSWORD}\n`);

const next = production ? startBuilt() : spawn("pnpm", ["exec", "next", "dev", "--hostname", "127.0.0.1", "--port", String(appPort)], { stdio: "inherit", env: process.env });

/** The server the Docker image runs, with the same files beside it. */
function startBuilt() {
  const built = path.resolve(".next/standalone");
  fs.cpSync(".next/static", path.join(built, ".next/static"), { recursive: true });
  fs.cpSync("public", path.join(built, "public"), { recursive: true });
  const env = {
    ...process.env,
    NODE_ENV: "production" as const,
    PORT: String(appPort),
    HOSTNAME: wifi ? "0.0.0.0" : "127.0.0.1",
    COOKIE_SECURE: "false",
    STORAGE_DIR: path.resolve(process.env.STORAGE_DIR || ".data/files"),
    PHOTO_MODELS: path.resolve(process.env.PHOTO_MODELS || "models"),
  };
  return spawn(process.execPath, [path.join(built, "server.js")], { stdio: "inherit", env });
}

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
process.on("SIGHUP", () => stop(0));
