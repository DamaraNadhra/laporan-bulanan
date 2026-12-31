import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { listHistory } from "@/lib/data/history";
import { changeReport, getReport, listReportEvents, saveReport } from "@/lib/data/reports";
import { getApprovalLine } from "@/lib/data/wakil";
import { setSetting } from "@/lib/settings";
import { messageOutbox, reportEvents, users } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError, RuleError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { offers, reportTitle } from "@/lib/report/overview";
import { queueReminders } from "@/lib/whatsapp/notices";
import { addUser, COMPLETE, reportRow, SIGNATURE, testWorld } from "./helpers";

const month = { year: 2027, month: 3 };
const now = new Date("2027-04-02T00:00:00Z");
const hours = (n: number) => new Date(now.getTime() + n * 3_600_000);

async function world() {
  const w = await testWorld();
  const own = { level: "kelompok" as const, kelompokId: w.satu.id };
  // Made in another order than their letters.
  const c = await addUser(w.db, "wakilki-satu-c", { ...own, role: "wakil_ki", phone: "61491570113" });
  const a = await addUser(w.db, "wakilki-satu-a", { ...own, role: "wakil_ki", phone: "61491570111" });
  const b = await addUser(w.db, "wakilki-satu-b", { ...own, role: "wakil_ki", phone: "61491570112" });
  await addUser(w.db, "wakilki-dua-a", { level: "kelompok", role: "wakil_ki", kelompokId: w.dua.id });
  const penerobosB = await addUser(w.db, "penerobos-satu-b", { ...own, role: "penerobos" });
  await saveReport(w.db, w.penerobos, { kelompokId: w.satu.id, month }, COMPLETE, now);
  return { ...w, ref: { kelompokId: w.satu.id, month }, a, b, c, penerobosB };
}
let w: Awaited<ReturnType<typeof world>>;
beforeEach(async () => {
  w = await world();
});

const send = (at = now) => changeReport(w.db, w.penerobos, w.ref, { type: "submit" }, { now: at });
const pass = (to: Viewer, by = w.penerobos, at = now) => changeReport(w.db, by, w.ref, { type: "pass_on", to: to.id }, { now: at });
const approve = (by: Viewer, revision: number, at = now) => changeReport(w.db, by, w.ref, { type: "approve", revision, signature: SIGNATURE }, { now: at });
const block = (who: Viewer) => w.db.update(users).set({ blockedAt: now }).where(eq(users.id, who.id));
const line = async (viewer = w.penerobos) => getApprovalLine(w.db, viewer, await getReport(w.db, viewer, w.ref, now));

describe("the order", () => {
  it("goes from the KI to each Wakil KI by letter, and then nobody is left", async () => {
    await send();
    expect(await line()).toMatchObject({ ki: [{ id: w.ki.id }], wakil: [{ id: w.a.id }, { id: w.b.id }, { id: w.c.id }], current: null, next: { id: w.a.id } });
    for (const [to, next] of [[w.a, w.b], [w.b, w.c], [w.c, null]] as const) {
      await pass(to);
      expect(await line()).toMatchObject({ current: { id: to.id }, next: next && { id: next.id } });
    }
    await expect(pass(w.a)).rejects.toMatchObject({ code: "no_wakil" });
  });

  it("cannot be skipped, and leads to nobody outside the kelompok or the role", async () => {
    await send();
    for (const to of [w.b, w.c, w.ki, w.ku, w.penerobos, w.kiDua]) await expect(pass(to)).rejects.toMatchObject({ code: "other_wakil" });
    expect((await reportRow(w.db, w.satu.id))?.passedTo).toBeNull();
  });

  it("passes over blocked and removed accounts", async () => {
    await send();
    await block(w.a);
    expect((await line()).next?.id).toBe(w.b.id);
    await pass(w.b);
    await w.db.update(users).set({ active: false }).where(eq(users.id, w.c.id));
    expect((await line()).next).toBeNull();
  });

  it("goes on from someone who was blocked while he had the report", async () => {
    await send();
    await pass(w.a);
    await block(w.a);
    expect(await line()).toMatchObject({ current: { id: w.a.id }, next: { id: w.b.id } });
    await pass(w.b);
    expect((await line()).wakil.map((p) => p.id)).toEqual([w.b.id, w.c.id]);
  });

  it("puts the 27th after the 26th", async () => {
    await w.db.update(users).set({ username: "wakilki-satu-aa" }).where(eq(users.id, w.a.id));
    expect((await line()).wakil.map((p) => p.id)).toEqual([w.b.id, w.c.id, w.a.id]);
  });

  it("starts with the KI again after every new sending", async () => {
    const again = async () => {
      await send(hours(2));
      expect((await getReport(w.db, w.penerobos, w.ref, now)).passedTo).toBeNull();
      expect((await line()).next?.id).toBe(w.a.id);
    };
    const { revision } = await send();
    await pass(w.a);
    await changeReport(w.db, w.penerobos, w.ref, { type: "pull_back" }, { now });
    await again();
    await pass(w.a);
    await changeReport(w.db, w.a, w.ref, { type: "return", revision, note: "Cek" }, { now });
    await again();
    await pass(w.a);
    await approve(w.a, revision);
    await changeReport(w.db, w.admin, w.ref, { type: "reopen" }, { now });
    await again();
  });
});

