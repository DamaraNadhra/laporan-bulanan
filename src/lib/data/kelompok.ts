import { and, asc, count, eq, max, ne, sql } from "drizzle-orm";
import { kelompok, reports, users, type Kelompok } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { assertAllowed, assertCanViewKelompok, canManageAccounts, kelompokScope, type Viewer } from "@/lib/permissions";
import { TIMEZONES } from "@/lib/timezones";
import { record } from "./history";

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

/** `Sydney 1` becomes `sydney-1`, for user IDs and links. */
export function slugify(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** `desa` is taken by user IDs such as `ku-desa`, `baru` by a page address. */
const RESERVED = ["desa", "admin", "baru"];

export interface KelompokInput {
  name: string;
  timezone: string;
}

async function checkInput(db: Db, input: KelompokInput, self?: number) {
  const name = input.name.trim().replace(/\s+/g, " ");
  const slug = slugify(name);
  if (!slug || name.length > 40) throw new RuleError("name", "Tulis nama kelompok, paling panjang 40 huruf.");
  if (RESERVED.includes(slug)) throw new RuleError("reserved", `Nama "${name}" tidak bisa dipakai untuk kelompok.`);
  if (!TIMEZONES.some((t) => t.id === input.timezone)) throw new RuleError("timezone", "Pilih zona waktu.");
  const [same] = await db
    .select({ name: kelompok.name })
    .from(kelompok)
    .where(and(sql`(lower(${kelompok.name}) = ${name.toLowerCase()} or ${kelompok.slug} = ${slug})`, self ? ne(kelompok.id, self) : undefined));
  if (same) throw new RuleError("taken", `Sudah ada kelompok bernama ${same.name}.`);
  return { name, slug, timezone: input.timezone };
}

export async function createKelompok(db: Db, viewer: Viewer, input: KelompokInput): Promise<Kelompok> {
  assertAllowed(canManageAccounts(viewer));
  const values = await checkInput(db, input);
  return db.transaction(async (tx) => {
    const [last] = await tx.select({ n: max(kelompok.sortOrder) }).from(kelompok);
    const [row] = await tx.insert(kelompok).values({ ...values, sortOrder: (last?.n ?? -1) + 1 }).returning();
    if (!row) throw new Error("Kelompok could not be created");
    await record(tx, viewer, `menambah kelompok ${row.name}`);
    return row;
  });
}

/** No accounts, active or not, and no reports. */
export async function isUnused(db: Db, viewer: Viewer, id: number) {
  assertAllowed(canManageAccounts(viewer));
  const [people] = await db.select({ n: count() }).from(users).where(eq(users.kelompokId, id));
  const [filled] = await db.select({ n: count() }).from(reports).where(eq(reports.kelompokId, id));
  return !people?.n && !filled?.n;
}

/** Renames without changing user IDs or links, unless nothing uses them yet. */
export async function updateKelompok(db: Db, viewer: Viewer, id: number, input: KelompokInput): Promise<Kelompok> {
  assertAllowed(canManageAccounts(viewer));
  const before = await getKelompok(db, viewer, { id });
  const { slug, ...values } = await checkInput(db, input, id);
  const unused = await isUnused(db, viewer, id);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(kelompok)
      .set({ ...values, ...(unused && { slug }) })
      .where(eq(kelompok.id, id))
      .returning();
    if (!row) throw new NotFoundError("Tidak ditemukan.");
    if (row.name !== before.name) await record(tx, viewer, `mengganti nama kelompok ${before.name} menjadi ${row.name}`);
    if (row.timezone !== before.timezone) await record(tx, viewer, `mengganti zona waktu ${row.name}`, `Menjadi ${row.timezone}.`);
    return row;
  });
}

/** One place up or down in every list. */
export async function moveKelompok(db: Db, viewer: Viewer, id: number, by: -1 | 1) {
  assertAllowed(canManageAccounts(viewer));
  await db.transaction(async (tx) => {
    const order = (await tx.select().from(kelompok).orderBy(asc(kelompok.sortOrder), asc(kelompok.name)).for("update")).map((k) => k.id);
    const from = order.indexOf(id);
    if (from < 0) throw new NotFoundError("Tidak ditemukan.");
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    order.splice(to, 0, ...order.splice(from, 1));
    for (const [sortOrder, each] of order.entries()) await tx.update(kelompok).set({ sortOrder }).where(eq(kelompok.id, each));
  });
}

/** Only for one that was added by mistake. */
export async function deleteKelompok(db: Db, viewer: Viewer, id: number) {
  const row = await getKelompok(db, viewer, { id });
  if (!(await isUnused(db, viewer, id))) {
    throw new RuleError("in_use", `${row.name} sudah punya akun atau laporan, jadi tidak bisa dihapus.`);
  }
  await db.transaction(async (tx) => {
    await tx.delete(kelompok).where(eq(kelompok.id, id));
    await record(tx, viewer, `menghapus kelompok ${row.name}`);
  });
}
