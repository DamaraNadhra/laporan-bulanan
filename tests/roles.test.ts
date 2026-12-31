import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeWaha, type FakeWaha } from "../scripts/fake-waha";
import { listed } from "@/app/admin/accounts/listed";
import { readPaste } from "@/lib/accounts/paste";
import { createAccounts, createFromPaste, listAccounts, setAccountActive } from "@/lib/data/accounts";
import { listAttention } from "@/lib/data/admin-home";
import { getDesaMonth } from "@/lib/data/desa";
import { getNoticeSettings } from "@/lib/data/notices";
import { listNotulen } from "@/lib/data/notulen";
import { changeReport, getReport, listReportEvents, saveReport } from "@/lib/data/reports";
import { setPasswordPattern } from "@/lib/data/settings";
import { getSheet } from "@/lib/data/sheet";
import { getSideMenu } from "@/lib/data/side-menu";
import { messageOutbox, notulen, settings, userRole, users } from "@/lib/db/schema";
import { ForbiddenError, RuleError } from "@/lib/errors";
import { english, indonesian } from "@/lib/language";
import { roleLabel } from "@/lib/labels";
import { canEditReport, canResetByCode, type Viewer } from "@/lib/permissions";
import { offers, reportTitle } from "@/lib/report/overview";
import { dispatch } from "@/lib/whatsapp/dispatch";
import { listWithoutPhone } from "@/lib/whatsapp/log";
import { queueReminders } from "@/lib/whatsapp/notices";
import { whyNotTold } from "@/lib/whatsapp/review-link";
import { WahaClient } from "@/lib/whatsapp/waha";
import { addUser, COMPLETE, SIGNATURE, testWorld } from "./helpers";

// Numbers from the range Australia keeps free for films and books.
const PHONES = { penerobos: "61491570006", ki: "61491570156", wakil: "61491570157", pku: "61491570158", desaKi: "61491570159" };
const month = { year: 2027, month: 3 };
/** Friday 2 April 2027, 11:00 in Sydney. The deadline is Wednesday 7 April. */
const now = new Date("2027-04-02T00:00:00Z");
const hours = (n: number) => new Date(now.getTime() + n * 3_600_000);

async function world() {
  const w = await testWorld();
  const own = { level: "kelompok" as const, kelompokId: w.satu.id };
  await w.db.update(users).set({ phone: PHONES.penerobos }).where(eq(users.id, w.penerobos.id));
  await w.db.update(users).set({ phone: PHONES.ki }).where(eq(users.id, w.ki.id));
  return {
    ...w,
    ref: { kelompokId: w.satu.id, month },
    wakil: await addUser(w.db, "wakilki-satu-a", { ...own, role: "wakil_ki", phone: PHONES.wakil }),
    pku: await addUser(w.db, "pku-satu", { ...own, role: "pku", phone: PHONES.pku }),
    desaKi: await addUser(w.db, "ki-desa", { level: "desa", role: "ki", phone: PHONES.desaKi }),
  };
}
let w: Awaited<ReturnType<typeof world>>;
let waha: FakeWaha;

beforeEach(async () => {
  vi.stubEnv("APP_URL", "https://laporan.example/");
  w = await world();
  await w.db.insert(settings).values({ key: "whatsappSending", value: true, updatedAt: hours(-1) });
  waha = await startFakeWaha({ status: "WORKING" });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await waha.close();
});

const outbox = () => w.db.select().from(messageOutbox).orderBy(asc(messageOutbox.id));
const got = async (kind: string) => (await outbox()).filter((m) => m.kind === kind).map((m) => m.toUserId);
const run = (at: Date) =>
  dispatch(w.db, new WahaClient({ url: waha.url, apiKey: waha.apiKey, sendTimeoutMs: 300 }), { now: () => at, gapMs: 0, sleep: async () => {}, print: async () => new TextEncoder().encode("%PDF-") });
