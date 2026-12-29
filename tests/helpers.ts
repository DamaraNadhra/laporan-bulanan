import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import { inject, onTestFinished, TestRunner } from "vitest";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import type { Viewer } from "@/lib/permissions";
import { emptyFigures, type ReportFigures } from "@/lib/report/types";
import type { ReportPatch } from "@/lib/data/reports";

let migrated: Blob | undefined;

/** An empty in-memory Postgres with every migration applied: a copy of the one `database.ts` made. */
export async function testDb(): Promise<Db> {
  migrated ??= new Blob([fs.readFileSync(inject("migratedDatabase"))]);
  const pg = new PGlite({ loadDataDir: migrated });
  await pg.waitReady;
  if (TestRunner.getCurrentTest()) onTestFinished(() => pg.close());
  return drizzle(pg, { schema }) as unknown as Db;
}

/** What a KI draws: a line and a cross stroke. */
export const SIGNATURE = [[100, 300, 300, 120, 500, 320, 800, 200], [150, 400, 850, 380]];

const NO_LOGIN = "not-a-hash";

type Who = Pick<Viewer, "level" | "role"> & { kelompokId?: number; desaId?: number; phone?: string; passwordHash?: string; mustChangePassword?: boolean };

export async function addUser(db: Db, username: string, who: Who): Promise<Viewer> {
  const [place] = who.kelompokId
    ? await db.select({ id: schema.kelompok.desaId }).from(schema.kelompok).where(eq(schema.kelompok.id, who.kelompokId))
    : who.level === "desa" && !who.desaId
      ? await db.select({ id: schema.desa.id }).from(schema.desa).limit(1)
      : [];
  const [user] = await db
    .insert(schema.users)
    .values({
      username,
      name: username,
      passwordHash: NO_LOGIN,
      mustChangePassword: false,
      ...who,
      desaId: who.level === "desa" ? (who.desaId ?? place?.id) : null,
    })
    .returning();
  if (!user) throw new Error("no user");
  const { id, name, level, role, kelompokId, mustChangePassword } = user;
  return { id, username, name, level, role, kelompokId, desaId: user.desaId ?? place?.id ?? null, mustChangePassword };
}

/** One desa with two kelompok, everyone who works in the first, a penerobos in the second, desa and admin. */
export async function testWorld() {
  const db = await testDb();
  const [place] = await db.insert(schema.desa).values({ slug: "desa", name: "Desa Timur" }).returning();
  if (!place) throw new Error("no desa");
  const rows = await db
    .insert(schema.kelompok)
    .values([
      { desaId: place.id, slug: "satu", name: "Satu", timezone: "Australia/Sydney", sortOrder: 1, createdAt: new Date("2026-01-01") },
      { desaId: place.id, slug: "dua", name: "Dua", timezone: "Pacific/Auckland", sortOrder: 2, createdAt: new Date("2026-01-01") },
    ])
    .returning();
  const [satu, dua] = rows;
  if (!satu || !dua) throw new Error("no kelompok");
  const own = (role: Viewer["role"], kelompokId = satu.id) => ({ level: "kelompok" as const, role, kelompokId });
  return {
    db,
    desaId: place.id,
    satu,
    dua,
    penerobos: await addUser(db, "penerobos-satu", own("penerobos")),
    ki: await addUser(db, "imam-satu", own("ki")),
    ku: await addUser(db, "ku-satu", own("ku")),
    penerobosDua: await addUser(db, "penerobos-dua", own("penerobos", dua.id)),
    kiDua: await addUser(db, "imam-dua", own("ki", dua.id)),
    desa: await addUser(db, "pengurus-desa", { level: "desa", role: "pengurus" }),
    admin: await addUser(db, "admin", { level: "admin", role: null }),
  };
}

export const reportRow = async (db: Db, kelompokId: number) =>
  (await db.select().from(schema.reports).where(eq(schema.reports.kelompokId, kelompokId)))[0];

export function figures(part: Partial<ReportFigures> = {}): ReportFigures {
  return { ...emptyFigures(), ...part };
}

export const COMPLETE = {
  totalJamaah: 200,
  hadirPct: 80,
  terlambatPct: 5,
  izinPct: 10,
  tanpaKeteranganPct: 5,
  wajibInfaq: 150,
  infaqPct: 90,
  dewasaLaki: 70,
  dewasaWanita: 72,
  generus: 40,
  balita: 18,
  pembangunan: { none: false, points: ["Cat selesai."] },
  kendala: { none: true, points: [] },
  usulan: { none: true, points: [] },
} satisfies ReportPatch;
