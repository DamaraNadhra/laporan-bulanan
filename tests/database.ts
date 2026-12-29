import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    migratedDatabase: string;
  }
}

/** Runs every migration once, before the tests. `testDb` gives each test its own copy of the result. */
export default async function setup(project: TestProject) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "laporan-database-"));
  const file = path.join(folder, "migrated.tar");
  const build = async () => {
    // Small, because every test copies it. The memory Postgres would keep for itself is 128 MB by default, its log files 16 MB.
    const pg = new PGlite({ postgresqlconf: ["shared_buffers=16MB"], initDbStartParams: ["--wal-segsize=1"] });
    await migrate(drizzle(pg), { migrationsFolder: path.resolve(import.meta.dirname, "../drizzle") });
    const dump = await pg.dumpDataDir("none");
    fs.writeFileSync(file, Buffer.from(await dump.arrayBuffer()));
    await pg.close();
  };
  await build();
  project.provide("migratedDatabase", file);
  project.onTestsRerun(build);
  return () => fs.rmSync(folder, { recursive: true });
}