const send = async (at = now) => {
  await saveReport(w.db, w.penerobos, w.ref, COMPLETE, at);
  return changeReport(w.db, w.penerobos, w.ref, { type: "submit" }, { now: at });
};
const pass = (to = w.wakil, at = now) => changeReport(w.db, w.penerobos, w.ref, { type: "pass_on", to: to.id }, { now: at });
const approve = (viewer: Viewer, revision: number, at = now) => changeReport(w.db, viewer, w.ref, { type: "approve", revision, signature: SIGNATURE }, { now: at });
const giveBack = (viewer: Viewer, revision: number, at = now) => changeReport(w.db, viewer, w.ref, { type: "return", revision, note: "Cek lagi" }, { now: at });
const title = async (viewer: Viewer) => reportTitle(await getReport(w.db, viewer, w.ref, now), viewer);

describe("a Wakil KI the report was passed to", () => {
  it("approves like the KI, with his own name and role under the signature", async () => {
    const { revision } = await send();
    await pass();
    expect(offers(await getReport(w.db, w.wakil, w.ref, now), w.wakil)).toEqual({ fill: false, send: false, pullBack: false, passOn: false, review: true, reopen: false });
    expect(await getSideMenu(w.db, w.wakil, now)).toMatchObject({ isKi: true, waiting: 1 });
    await approve(w.wakil, revision);
    for (const viewer of [w.ki, w.wakil, w.penerobos, w.desa, w.admin]) {
      expect((await getSheet(w.db, viewer, w.ref, now)).signed).toEqual({ name: w.wakil.name, role: "wakil_ki", signature: SIGNATURE });
    }
    expect((await listReportEvents(w.db, w.ki, w.ref, now)).at(-1)).toMatchObject({ type: "approved", actorName: w.wakil.name, actorRole: "wakil_ki" });
    expect(await title(w.wakil)).toBe("Laporan sudah Anda setujui");
    expect(await title(w.ki)).toBe("Laporan sudah disetujui");
  });

  it("keeps the role of that moment under the signature", async () => {
    const { revision } = await send();
    await pass();
    await approve(w.wakil, revision);
    await w.db.update(users).set({ role: "ki", name: "Nama Lain" }).where(eq(users.id, w.wakil.id));
    expect((await getSheet(w.db, w.desa, w.ref, now)).signed).toMatchObject({ name: w.wakil.name, role: "wakil_ki" });
  });

  it("settles it with whoever is first, whether they approve or send it back", async () => {
    const { revision } = await send();
    await pass();
    const both = await Promise.allSettled([approve(w.wakil, revision), approve(w.ki, revision)]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(both.find((r) => r.status === "rejected")).toMatchObject({ reason: expect.any(RuleError) });
    expect((await listReportEvents(w.db, w.ki, w.ref, now)).filter((e) => e.type === "approved")).toHaveLength(1);

    await changeReport(w.db, w.admin, w.ref, { type: "reopen" }, { now: hours(1) });
    const again = await changeReport(w.db, w.penerobos, w.ref, { type: "submit" }, { now: hours(1) });
    await pass(w.wakil, hours(1));
    await giveBack(w.wakil, again.revision, hours(1));
    await expect(approve(w.ki, again.revision, hours(1))).rejects.toThrow("tidak sedang menunggu");
  });

  it("gets the messages from then on, and those still waiting stop once one of them has decided", async () => {
    waha.status = "SCAN_QR_CODE";
    const { revision } = await send();
    await pass();
    await queueReminders(w.db, hours(24));
    const two = [w.ki.id, w.wakil.id];
    expect(await got("submitted")).toEqual([w.ki.id]);
    expect(await got("passed_on")).toEqual([w.wakil.id]);
    expect(await got("remind_ki_waiting")).toEqual([w.wakil.id]);
    await approve(w.wakil, revision, hours(25));
    waha.status = "WORKING";
    await run(hours(25));
    const rows = await outbox();
    for (const row of rows.filter((m) => ["submitted", "passed_on", "remind_ki_waiting"].includes(m.kind))) expect(row).toMatchObject({ status: "logged", lastError: "obsolete" });
    expect(await got("approved")).toEqual([w.penerobos.id, ...two]);
    expect(rows.filter((m) => m.kind === "approved").every((m) => m.body.includes("disetujui Wakil KI"))).toBe(true);
    await queueReminders(w.db, new Date("2027-04-07T00:00:00Z"));
    expect(await got("remind_ki_deadline")).toEqual([]);
  });

  it("is named in the message when he sends it back, and the KI is told", async () => {
    const { revision } = await send();
    await pass();
    await giveBack(w.wakil, revision);
    const returned = (await outbox()).filter((m) => m.kind === "returned");
    expect(returned.map((m) => m.toUserId)).toEqual([w.penerobos.id]);
    expect(returned[0]?.body).toContain("Wakil KI minta laporan Maret 2027 kelompok Satu diperbaiki.");
    const toKi = (await outbox()).filter((m) => m.kind === "returned_ki");
    expect(toKi.map((m) => m.toUserId)).toEqual([w.ki.id]);
    expect(toKi[0]?.body).toContain("Wakil KI mengembalikan laporan Maret 2027 kelompok Satu");
    expect(toKi[0]?.body).toContain("Cek lagi");
  });
});

describe("a Wakil KI the report was not passed to", () => {
  it("sees the report, but cannot approve, return, fill in or send", async () => {
    const { revision } = await send();
    const seen = await getReport(w.db, w.wakil, w.ref, now);
    expect(seen.figures?.totalJamaah).toBe(COMPLETE.totalJamaah);
    expect(Object.values(offers(seen, w.wakil)).some(Boolean)).toBe(false);
    await expect(approve(w.wakil, revision)).rejects.toThrow(ForbiddenError);
    await expect(giveBack(w.wakil, revision)).rejects.toThrow(ForbiddenError);
    expect(await title(w.wakil)).toBe("Laporan sudah di tangan KI");
    expect(await getSideMenu(w.db, w.wakil, now)).toMatchObject({ isKi: true, waiting: 0 });
    await approve(w.ki, revision);
  });

  it("gets none of the KI's messages, but needs a phone number for when it is", async () => {
    await w.db.update(users).set({ phone: null }).where(eq(users.id, w.wakil.id));
    const row = (await listAccounts(w.db, w.admin)).find((a) => a.id === w.wakil.id);
    expect(row && listed(row, indonesian).needsPhone).toBe(true);
    await w.db.update(users).set({ phone: PHONES.wakil }).where(eq(users.id, w.wakil.id));
    await queueReminders(w.db, new Date("2027-04-01T00:00:00Z"));
    const { revision } = await send();
    await queueReminders(w.db, hours(24));
    await approve(w.ki, revision, hours(25));
    expect(await got("submitted")).toEqual([w.ki.id]);
    expect(await got("remind_ki_waiting")).toEqual([w.ki.id]);
    expect((await outbox()).filter((m) => m.toUserId === w.wakil.id)).toEqual([]);
  });

  it("gets no copy of the reminder three days before", async () => {
    await queueReminders(w.db, new Date("2027-04-04T00:00:00Z"));
    expect(await got("remind_ki_copy")).toEqual([w.ki.id]);
  });
});

it("a Wakil KI never fills in, sends or passes on, also when the report is with him", async () => {
  await send();
  await pass();
  expect(canEditReport(w.wakil, w.satu.id)).toBe(false);
  await expect(saveReport(w.db, w.wakil, w.ref, { totalJamaah: 1 }, now)).rejects.toThrow(ForbiddenError);
  for (const type of ["submit", "pull_back"] as const) await expect(changeReport(w.db, w.wakil, w.ref, { type }, { now })).rejects.toThrow(ForbiddenError);
  await expect(changeReport(w.db, w.wakil, w.ref, { type: "pass_on", to: w.wakil.id }, { now })).rejects.toThrow(ForbiddenError);
});

it("a PKU in a kelompok fills in like the KU, and does not send, approve or get messages", async () => {
  await expect(saveReport(w.db, w.pku, w.ref, { totalJamaah: 200 }, now)).resolves.toBeTruthy();
  await expect(changeReport(w.db, w.pku, w.ref, { type: "submit" }, { now })).rejects.toThrow(ForbiddenError);
  const { revision } = await send();
  await expect(approve(w.pku, revision)).rejects.toThrow(ForbiddenError);
  await expect(giveBack(w.pku, revision)).rejects.toThrow(ForbiddenError);
  await approve(w.ki, revision);
  expect((await outbox()).some((m) => m.toUserId === w.pku.id)).toBe(false);
});

describe("every role in a desa", () => {
  const desaPeople = async () => Promise.all(userRole.enumValues.map((role) => addUser(w.db, `d-${role}`, { level: "desa", role, phone: "61491570110" })));

  it("sees the same: the board, approved reports and notulen", async () => {
    await w.db.insert(notulen).values({ desaId: w.desaId, year: 2027, month: 3, title: "x", originalName: "x.pdf", sizeBytes: 1, uploadedBy: w.desa.id, type: "4s_desa", visibility: "desa", storageKey: "a" });
    const { revision } = await send();
    const people = await desaPeople();
    for (const viewer of people) expect((await getReport(w.db, viewer, w.ref, now)).figures).toBeNull();
    await approve(w.ki, revision);
    const seen = await Promise.all(
      people.map(async (viewer) => [await getReport(w.db, viewer, w.ref, now), await getDesaMonth(w.db, viewer, month, now), await listNotulen(w.db, viewer, {}), await getSideMenu(w.db, viewer, now)].map((x) => JSON.stringify(x).replace(/"role":\{[^}]*\}/, ""))),
    );
    for (const one of seen) expect(one).toEqual(seen[0]);
    expect(seen[0]?.[0]).toContain('"totalJamaah":200');
  });

  it("approves nothing, fills nothing in and gets no messages about reports", async () => {
    const people = await desaPeople();
    const { revision } = await send();
    for (const viewer of people) {
      await expect(saveReport(w.db, viewer, w.ref, { totalJamaah: 1 }, now)).rejects.toThrow(ForbiddenError);
      await expect(approve(viewer, revision)).rejects.toThrow(ForbiddenError);
      await expect(giveBack(viewer, revision)).rejects.toThrow(ForbiddenError);
      await expect(changeReport(w.db, viewer, w.ref, { type: "submit" }, { now })).rejects.toThrow(ForbiddenError);
    }
    await queueReminders(w.db, hours(24));
    await approve(w.ki, revision, hours(25));
    await queueReminders(w.db, new Date("2027-04-04T00:00:00Z"));
    const ids = new Set([...people, w.desaKi].map((p) => p.id));
    expect((await outbox()).filter((m) => m.toUserId !== null && ids.has(m.toUserId))).toEqual([]);
  });

  it("is not counted among those who should get messages", async () => {
    await w.db.update(users).set({ phone: null }).where(eq(users.id, w.desaKi.id));
    await addUser(w.db, "penerobos-desa-a", { level: "desa", role: "penerobos" });
    const { people } = await getNoticeSettings(w.db, w.admin);
    expect([people.ki.total, people.wakil_ki.total, people.penerobos.total]).toEqual([2, 1, 2]);
    expect(people.ki.without.map((p) => p.id)).toEqual([w.kiDua.id]);
    expect((await listWithoutPhone(w.db, w.admin)).map((p) => p.id).sort()).toEqual([w.penerobosDua.id, w.kiDua.id].sort());
    expect(await listAttention(w.db, w.admin, now)).toContainEqual({ kind: "no_phone", count: 2 });
    const row = (await listAccounts(w.db, w.admin)).find((a) => a.id === w.desaKi.id);
    expect(row && listed(row, indonesian).needsPhone).toBe(false);
  });
});