describe("who", () => {
  it("passes it on: every penerobos of the kelompok and nobody else", async () => {
    await send();
    for (const viewer of [w.ki, w.a, w.ku, w.desa, w.admin]) {
      await expect(pass(w.a, viewer)).rejects.toThrow(ForbiddenError);
      expect(offers(await getReport(w.db, viewer, w.ref, now), viewer).passOn).toBe(false);
    }
    await expect(pass(w.a, w.penerobosDua)).rejects.toThrow(NotFoundError);
    expect(offers(await getReport(w.db, w.penerobosB, w.ref, now), w.penerobosB).passOn).toBe(true);
    await pass(w.a, w.penerobosB);
    await pass(w.b, w.penerobos);
  });

  it("decides: the KI always, a Wakil KI only while it is with him", async () => {
    const { revision } = await send();
    await expect(approve(w.a, revision)).rejects.toThrow("tidak sedang diteruskan ke Anda");
    await pass(w.a);
    await pass(w.b);
    const seen = await getReport(w.db, w.penerobos, w.ref, now);
    expect([w.ki, w.a, w.b, w.c].map((v) => offers(seen, v).review)).toEqual([true, false, true, false]);
    for (const viewer of [w.a, w.c]) {
      await expect(approve(viewer, revision)).rejects.toThrow(ForbiddenError);
      await expect(changeReport(w.db, viewer, w.ref, { type: "return", revision, note: "x" }, { now })).rejects.toThrow(ForbiddenError);
    }
    await approve(w.ki, revision);
    await expect(approve(w.b, revision)).rejects.toThrow(RuleError);
  });

  it("sees who has it: the kelompok and admin, not the desa", async () => {
    await send();
    await pass(w.a);
    for (const viewer of [w.penerobos, w.ku, w.ki, w.b, w.admin]) expect((await getReport(w.db, viewer, w.ref, now)).passedTo).toBe(w.a.id);
    const desa = await getReport(w.db, w.desa, w.ref, now);
    expect(desa.passedTo).toBeNull();
    await expect(getApprovalLine(w.db, w.desa, desa)).rejects.toThrow(ForbiddenError);
    await expect(getApprovalLine(w.db, w.penerobosDua, desa)).rejects.toThrow(NotFoundError);
    const title = async (viewer: Viewer) => reportTitle(await getReport(w.db, viewer, w.ref, now), viewer);
    expect(await Promise.all([w.penerobos, w.b, w.a, w.ki].map(title))).toEqual(["Laporan sudah di tangan Wakil KI", "Laporan sudah di tangan Wakil KI", "Laporan siap Anda periksa", "Laporan siap Anda periksa"]);
  });
});

describe("when", () => {
  it("only while it waits for approval", async () => {
    await expect(pass(w.a)).rejects.toMatchObject({ code: "not_submitted" });
    const { revision } = await send();
    await approve(w.ki, revision);
    await expect(pass(w.a)).rejects.toMatchObject({ code: "not_submitted" });
  });

  it("not while the system is locked", async () => {
    await send();
    await setSetting(w.db, w.admin, "systemLocked", true);
    await expect(pass(w.a)).rejects.toMatchObject({ code: "system_locked" });
  });

  it("two penerobos who press at once pass it to the same person once", async () => {
    await send();
    await Promise.all([pass(w.a, w.penerobos), pass(w.a, w.penerobosB)]);
    await pass(w.a, w.penerobosB);
    expect((await w.db.select().from(reportEvents)).filter((e) => e.type === "passed_on")).toHaveLength(1);
    expect((await line()).current?.id).toBe(w.a.id);
  });
});

it("the history says who passed it to whom, and the version that is signed stays the same", async () => {
  const { revision } = await send();
  await pass(w.a, w.penerobosB, hours(1));
  expect((await listReportEvents(w.db, w.ku, w.ref, now)).at(-1)).toMatchObject({ type: "passed_on", actorName: w.penerobosB.name, toName: w.a.name, createdAt: hours(1), revision });
  expect((await listHistory(w.db, w.admin)).entries[0]).toMatchObject({ actor: w.penerobosB.name, what: `meneruskan laporan Satu Maret 2027 ke Wakil KI ${w.a.name}` });
  await approve(w.a, revision);
});

it("each Wakil KI gets his message when it is passed to him, and the reminders go to whoever has it", async () => {
  await w.db.update(users).set({ phone: "61491570110" }).where(eq(users.id, w.ki.id));
  await send();
  await pass(w.a, w.penerobos, hours(1));
  await pass(w.b, w.penerobos, hours(2));
  await queueReminders(w.db, hours(26));
  const { revision } = await getReport(w.db, w.ki, w.ref, now);
  await approve(w.ki, revision, hours(27));
  const rows = await w.db.select().from(messageOutbox);
  expect(rows.map((r) => [r.kind, r.toUserId])).toEqual([
    ["submitted", w.ki.id],
    ["passed_on", w.a.id],
    ["passed_on", w.b.id],
    ["remind_ki_waiting", w.b.id],
    ["approved", w.ki.id],
    ["approved", w.b.id],
  ]);
  expect(rows[1]?.body).toContain("Penerobos meneruskan laporan Maret 2027 kelompok Satu ke Anda sebagai Wakil KI.");
  expect(rows[1]?.body).not.toContain(String(COMPLETE.totalJamaah));
});
