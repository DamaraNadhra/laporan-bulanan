import { both } from "@/lib/language";
import { and, asc, count, eq, getTableColumns, max, ne, sql } from "drizzle-orm";
import { desa, kelompok, reports, users, type Kelompok } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { assertAllowed, assertCanViewKelompok, canManageAccounts, kelompokScope, type Viewer } from "@/lib/permissions";
import { slugify } from "@/lib/slug";
import { TIMEZONES } from "@/lib/timezones";
import { pickDesa } from "./desa-list";
import { note, record } from "./history";

/** The kelompok this person may see, in display order: by desa, then as admin ordered them. */
export async function listKelompok(db: Db, viewer: Viewer): Promise<Kelompok[]> {
  return db
    .select(getTableColumns(kelompok))
    .from(kelompok)
    .innerJoin(desa, eq(desa.id, kelompok.desaId))
    .where(and(eq(kelompok.active, true), kelompokScope(viewer, kelompok.id)))
    .orderBy(asc(desa.sortOrder), asc(desa.name), asc(kelompok.sortOrder), asc(kelompok.name));
}

/** Throws NotFoundError when it does not exist or belongs to someone else. */
export async function getKelompok(db: Db, viewer: Viewer, by: { id: number } | { slug: string }): Promise<Kelompok> {
  const [row] = await db
    .select()
    .from(kelompok)
    .where("id" in by ? eq(kelompok.id, by.id) : eq(kelompok.slug, by.slug))
    .limit(1);
  if (!row) throw new NotFoundError();
  assertCanViewKelompok(viewer, row);
  return row;
}

export { slugify };

/** `desa` starts the end of user IDs such as `ku-desa-timur`, `baru` is a page address. */
const isReserved = (slug: string) => /^(desa(-.*)?|admin|baru)$/.test(slug);

export interface KelompokInput {
  name: string;
  timezone: string;
  /** May be left out for a new one while there is one desa, and for one that stays where it is. */
  desaId?: number | null;
}

async function checkInput(db: Db, input: KelompokInput, self?: number) {
  const name = input.name.trim().replace(/\s+/g, " ");
  const slug = slugify(name);
  if (!slug || name.length > 40) throw new RuleError("name", both("Tulis nama kelompok, paling panjang 40 huruf.", "Write the name of the kelompok, 40 letters at most."));
  if (isReserved(slug)) throw new RuleError("reserved", both(`Nama "${name}" tidak bisa dipakai untuk kelompok.`, `The name "${name}" cannot be used for a kelompok.`));
  if (!TIMEZONES.some((t) => t.id === input.timezone)) throw new RuleError("timezone", both("Pilih zona waktu.", "Choose a time zone."));
  const [same] = await db
    .select({ name: kelompok.name })
    .from(kelompok)
    .where(and(sql`(lower(${kelompok.name}) = ${name.toLowerCase()} or ${kelompok.slug} = ${slug})`, self ? ne(kelompok.id, self) : undefined));
  if (same) throw new RuleError("taken", both(`Sudah ada kelompok bernama ${same.name}.`, `There is already a kelompok called ${same.name}.`));
  return { name, slug, timezone: input.timezone };
}

export async function createKelompok(db: Db, viewer: Viewer, input: KelompokInput): Promise<Kelompok> {
  assertAllowed(canManageAccounts(viewer));
  const values = await checkInput(db, input);
  const { id: desaId } = await pickDesa(db, viewer, input.desaId);
  return db.transaction(async (tx) => {
    const [last] = await tx.select({ n: max(kelompok.sortOrder) }).from(kelompok).where(eq(kelompok.desaId, desaId));
    const [row] = await tx.insert(kelompok).values({ ...values, desaId, sortOrder: (last?.n ?? -1) + 1 }).returning();
    if (!row) throw new Error("Kelompok could not be created");
    await record(tx, viewer, "menambah kelompok {}", [row.name]);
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

/** Renames without changing user IDs or links, unless nothing uses them yet. Moved to another desa, it takes all its reports along. */
export async function updateKelompok(db: Db, viewer: Viewer, id: number, input: KelompokInput): Promise<Kelompok> {
  assertAllowed(canManageAccounts(viewer));
  const before = await getKelompok(db, viewer, { id });
  const { slug, ...values } = await checkInput(db, input, id);
  const unused = await isUnused(db, viewer, id);
  const to = input.desaId && input.desaId !== before.desaId ? await pickDesa(db, viewer, input.desaId) : null;
  return db.transaction(async (tx) => {
    const [last] = to ? await tx.select({ n: max(kelompok.sortOrder) }).from(kelompok).where(eq(kelompok.desaId, to.id)) : [];
    const [row] = await tx
      .update(kelompok)
      .set({ ...values, ...(unused && { slug }), ...(to && { desaId: to.id, sortOrder: (last?.n ?? -1) + 1 }) })
      .where(eq(kelompok.id, id))
      .returning();
    if (!row) throw new NotFoundError();
    if (row.name !== before.name) await record(tx, viewer, "mengganti nama kelompok {} menjadi {}", [before.name, row.name]);
    if (to) await record(tx, viewer, "memindahkan {} ke {}", [row.name, to.name]);
    if (row.timezone !== before.timezone) await record(tx, viewer, "mengganti zona waktu {}", [row.name], note("Menjadi {}.", row.timezone));
    return row;
  });
}

/** One place up or down within its desa, in every list. */
export async function moveKelompok(db: Db, viewer: Viewer, id: number, by: -1 | 1) {
  assertAllowed(canManageAccounts(viewer));
  await db.transaction(async (tx) => {
    const [moved] = await tx.select({ desaId: kelompok.desaId }).from(kelompok).where(eq(kelompok.id, id));
    if (!moved) throw new NotFoundError();
    const order = (
      await tx.select().from(kelompok).where(eq(kelompok.desaId, moved.desaId)).orderBy(asc(kelompok.sortOrder), asc(kelompok.name)).for("update")
    ).map((k) => k.id);
    const from = order.indexOf(id);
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
    throw new RuleError("in_use", both(`${row.name} sudah punya akun atau laporan, jadi tidak bisa dihapus.`, `${row.name} already has accounts or reports, so it cannot be deleted.`));
  }
  await db.transaction(async (tx) => {
    await tx.delete(kelompok).where(eq(kelompok.id, id));
    await record(tx, viewer, "menghapus kelompok {}", [row.name]);
  });
}