it("a kelompok still needs only a penerobos and a KI", async () => {
  expect((await listAttention(w.db, w.admin, now)).filter((a) => a.kind === "no_account")).toEqual([]);
  await setAccountActive(w.db, w.admin, w.ki.id, false);
  expect((await listAttention(w.db, w.admin, now)).filter((a) => a.kind === "no_account")).toMatchObject([{ role: "ki", kelompok: { id: w.satu.id } }]);
});

it("the penerobos is told that no link goes out when only the Wakil KI has a number", async () => {
  expect(await whyNotTold(w.db, w.penerobos, w.satu.id, "submitted")).toBeNull();
  await w.db.update(users).set({ phone: null }).where(eq(users.id, w.ki.id));
  expect(await whyNotTold(w.db, w.penerobos, w.satu.id, "submitted")).toBe("no_phone");
});

it("every role but admin can make a new password with a code", () => {
  for (const level of ["kelompok", "desa"] as const) expect(canResetByCode({ level, active: true, blockedAt: null, phone: PHONES.wakil })).toBe(true);
});

describe("the new roles in accounts", () => {
  it("read well in both languages", () => {
    expect(roleLabel({ level: "kelompok", role: "wakil_ki" }, "Sydney 1")).toBe("Wakil KI Sydney 1");
    expect(roleLabel({ level: "desa", role: "pku" }, "Desa Timur", english)).toBe("PKU Desa Timur");
  });

  it("can be pasted however people write them", () => {
    const context = { kelompok: [{ id: 1, slug: "sydney-1", name: "Sydney 1", timezone: "Australia/Sydney" }], desa: [{ id: 1, slug: "desa-timur", name: "Desa Timur" }], accounts: [] };
    const rows = readPaste("Sydney 1, Wakil KI, Satu,\nSydney 1, wakilki, Dua,\nSydney 1, WAKIL-KI, Tiga,\nSydney 1, PKU, Empat,\nSydney 1, pku, Lima,\nDesa Timur, KI, Enam,\nDesa Timur, penerobos, Tujuh,", context);
    expect(rows.flatMap((r) => r.errors)).toEqual([]);
    expect(rows.map((r) => r.username)).toEqual(["wakilki-sydney1-a", "wakilki-sydney1-b", "wakilki-sydney1-c", "pku-sydney1", "pku-sydney1-b", "ki-desatimur", "penerobos-desatimur-a"]);
    // A Wakil KI gets messages, a PKU and people of a desa do not.
    expect(rows.map((r) => r.notes.some((n) => n.includes("Tanpa nomor HP")))).toEqual([true, true, true, false, false, false, false]);
  });

  it("get a password from the pattern without an underscore", async () => {
    await setPasswordPattern(w.db, w.admin, "{Peran}-{kelompok}-9");
    const [made] = await createAccounts(w.db, w.admin, [{ level: "kelompok", role: "wakil_ki", kelompokId: w.dua.id, name: "Orang", phone: "" }]);
    expect(made).toMatchObject({ username: "wakilki-dua-a", password: "WakilKi-dua-9" });
  });

  it("get the next letter when someone comes back and their user ID is taken", async () => {
    const person = (name: string) => ({ level: "kelompok" as const, role: "penerobos" as const, kelompokId: w.dua.id, name, phone: "" });
    const [old] = await createAccounts(w.db, w.admin, [person("Lama")]);
    if (!old) throw new Error("no account");
    await setAccountActive(w.db, w.admin, old.id, false);
    const [next] = await createAccounts(w.db, w.admin, [person("Baru")]);
    expect([old.username, next?.username]).toEqual(["penerobos-dua-a", "penerobos-dua-a"]);
    expect(await setAccountActive(w.db, w.admin, old.id, true)).toEqual({ username: "penerobos-dua-b" });
  });

  it("fit in one pasted list of 63 people", async () => {
    const roles = ["KI", "Wakil KI", "Wakil KI", "KU", "PKU", "PKU", "penerobos", "penerobos", "penerobos", "penerobos"];
    const lines = Array.from({ length: 63 }, (_, i) => `${["Satu", "Dua", "Desa Timur"][i % 3]}, ${roles[Math.floor(i / 3) % 10]}, Orang Contoh ${i},`);
    const made = await createFromPaste(w.db, w.admin, lines.join("\n"));
    expect(new Set(made.map((m) => m.username)).size).toBe(63);
  });
});
