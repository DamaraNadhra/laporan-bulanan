import { both } from "@/lib/language";
import { and, asc, count, eq, max, ne, or, sql } from "drizzle-orm";
import { desa, kelompok, notulen, users, type Desa } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { assertAllowed, canManageAccounts, canOpenDesa, canViewDesa, desaScope, type Viewer } from "@/lib/permissions";
import { slugify } from "@/lib/slug";
import { record } from "./history";

/** The desa this person belongs to, or every desa for admin, in display order. */
export async function listDesa(db: Db, viewer: Viewer): Promise<Desa[]> {
  return db.select().from(desa).where(desaScope(viewer, desa.id)).orderBy(asc(desa.sortOrder), asc(desa.name));
}

/** The desa whose pages to show: the one asked for, otherwise the person's own, or the first for admin. NotFoundError for another desa. */
export async function openDesa(db: Db, viewer: Viewer, by: { id: number } | { slug: string } | null): Promise<Desa> {
  assertAllowed(canViewDesa(viewer));
  const all = await listDesa(db, viewer);
  const found = by === null ? all[0] : all.find((d) => ("id" in by ? d.id === by.id : d.slug === by.slug));
  if (!found || !canOpenDesa(viewer, found.id)) throw new NotFoundError(both("Desa tidak ditemukan.", "Desa not found."));
  return found;
}

/** The desa as it stands in this person's addresses: only for admin, and only when there are several. */
export async function chosenDesa(db: Db, viewer: Viewer, desa: Desa): Promise<string | undefined> {
  return (await listDesa(db, viewer)).length > 1 ? desa.slug : undefined;
}

/** The desa something new belongs to. Without a choice that is the person's own, or the only one there is. */
export async function pickDesa(db: Db, viewer: Viewer, id: number | null | undefined): Promise<Desa> {
  const all = await listDesa(db, viewer);
  const found = id == null ? (all.length === 1 ? all[0] : undefined) : all.find((d) => d.id === id);
  if (!found) throw new RuleError("desa", all.length ? both("Pilih desanya.", "Choose the desa.") : both("Tambah desa dulu.", "Add a desa first."));
  return found;
}

/** `Barat` becomes `Desa Barat`, so its user IDs never look like those of a kelompok. */
async function checkName(db: Db, input: string, self?: number) {
  const typed = input.trim().replace(/\s+/g, " ").replace(/^desa(?=\s|$)\s*/i, "");
  const name = `Desa ${typed.charAt(0).toUpperCase()}${typed.slice(1)}`;
  if (!slugify(typed) || name.length > 40) throw new RuleError("name", both("Tulis nama desa, paling panjang 40 huruf.", "Write the name of the desa, 40 letters at most."));
  const slug = slugify(name);
  const [same] = await db
    .select({ name: desa.name })
    .from(desa)
    .where(and(or(sql`lower(${desa.name}) = ${name.toLowerCase()}`, eq(desa.slug, slug)), self ? ne(desa.id, self) : undefined));
  if (same) throw new RuleError("taken", both(`${same.name} sudah ada.`, `${same.name} already exists.`));
  return { name, slug };
}

export async function createDesa(db: Db, viewer: Viewer, name: string): Promise<Desa> {
  assertAllowed(canManageAccounts(viewer));
  const values = await checkName(db, name);
  return db.transaction(async (tx) => {
    const [last] = await tx.select({ n: max(desa.sortOrder) }).from(desa);
    const [row] = await tx.insert(desa).values({ ...values, sortOrder: (last?.n ?? -1) + 1 }).returning();
    if (!row) throw new Error("Desa could not be created");
    await record(tx, viewer, "menambah {}", [row.name]);
    return row;
  });
}

/** No kelompok, accounts or notulen. */
export async function isDesaUnused(db: Db, viewer: Viewer, id: number) {
  assertAllowed(canManageAccounts(viewer));
  const [places] = await db.select({ n: count() }).from(kelompok).where(eq(kelompok.desaId, id));
  const [people] = await db.select({ n: count() }).from(users).where(eq(users.desaId, id));
  const [files] = await db.select({ n: count() }).from(notulen).where(eq(notulen.desaId, id));
  return !places?.n && !people?.n && !files?.n;
}

/** Renames without changing user IDs, unless nothing uses it yet. */
export async function updateDesa(db: Db, viewer: Viewer, id: number, name: string): Promise<Desa> {
  assertAllowed(canManageAccounts(viewer));
  const before = await openDesa(db, viewer, { id });
  const values = await checkName(db, name, id);
  const unused = await isDesaUnused(db, viewer, id);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(desa)
      .set({ name: values.name, ...(unused && { slug: values.slug }) })
      .where(eq(desa.id, id))
      .returning();
    if (!row) throw new NotFoundError(both("Desa tidak ditemukan.", "Desa not found."));
    if (row.name !== before.name) await record(tx, viewer, "mengganti nama {} menjadi {}", [before.name, row.name]);
    return row;
  });
}

/** Only for one that was added by mistake. */
export async function deleteDesa(db: Db, viewer: Viewer, id: number) {
  assertAllowed(canManageAccounts(viewer));
  const row = await openDesa(db, viewer, { id });
  if (!(await isDesaUnused(db, viewer, id))) {
    throw new RuleError("in_use", both(`${row.name} sudah punya kelompok, akun, atau notulen, jadi tidak bisa dihapus.`, `${row.name} already has kelompok, accounts or notulen, so it cannot be deleted.`));
  }
  await db.transaction(async (tx) => {
    await tx.delete(desa).where(eq(desa.id, id));
    await record(tx, viewer, "menghapus {}", [row.name]);
  });
}
