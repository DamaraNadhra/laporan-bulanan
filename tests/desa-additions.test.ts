import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getDesaMonth } from "@/lib/data/desa";
import { addForDesa, additionsOf, changeAddition, removeAddition } from "@/lib/data/desa-additions";
import { listHistory } from "@/lib/data/history";
import { getDesaPeriod } from "@/lib/data/period-report";
import { changeReport, getReport, saveReport } from "@/lib/data/reports";
import { getSheet } from "@/lib/data/sheet";
import { desa, desaAdditions, messageOutbox, users, type UserRole } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import type { AdditionSection } from "@/lib/report/types";
import { setSetting } from "@/lib/settings";
import { attachmentOf } from "@/lib/whatsapp/attachment";
import { askForDesa } from "@/lib/whatsapp/own";
import { addUser, COMPLETE, SIGNATURE, testWorld } from "./helpers";

const month = { year: 2027, month: 3 };
const now = new Date("2027-04-02T00:00:00Z");
const later = new Date("2027-04-10T00:00:00Z");
const POINT = { section: "usulan" as const, text: "Tambah kipas di ruang belakang." };

let w: Awaited<ReturnType<typeof testWorld>>;
let ref: { kelompokId: number; month: typeof month };
let other: Viewer;
let elsewhere: Viewer;

const send = () => changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
const approve = async () => changeReport(w.db, w.ki, ref, { type: "approve", revision: (await send()).revision, signature: SIGNATURE }, { now });
const add = (viewer = w.desa, values: { section: AdditionSection; text: string } = POINT) => addForDesa(w.db, viewer, ref, values, later);
const shown = async (viewer = w.desa) => (await getDesaMonth(w.db, viewer, month, later)).rows.map((r) => r.additions.map((a) => a.text));

beforeEach(async () => {
  w = await testWorld();
  ref = { kelompokId: w.satu.id, month };
  other = await addUser(w.db, "ku-desa", { level: "desa", role: "ku" });
  const [barat] = await w.db.insert(desa).values({ slug: "desa-barat", name: "Desa Barat" }).returning();
  elsewhere = await addUser(w.db, "pengurus-desabarat", { level: "desa", role: "pengurus", desaId: barat?.id });
  await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
});

describe("adding", () => {
  it("waits until that kelompok's report is approved", async () => {
    await expect(add()).rejects.toMatchObject({ code: "not_approved" });
    await expect(addForDesa(w.db, w.desa, { kelompokId: w.dua.id, month }, POINT, later)).rejects.toMatchObject({ code: "not_approved" });
    await approve();
    await add();
    expect(await shown()).toEqual([[POINT.text], []]);
  });

  it("is for whoever may upload the notulen, in their own desa", async () => {
    await approve();
    for (const role of ["ki", "wakil_ki", "pku", "penerobos"] as UserRole[]) await add(await addUser(w.db, `${role.replace("_", "")}-desa-x`, { level: "desa", role }));
    await add(w.admin);
    for (const viewer of [w.penerobos, w.ki, w.ku]) await expect(add(viewer)).rejects.toThrow(ForbiddenError);
    for (const viewer of [w.penerobosDua, elsewhere]) await expect(add(viewer)).rejects.toThrow(NotFoundError);
    expect((await shown())[0]).toHaveLength(5);
  });

  it("takes a suggestion, a problem or another matter of at most 200 letters", async () => {
    await approve();
    for (const section of ["usulan", "kendala", "lainnya"] as const) await add(w.desa, { section, text: "x".repeat(200) });
    await expect(add(w.desa, { section: "pembangunan" as AdditionSection, text: "x" })).rejects.toThrow("Pilih dulu");
    await expect(add(w.desa, { section: "usulan", text: "  " })).rejects.toThrow("Tulis dulu isinya.");
    await expect(add(w.desa, { section: "usulan", text: "x".repeat(201) })).rejects.toThrow("Paling panjang 200");
    await expect(w.db.insert(desaAdditions).values({ reportId: 1, section: "pembangunan", body: "x", addedBy: w.desa.id })).rejects.toThrow();
  });

  it("stops while the system is locked", async () => {
    await approve();
    const id = await add();
    await setSetting(w.db, w.admin, "systemLocked", true);
    await expect(add()).rejects.toMatchObject({ code: "system_locked" });
    await expect(changeAddition(w.db, w.desa, id, { ...POINT, text: "Lain" })).rejects.toMatchObject({ code: "system_locked" });
    await expect(removeAddition(w.db, w.desa, id)).rejects.toMatchObject({ code: "system_locked" });
  });
});

