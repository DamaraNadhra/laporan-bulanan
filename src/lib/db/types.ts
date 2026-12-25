import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/** Works for the real database, a transaction, and the in-memory database in tests. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
