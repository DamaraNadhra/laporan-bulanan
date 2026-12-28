import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { resetPassword } from "@/lib/auth/account";
import { countAccounts } from "@/lib/data/account";
import { getKelompok, listKelompok } from "@/lib/data/kelompok";
import { changeReport, getEarlierReport, getReport, listReportEvents, listReports, saveReport } from "@/lib/data/reports";
import { notulen, reports, users } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import {
  canManageAccounts,
  canManagePeriods,
  canManageSettings,
  canUploadNotulen,
  canViewDesa,
  canViewNotulen,
  kelompokScope,
  notulenScope,
} from "@/lib/permissions";
import { setSetting } from "@/lib/settings";
import { COMPLETE, reportRow, SIGNATURE, testWorld } from "./helpers";

const month = { year: 2027, month: 3 };
const now = new Date("2027-04-02T00:00:00Z");
let w: Awaited<ReturnType<typeof testWorld>>;
let satu: { kelompokId: number; month: typeof month };
let dua: typeof satu;

beforeAll(async () => {
  w = await testWorld();
  satu = { kelompokId: w.satu.id, month };
  dua = { kelompokId: w.dua.id, month };
  await saveReport(w.db, w.penerobos, satu, COMPLETE, now);
  await saveReport(w.db, w.penerobosDua, dua, { ...COMPLETE, totalJamaah: 77 }, now);
});

describe("another kelompok's data", () => {
  it("looks like it does not exist, for every role in a kelompok", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku]) {
      await expect(getReport(w.db, viewer, dua, now)).rejects.toThrow(NotFoundError);
      await expect(getEarlierReport(w.db, viewer, dua, 1, now)).rejects.toThrow(NotFoundError);
      await expect(listReportEvents(w.db, viewer, dua, now)).rejects.toThrow(NotFoundError);
      await expect(getKelompok(w.db, viewer, { slug: "dua" })).rejects.toThrow(NotFoundError);
      await expect(getKelompok(w.db, viewer, { id: w.dua.id })).rejects.toThrow(NotFoundError);
    }
  });

  it("stays out of lists", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku]) {
      expect((await listReports(w.db, viewer, month, now)).map((r) => r.kelompok.slug)).toEqual(["satu"]);
      expect((await listKelompok(w.db, viewer)).map((k) => k.slug)).toEqual(["satu"]);
      const rows = await w.db.select().from(reports).where(and(kelompokScope(viewer, reports.kelompokId)));
      expect(rows.map((r) => r.kelompokId)).toEqual([w.satu.id]);
    }
  });

  it("cannot be changed", async () => {
    const before = await reportRow(w.db, w.dua.id);
    await expect(saveReport(w.db, w.penerobos, dua, { totalJamaah: 1 }, now)).rejects.toThrow(NotFoundError);
    await expect(changeReport(w.db, w.penerobos, dua, { type: "submit" }, { now })).rejects.toThrow(NotFoundError);
    await expect(changeReport(w.db, w.ki, dua, { type: "approve", revision: 2, signature: SIGNATURE }, { now })).rejects.toThrow(NotFoundError);
    expect(await reportRow(w.db, w.dua.id)).toEqual(before);
  });

  it("gives no list at all to a kelompok account without a kelompok", async () => {
    const broken = { ...w.penerobos, kelompokId: null };
    expect(await listKelompok(w.db, broken)).toEqual([]);
  });
});

describe("filling in", () => {
  it("is for penerobos and KU, not for KI, desa or admin", async () => {
    await expect(saveReport(w.db, w.ku, satu, { totalJamaah: 200 }, now)).resolves.toBeTruthy();
    for (const viewer of [w.ki, w.desa, w.admin]) {
      await expect(saveReport(w.db, viewer, satu, { totalJamaah: 1 }, now)).rejects.toThrow(ForbiddenError);
    }
  });

  it("leaves sending to the penerobos", async () => {
    for (const viewer of [w.ki, w.ku, w.desa, w.admin]) {
      await expect(changeReport(w.db, viewer, satu, { type: "submit" }, { now })).rejects.toThrow(ForbiddenError);
    }
  });
});