it("changes nothing in the kelompok's own report, its signature, its figures or a report over several months", async () => {
  await approve();
  const range = { from: month, to: month };
  const everything = async () => [
    ...(await Promise.all([w.penerobos, w.ki, w.desa, w.admin].map((v) => getSheet(w.db, v, ref, later)))),
    await getDesaPeriod(w.db, w.desa, range, later),
    (await getDesaMonth(w.db, w.desa, month, later)).totals,
    (await getDesaMonth(w.db, w.desa, month, later)).rows[0]?.figures,
  ];
  const before = await everything();
  await add();
  await add(w.desa, { section: "kendala", text: "Atap bocor." });
  expect(await everything()).toEqual(before);
  expect(before[0]).toMatchObject({ signed: { name: w.ki.name }, report: { figures: { usulan: { none: true, points: [] } } } });
});

it("names who added it and when, and only that person or admin corrects or removes it", async () => {
  await approve();
  const id = await add();
  const seen = async (viewer: Viewer) => (await getDesaMonth(w.db, viewer, month, later, w.desaId)).rows[0]?.additions[0];
  expect(await seen(w.desa)).toEqual({ id, section: "usulan", text: POINT.text, addedBy: w.desa.name, addedAt: later, changedAt: null, canChange: true });
  expect((await seen(other))?.canChange).toBe(false);
  expect((await seen(w.admin))?.canChange).toBe(true);
  await expect(changeAddition(w.db, other, id, { ...POINT, text: "Lain" })).rejects.toThrow(ForbiddenError);
  await expect(removeAddition(w.db, other, id)).rejects.toThrow(ForbiddenError);
  for (const viewer of [w.penerobos, w.ki]) await expect(removeAddition(w.db, viewer, id)).rejects.toThrow(ForbiddenError);
  await expect(removeAddition(w.db, elsewhere, id)).rejects.toThrow(NotFoundError);

  await changeAddition(w.db, w.desa, id, { section: "kendala", text: "Kipas rusak." }, later);
  expect(await seen(w.desa)).toMatchObject({ section: "kendala", text: "Kipas rusak.", changedAt: later });
  await removeAddition(w.db, w.desa, id);
  expect(await shown()).toEqual([[], []]);
  await expect(removeAddition(w.db, w.desa, id)).rejects.toThrow("sudah tidak ada");
  expect((await listHistory(w.db, w.admin)).entries.filter((e) => e.what.includes("tambahan desa")).map((e) => [e.actor, e.what, e.note])).toEqual([
    [w.desa.name, "menghapus tambahan desa untuk Satu Maret 2027", "Kendala: Kipas rusak."],
    [w.desa.name, "mengubah tambahan desa untuk Satu Maret 2027", "Kendala: Kipas rusak."],
    [w.desa.name, "menulis tambahan desa untuk Satu Maret 2027", `Usulan / pertanyaan: ${POINT.text}`],
  ]);
});

it("leaves the desa's pages when admin reopens the report, and comes back with the next approval", async () => {
  await approve();
  await add();
  await changeReport(w.db, w.admin, ref, { type: "reopen" }, { now: later });
  expect(await shown()).toEqual([[], []]);
  expect((await getReport(w.db, w.penerobos, ref, later)).figures?.usulan.points).toEqual([]);
  await approve();
  expect(await shown()).toEqual([[POINT.text], []]);
});

it("is never given to a kelompok account", async () => {
  await approve();
  await add();
  const id = (await getReport(w.db, w.penerobos, ref, later)).id ?? 0;
  for (const viewer of [w.penerobos, w.ki]) await expect(additionsOf(w.db, viewer, [id])).rejects.toThrow(ForbiddenError);
  expect((await additionsOf(w.db, elsewhere, [id])).size).toBe(0);
});

it("a desa PDF made before an addition is made again", async () => {
  await approve();
  await setSetting(w.db, w.admin, "whatsappSending", true);
  await w.db.update(users).set({ phone: "61491570110" }).where(eq(users.id, w.desa.id));
  await askForDesa(w.db, w.desa, month, later);
  const version = async () => {
    const [row] = await w.db.select().from(messageOutbox).where(eq(messageOutbox.kind, "own_desa"));
    return row && (await attachmentOf(w.db, row))?.version;
  };
  const versions = [await version()];
  const id = await add();
  versions.push(await version());
  await changeAddition(w.db, w.desa, id, { ...POINT, text: "Lain" }, later);
  versions.push(await version());
  expect(new Set(versions).size).toBe(3);
  await removeAddition(w.db, w.desa, id);
  expect(await version()).toBe(versions[0]);
});
