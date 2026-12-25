import { and, asc, eq } from "drizzle-orm";
import { kelompok, type Kelompok } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError } from "@/lib/errors";
import { assertCanViewKelompok, kelompokScope, type Viewer } from "@/lib/permissions";

/** The kelompok this person may see, in display order. */
export async function listKelompok(db: Db, viewer: Viewer): Promise<Kelompok[]> {
  return db
    .select()
    .from(kelompok)
    .where(and(eq(kelompok.active, true), kelompokScope(viewer, kelompok.id)))
    .orderBy(asc(kelompok.sortOrder), asc(kelompok.name));
}

/** Throws NotFoundError when it does not exist or belongs to someone else. */
export async function getKelompok(db: Db, viewer: Viewer, by: { id: number } | { slug: string }): Promise<Kelompok> {
  const [row] = await db
    .select()
    .from(kelompok)
    .where("id" in by ? eq(kelompok.id, by.id) : eq(kelompok.slug, by.slug))
    .limit(1);
  if (!row) throw new NotFoundError("Tidak ditemukan.");
  assertCanViewKelompok(viewer, row.id);
  return row;
}
