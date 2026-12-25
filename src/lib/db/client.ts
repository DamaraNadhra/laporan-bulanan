import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import type { Db } from "./types";

const store = globalThis as unknown as { __laporanDb?: Db; __laporanSql?: postgres.Sql };

export function getDb(): Db {
  if (!store.__laporanDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    store.__laporanSql = postgres(url, { max: 10 });
    store.__laporanDb = drizzle(store.__laporanSql, { schema }) as unknown as Db;
  }
  return store.__laporanDb;
}

export async function closeDb() {
  await store.__laporanSql?.end();
  store.__laporanSql = undefined;
  store.__laporanDb = undefined;
}