describe("approval", () => {
  it("is only for this kelompok's KI, and desa sees figures only while it is approved", async () => {
    const sent = await changeReport(w.db, w.penerobos, satu, { type: "submit" }, { now });
    const approve = { type: "approve", revision: sent.revision, signature: SIGNATURE } as const;
    for (const viewer of [w.penerobos, w.ku, w.desa, w.admin]) {
      await expect(changeReport(w.db, viewer, satu, approve, { now })).rejects.toThrow(ForbiddenError);
      await expect(
        changeReport(w.db, viewer, satu, { type: "return", revision: sent.revision, note: "x" }, { now }),
      ).rejects.toThrow(ForbiddenError);
    }
    await expect(changeReport(w.db, w.kiDua, satu, approve, { now })).rejects.toThrow(NotFoundError);

    const waiting = await getReport(w.db, w.desa, satu, now);
    expect(waiting).toMatchObject({ state: "submitted", figures: null, progress: { done: 6 } });
    expect((await getReport(w.db, w.admin, satu, now)).figures?.totalJamaah).toBe(200);

    await changeReport(w.db, w.ki, satu, approve, { now });
    expect((await getReport(w.db, w.desa, satu, now)).figures?.totalJamaah).toBe(200);
    const list = await listReports(w.db, w.desa, month, now);
    expect(list.map((r) => [r.kelompok.slug, r.figures === null])).toEqual([
      ["satu", false],
      ["dua", true],
    ]);

    await changeReport(w.db, w.admin, satu, { type: "reopen" }, { now });
    expect((await getReport(w.db, w.desa, satu, now)).figures).toBeNull();
  });

  it("keeps the KI's note and the history inside the kelompok", async () => {
    const sent = await changeReport(w.db, w.penerobos, satu, { type: "submit" }, { now });
    await changeReport(w.db, w.ki, satu, { type: "return", revision: sent.revision, note: "Cek lagi" }, { now });
    expect((await getReport(w.db, w.penerobos, satu, now)).returnNote).toBe("Cek lagi");
    expect((await getReport(w.db, w.desa, satu, now)).returnNote).toBeNull();
    await expect(listReportEvents(w.db, w.desa, satu, now)).rejects.toThrow(ForbiddenError);
    expect((await listReportEvents(w.db, w.ki, satu, now)).at(-1)).toMatchObject({ type: "returned", note: "Cek lagi" });
  });
});

describe("admin only", () => {
  it("unlocks", async () => {
    const later = new Date("2027-06-01T00:00:00Z");
    for (const viewer of [w.penerobosDua, w.kiDua, w.desa]) {
      await expect(changeReport(w.db, viewer, dua, { type: "reopen" }, { now: later })).rejects.toThrow(ForbiddenError);
    }
    const open = await changeReport(w.db, w.admin, dua, { type: "reopen", note: "Diminta" }, { now: later });
    expect(open.state).toBe("reopened");
  });

  it("manages accounts, deadlines and settings", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku, w.desa]) {
      expect([canManageAccounts(viewer), canManagePeriods(viewer), canManageSettings(viewer)]).toEqual([false, false, false]);
      await expect(resetPassword(w.db, viewer, w.ku.id, "baru-sekali")).rejects.toThrow(ForbiddenError);
      await expect(setSetting(w.db, viewer, "deadlineDay", 10)).rejects.toThrow(ForbiddenError);
      await expect(countAccounts(w.db, viewer)).rejects.toThrow(ForbiddenError);
    }
    expect([canManageAccounts(w.admin), canManagePeriods(w.admin), canManageSettings(w.admin)]).toEqual([true, true, true]);
  });
});

describe("desa pages and notulen", () => {
  it("shows the desa board only to desa and admin", () => {
    expect([w.penerobos, w.ki, w.ku, w.desa, w.admin].map(canViewDesa)).toEqual([false, false, false, true, true]);
  });

  it("keeps desa notulen away from kelompok accounts", async () => {
    const file = { desaId: w.desaId, year: 2027, month: 3, title: "x", originalName: "x.pdf", sizeBytes: 1, uploadedBy: w.desa.id };
    await w.db.insert(notulen).values([
      { ...file, type: "pleno_desa_kelompok", visibility: "all", storageKey: "a" },
      { ...file, type: "4s_desa", visibility: "desa", storageKey: "b" },
    ]);
    const keys = async (viewer: typeof w.ki) =>
      (await w.db.select().from(notulen).where(notulenScope(viewer, notulen.visibility))).map((n) => n.storageKey);
    expect(await keys(w.ki)).toEqual(["a"]);
    expect(await keys(w.desa)).toEqual(["a", "b"]);
    expect(canViewNotulen(w.penerobos, "desa")).toBe(false);
    expect([w.penerobos, w.desa, w.admin].map(canUploadNotulen)).toEqual([false, true, true]);
    await expect(
      w.db.insert(notulen).values({ ...file, type: "pleno_daerah_desa", visibility: "all", storageKey: "c" }),
    ).rejects.toThrow();
  });
});

it("the database refuses accounts whose level, role and kelompok do not fit", async () => {
  const base = { name: "x", passwordHash: "x" };
  const wrong = [
    { ...base, username: "a", level: "kelompok", role: "ki" },
    { ...base, username: "b", level: "desa", role: "pengurus", kelompokId: w.satu.id },
    { ...base, username: "c", level: "desa", role: "ki", desaId: w.desaId },
    { ...base, username: "d", level: "admin", role: "ki" },
    { ...base, username: "e", level: "desa", desaId: w.desaId },
    { ...base, username: "g", level: "desa", role: "ku" },
    { ...base, username: "h", level: "kelompok", role: "ku", kelompokId: w.satu.id, desaId: w.desaId },
    { ...base, username: "F", level: "admin" },
  ] as const;
  for (const values of wrong) await expect(w.db.insert(users).values(values)).rejects.toThrow();
  expect(await w.db.select().from(users).where(eq(users.name, "x"))).toEqual([]);
});
