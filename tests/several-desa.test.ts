import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { readPaste } from "@/lib/accounts/paste";
import { formatPhone, parsePhone } from "@/lib/accounts/phone";
import { logIn } from "@/lib/auth/login";
import { readSession } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";
import { getAccount } from "@/lib/data/account";
import { createAccounts, getAccountRow, setAccountActive, setAccountBlocked } from "@/lib/data/accounts";
import { getDesa, getDesaMonth } from "@/lib/data/desa";
import { getDesaPeriod, getKelompokPeriod } from "@/lib/data/period-report";
import { createDesa, deleteDesa, listDesa, openDesa, updateDesa } from "@/lib/data/desa-list";
import { createKelompok, listKelompok, moveKelompok, updateKelompok } from "@/lib/data/kelompok";
import { listFaq } from "@/lib/data/faq";
import { deleteNotulen, listNotulen, listNotulenYears, openNotulen, uploadNotulen } from "@/lib/data/notulen";
import { getPeriod } from "@/lib/data/periods";
import { addPhoto, removePhoto } from "@/lib/data/photos";
import { changeReport, editReport, getReport, listReports, saveReport } from "@/lib/data/reports";
import { setSystemLocked, setWhatsappSending } from "@/lib/data/settings";
import { getSheet } from "@/lib/data/sheet";
import * as schema from "@/lib/db/schema";
import { desa, kelompok, messageOutbox, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { textPdf } from "@/lib/notulen/pdf";
import type { Viewer } from "@/lib/permissions";
import { offers } from "@/lib/report/overview";
import { seedIfEmpty } from "@/lib/seed";
import { lockFor } from "@/lib/settings";
import { formatDateTime, fromWallClock, SYDNEY } from "@/lib/time";
import { dispatch } from "@/lib/whatsapp/dispatch";
import { queueReminders } from "@/lib/whatsapp/notices";
import { reminderTime } from "@/lib/whatsapp/schedule";
import { addUser, COMPLETE, SIGNATURE, testDb, testWorld } from "./helpers";

const month = { year: 2027, month: 3 };
const now = new Date("2027-04-02T00:00:00Z");
const zone = "Australia/Perth";

async function twoDesa() {
  const w = await testWorld();
  const barat = await createDesa(w.db, w.admin, "Barat");
  const perth = await createKelompok(w.db, w.admin, { name: "Perth", timezone: zone, desaId: barat.id });
  const own = (role: Viewer["role"]) => ({ level: "kelompok" as const, role, kelompokId: perth.id });
  return {
    ...w,
    barat,
    perth,
    penerobosPerth: await addUser(w.db, "penerobos-perth", own("penerobos")),
    kiPerth: await addUser(w.db, "imam-perth", own("ki")),
    desaBarat: await addUser(w.db, "pengurus-desa-barat", { level: "desa", role: "pengurus", desaId: barat.id }),
  };
}

let w: Awaited<ReturnType<typeof twoDesa>>;
beforeEach(async () => {
  w = await twoDesa();
});

async function approve(penerobos: Viewer, ki: Viewer, kelompokId: number, totalJamaah: number) {
  const ref = { kelompokId, month };
  await saveReport(w.db, penerobos, ref, { ...COMPLETE, totalJamaah }, now);
  const sent = await changeReport(w.db, penerobos, ref, { type: "submit" }, { now });
  await changeReport(w.db, ki, ref, { type: "approve", revision: sent.revision, signature: SIGNATURE }, { now });
}

describe("several desa", () => {
  it("each see and add up only their own kelompok, and admin sees all", async () => {
    await approve(w.penerobos, w.ki, w.satu.id, 200);
    await approve(w.penerobosPerth, w.kiPerth, w.perth.id, 30);

    const slugs = async (viewer: Viewer) => (await listReports(w.db, viewer, month, now)).map((r) => r.kelompok.slug);
    expect(await slugs(w.desa)).toEqual(["satu", "dua"]);
    expect(await slugs(w.desaBarat)).toEqual(["perth"]);
    expect(await slugs(w.admin)).toEqual(["satu", "dua", "perth"]);

    const total = async (viewer: Viewer, desaId?: number) => {
      const data = await getDesaMonth(w.db, viewer, month, now, desaId);
      return [data.name, data.rows.length, data.totals.absensi?.total];
    };
    expect(await total(w.desa)).toEqual(["Desa Timur", 2, 200]);
    expect(await total(w.desaBarat)).toEqual(["Desa Barat", 1, 30]);
    expect(await total(w.admin)).toEqual(["Desa Timur", 2, 200]);
    expect(await total(w.admin, w.barat.id)).toEqual(["Desa Barat", 1, 30]);

    const members = async (viewer: Viewer, desaId?: number) => {
      const { name, kelompok } = await getDesa(w.db, viewer, desaId);
      return [name, ...kelompok.map((k) => k.name)];
    };
    expect(await members(w.desa)).toEqual(["Desa Timur", "Satu", "Dua"]);
    expect(await members(w.desaBarat)).toEqual(["Desa Barat", "Perth"]);
    expect(await members(w.admin, w.barat.id)).toEqual(["Desa Barat", "Perth"]);

    const range = { from: { year: 2027, month: 1 }, to: month };
    const several = async (viewer: Viewer, desaId?: number) => {
      const { name, rows, totals } = await getDesaPeriod(w.db, viewer, range, now, desaId);
      return [name, rows.map((r) => r.name), totals.absensi?.total];
    };
    expect(await several(w.desa)).toEqual(["Desa Timur", ["Satu", "Dua"], 200]);
    expect(await several(w.desaBarat)).toEqual(["Desa Barat", ["Perth"], 30]);
    expect(await several(w.admin, w.barat.id)).toEqual(["Desa Barat", ["Perth"], 30]);
    await expect(getDesaPeriod(w.db, w.desa, range, now, w.barat.id)).rejects.toThrow(NotFoundError);
    await expect(getKelompokPeriod(w.db, w.desa, { kelompokId: w.perth.id, range }, now)).rejects.toThrow(NotFoundError);
  });

  it("do not exist for each other, not even an approved report", async () => {
    await approve(w.penerobosPerth, w.kiPerth, w.perth.id, 30);
    const perth = { kelompokId: w.perth.id, month };
    await expect(getReport(w.db, w.desa, perth, now)).rejects.toThrow(NotFoundError);
    await expect(saveReport(w.db, w.desa, perth, {}, now)).rejects.toThrow(NotFoundError);
    await expect(getDesaMonth(w.db, w.desa, month, now, w.barat.id)).rejects.toThrow(NotFoundError);
    await expect(getDesa(w.db, w.desa, w.barat.id)).rejects.toThrow(NotFoundError);
    await expect(openDesa(w.db, w.desa, { slug: "desa-barat" })).rejects.toThrow(NotFoundError);
    await expect(openDesa(w.db, w.penerobos, null)).rejects.toThrow(ForbiddenError);
    expect((await getReport(w.db, w.desaBarat, perth, now)).figures?.totalJamaah).toBe(30);
  });

  it("keep their notulen apart, also the kind every kelompok may read", async () => {
    const file = { name: "x.pdf", bytes: textPdf(["Contoh"]) };
    const values = { type: "pleno_desa_kelompok" as const, ...month, title: "Pleno" };
    const id = await uploadNotulen(w.db, w.desaBarat, values, file);
    for (const viewer of [w.desa, w.penerobos]) {
      expect(await listNotulen(w.db, viewer)).toEqual([]);
      expect(await listNotulenYears(w.db, viewer)).toEqual([]);
      await expect(openNotulen(w.db, viewer, id)).rejects.toThrow(NotFoundError);
    }
    for (const viewer of [w.desaBarat, w.penerobosPerth, w.admin]) {
      expect((await listNotulen(w.db, viewer)).map((n) => n.desa)).toEqual(["Desa Barat"]);
    }
    await expect(uploadNotulen(w.db, w.admin, values, file)).rejects.toThrow("Pilih desanya");
    await expect(uploadNotulen(w.db, w.desa, { ...values, desaId: w.barat.id }, file)).rejects.toThrow("Pilih desanya");
  });

  it("give accounts and pasted rows the right desa", async () => {
    const person = { level: "desa" as const, role: "ku" as const, kelompokId: null, name: "Orang", phone: "" };
    await expect(createAccounts(w.db, w.admin, [person])).rejects.toThrow("Pilih desanya");
    const [made] = await createAccounts(w.db, w.admin, [{ ...person, desaId: w.barat.id }]);
    expect(made).toMatchObject({ username: "ku-desabarat", role: { id: "KU Desa Barat" } });
    expect(await getAccountRow(w.db, w.admin, made?.id ?? 0)).toMatchObject({ desaId: w.barat.id, desaName: "Desa Barat", kelompokName: null });
    expect((await getAccountRow(w.db, w.admin, w.ki.id)).desaName).toBeNull();

    const context = { kelompok: [], accounts: [], desa: await listDesa(w.db, w.admin) };
    const [named, unnamed] = readPaste("desa barat, KU, Orang Dua,\nDesa Utara, KU, Orang,", context);
    expect(named).toMatchObject({ desaId: w.barat.id, username: "ku-desabarat", errors: [] });
    expect(unnamed?.errors).toHaveLength(1);
  });

  it("are managed by admin only, and removed only while empty", async () => {
    for (const viewer of [w.desa, w.penerobos]) {
      await expect(createDesa(w.db, viewer, "Utara")).rejects.toThrow(ForbiddenError);
      await expect(updateDesa(w.db, viewer, w.barat.id, "Utara")).rejects.toThrow(ForbiddenError);
      await expect(deleteDesa(w.db, viewer, w.barat.id)).rejects.toThrow(ForbiddenError);
    }
    for (const name of ["", "Desa", " desa ", "barat", "DESA BARAT", "!!"]) await expect(createDesa(w.db, w.admin, name)).rejects.toThrow();
    const typo = await createDesa(w.db, w.admin, "desa Utra");
    expect(typo).toMatchObject({ name: "Desa Utra", slug: "desa-utra" });
    expect(await updateDesa(w.db, w.admin, typo.id, "Utara")).toMatchObject({ name: "Desa Utara", slug: "desa-utara" });
    expect(await updateDesa(w.db, w.admin, w.barat.id, "Desa Barat Baru")).toMatchObject({ slug: "desa-barat" });
    await deleteDesa(w.db, w.admin, typo.id);
    await expect(deleteDesa(w.db, w.admin, w.barat.id)).rejects.toThrow("tidak bisa dihapus");
    await expect(createKelompok(w.db, w.admin, { name: "Tiga", timezone: zone })).rejects.toThrow("Pilih desanya");
    await expect(createKelompok(w.db, w.admin, { name: "Desa Barat", timezone: zone, desaId: w.barat.id })).rejects.toThrow("tidak bisa dipakai");
  });

  it("take over a kelompok with all its reports when admin moves it", async () => {
    await approve(w.penerobos, w.ki, w.satu.id, 200);
    const values = { name: "Satu", timezone: "Australia/Sydney" };
    await updateKelompok(w.db, w.admin, w.satu.id, values);
    expect((await listKelompok(w.db, w.desa)).map((k) => k.slug)).toEqual(["satu", "dua"]);
    await updateKelompok(w.db, w.admin, w.satu.id, { ...values, desaId: w.barat.id });
    expect((await listKelompok(w.db, w.desaBarat)).map((k) => k.slug)).toEqual(["perth", "satu"]);
    await expect(getReport(w.db, w.desa, { kelompokId: w.satu.id, month }, now)).rejects.toThrow(NotFoundError);
    expect((await getDesaMonth(w.db, w.desaBarat, month, now)).totals.absensi?.total).toBe(200);
  });

  it("keep their own order", async () => {
    await createKelompok(w.db, w.admin, { name: "Adelaide", timezone: zone, desaId: w.barat.id });
    await moveKelompok(w.db, w.admin, w.perth.id, -1);
    expect((await listKelompok(w.db, w.admin)).map((k) => k.slug)).toEqual(["satu", "dua", "perth", "adelaide"]);
    await moveKelompok(w.db, w.admin, w.perth.id, 1);
    expect((await listKelompok(w.db, w.admin)).map((k) => k.slug)).toEqual(["satu", "dua", "adelaide", "perth"]);
  });
});

describe("blocking an account", () => {
  const signIn = (password = "contoh-saja") => logIn(w.db, { login: "penerobos-satu", password, ip: "x", userAgent: null });

  it("signs the person out and keeps them out until it is lifted, with the same user ID and password", async () => {
    await w.db.update(users).set({ passwordHash: await hashPassword("contoh-saja") }).where(eq(users.id, w.penerobos.id));
    const before = await signIn();
    if (!before.ok) throw new Error("no login");
    await setAccountBlocked(w.db, w.admin, w.penerobos.id, true);
    expect(await readSession(w.db, before.token)).toBeNull();
    expect(await signIn()).toEqual({ ok: false, error: "blocked" });
    expect(await signIn("salah-sekali")).toEqual({ ok: false, error: "invalid" });
    await setAccountBlocked(w.db, w.admin, w.penerobos.id, false);
    expect(await signIn()).toMatchObject({ ok: true });
  });

  it("is for admin, and never for yourself", async () => {
    for (const viewer of [w.desa, w.ki]) await expect(setAccountBlocked(w.db, viewer, w.penerobos.id, true)).rejects.toThrow(ForbiddenError);
    await expect(setAccountBlocked(w.db, w.admin, w.admin.id, true)).rejects.toThrow("sendiri");
  });

  it("ends when the account is deregistered", async () => {
    await setAccountBlocked(w.db, w.admin, w.penerobos.id, true);
    await setAccountActive(w.db, w.admin, w.penerobos.id, false);
    await expect(setAccountBlocked(w.db, w.admin, w.penerobos.id, true)).rejects.toThrow("dikeluarkan");
    await setAccountActive(w.db, w.admin, w.penerobos.id, true);
    expect((await getAccountRow(w.db, w.admin, w.penerobos.id)).blockedAt).toBeNull();
  });

  it("stops WhatsApp messages to that person", async () => {
    await w.db.update(users).set({ phone: "61491570156" }).where(eq(users.id, w.ki.id));
    await setAccountBlocked(w.db, w.admin, w.ki.id, true);
    await saveReport(w.db, w.penerobos, { kelompokId: w.satu.id, month }, COMPLETE, now);
    await changeReport(w.db, w.penerobos, { kelompokId: w.satu.id, month }, { type: "submit" }, { now });
    expect(await w.db.select().from(messageOutbox)).toEqual([]);
  });
});

describe("the system lock", () => {
  const ref = () => ({ kelompokId: w.satu.id, month });
  const pdf = { name: "x.pdf", bytes: textPdf(["Contoh"]) };
  const paper = { type: "pleno_desa_kelompok" as const, ...month, title: "Pleno" };

  it("is switched by admin only, with an optional reason", async () => {
    for (const viewer of [w.desa, w.ki]) await expect(setSystemLocked(w.db, viewer, true)).rejects.toThrow(ForbiddenError);
    await setSystemLocked(w.db, w.admin, true);
    expect(await lockFor(w.db, w.ki)).toEqual({ reason: null });
    await setSystemLocked(w.db, w.admin, false);
    await setSystemLocked(w.db, w.admin, true, { reason: "  Data sedang  dirapikan " });
    expect((await getAccount(w.db, w.desa)).lock).toEqual({ reason: "Data sedang dirapikan" });
    expect((await getAccount(w.db, w.admin)).lock).toBeNull();
    await setSystemLocked(w.db, w.admin, false);
    expect(await lockFor(w.db, w.ki)).toBeNull();
    await expect(setSystemLocked(w.db, w.admin, true, { reason: "x".repeat(201) })).rejects.toThrow("200");
  });

  it("stops filling in, sending, approving, taking back and uploading, while everything can still be read", async () => {
    await approve(w.penerobosPerth, w.kiPerth, w.perth.id, 30);
    await saveReport(w.db, w.penerobos, ref(), COMPLETE, now);
    const id = await uploadNotulen(w.db, w.desa, paper, pdf);
    await setSystemLocked(w.db, w.admin, true, { reason: "Dirapikan" });
    const says = "dikunci admin, jadi belum bisa mengubah apa pun. Alasan: Dirapikan";
    await expect(saveReport(w.db, w.penerobos, ref(), { totalJamaah: 1 }, now)).rejects.toThrow(says);
    await expect(saveReport(w.db, w.ku, ref(), { totalJamaah: 1 }, now)).rejects.toThrow(says);
    await expect(changeReport(w.db, w.penerobos, ref(), { type: "submit" }, { now })).rejects.toThrow(says);
    await expect(changeReport(w.db, w.penerobosPerth, { kelompokId: w.perth.id, month }, { type: "pull_back" }, { now })).rejects.toThrow(says);
    await expect(addPhoto(w.db, w.penerobos, ref(), { bytes: new Uint8Array([1]), name: "x.jpg" }, { now })).rejects.toThrow(says);
    await expect(removePhoto(w.db, w.penerobos, ref(), 1, now)).rejects.toThrow(says);
    await expect(uploadNotulen(w.db, w.desa, paper, pdf)).rejects.toThrow(says);
    await expect(deleteNotulen(w.db, w.desa, id)).rejects.toThrow(says);

    const report = await getReport(w.db, w.penerobos, ref(), now);
    expect(report.figures?.totalJamaah).toBe(200);
    // The form asks for the latest version this way.
    expect((await editReport(w.db, w.penerobos, ref(), {}, {}, now)).report.revision).toBe(report.revision);
    expect((await getDesaMonth(w.db, w.desaBarat, month, now)).totals.absensi?.total).toBe(30);
    await (await openNotulen(w.db, w.penerobos, id)).stream.cancel();
    expect(Object.values(offers(report, w.penerobos, true))).toEqual([false, false, false, false, false, false]);

    await setSystemLocked(w.db, w.admin, false);
    const sent = await changeReport(w.db, w.penerobos, ref(), { type: "submit" }, { now });
    await setSystemLocked(w.db, w.admin, true);
    for (const action of [{ type: "approve", revision: sent.revision, signature: SIGNATURE }, { type: "return", revision: sent.revision, note: "x" }] as const) {
      await expect(changeReport(w.db, w.ki, ref(), action, { now })).rejects.toThrow("dikunci admin");
    }
  });

  it("does not stop admin", async () => {
    await approve(w.penerobos, w.ki, w.satu.id, 200);
    await setSystemLocked(w.db, w.admin, true);
    expect((await changeReport(w.db, w.admin, ref(), { type: "reopen", note: "x" }, { now })).status).toBe("draft");
    await expect(uploadNotulen(w.db, w.admin, { ...paper, desaId: w.desaId }, pdf)).resolves.toBeGreaterThan(0);
  });

  describe("and WhatsApp", () => {
    const sent: string[] = [];
    const whatsapp = {
      connection: async () => ({ state: "working" as const }),
      sendText: async (to: string) => ({ id: `m${sent.push(to)}` }),
    } as unknown as Parameters<typeof dispatch>[1];
    const run = (at: Date) => dispatch(w.db, whatsapp, { now: () => at, sleep: async () => {}, gapMs: 0 });
    const outbox = () => w.db.select().from(messageOutbox);
    beforeEach(async () => {
      sent.length = 0;
      process.env.APP_URL = "http://localhost:3100";
      await w.db.update(users).set({ phone: "61491570156" }).where(eq(users.id, w.ki.id));
      await w.db.update(users).set({ phone: "61491570006" }).where(eq(users.id, w.penerobos.id));
      await setWhatsappSending(w.db, w.admin, true);
    });

    it("holds a message that was waiting, and sends it after unlocking, even days later", async () => {
      await saveReport(w.db, w.penerobos, ref(), COMPLETE, now);
      await changeReport(w.db, w.penerobos, ref(), { type: "submit" }, { now });
      await setSystemLocked(w.db, w.admin, true, { now });
      await run(now);
      expect((await outbox())[0]?.status).toBe("pending");
      const later = new Date(now.getTime() + 3 * 86_400_000);
      await setSystemLocked(w.db, w.admin, false, { now: later });
      await run(later);
      expect(sent).toEqual(["61491570156"]);
    });

    it("makes no reminders, and afterwards only one that is still due that day", async () => {
      // March is due on 7 April, 23:59 in Sydney. Reminders are due at 09:00 on 4, 6 and 7 April.
      const at = (day: number, hour: number) => fromWallClock({ year: 2027, month: 4, day, hour, minute: 0 }, SYDNEY);
      await setSystemLocked(w.db, w.admin, true, { now: at(3, 12) });
      for (const day of [4, 5, 6]) {
        await queueReminders(w.db, at(day, 10));
        await run(at(day, 10));
      }
      expect(await outbox()).toEqual([]);
      await setSystemLocked(w.db, w.admin, false, { now: at(6, 15) });
      await queueReminders(w.db, at(6, 15));
      await run(at(6, 15));
      expect((await outbox()).map((m) => [m.kind, m.status])).toEqual([["remind_penerobos", "sent"]]);
      expect((await outbox())[0]?.key).toContain(":1-days:");
    });
  });
});

describe("Rarotonga, 21 hours behind Sydney in summer", () => {
  const zoneThere = "Pacific/Rarotonga";
  const there = (date: Date) => formatDateTime(date, zoneThere);

  it("has the same month openings and deadlines as everyone, a day earlier on its own calendar", async () => {
    const period = await getPeriod(w.db, { year: 2027, month: 2 }, now);
    expect(there(period.opensAt)).toBe("Minggu 31 Januari, 03.00");
    expect(there(period.deadlineAt)).toBe("Minggu 7 Maret, 02.59");
    const raro = await createKelompok(w.db, w.admin, { name: "Rarotonga", timezone: zoneThere, desaId: w.barat.id });
    const penerobos = await addUser(w.db, "penerobos-rarotonga", { level: "kelompok", role: "penerobos", kelompokId: raro.id });
    const state = async (at: Date) => (await getReport(w.db, penerobos, { kelompokId: raro.id, month: { year: 2027, month: 2 } }, at)).state;
    expect(await state(new Date(period.opensAt.getTime() - 1))).toBe("upcoming");
    expect(await state(period.opensAt)).toBe("draft");
  });

  it("gets every reminder in its own morning, the last one before the deadline has passed", () => {
    const deadline = new Date("2027-03-07T12:59:00Z");
    expect([3, 1, 0].map((days) => there(reminderTime(deadline, days, zoneThere)))).toEqual([
      "Rabu 3 Maret, 09.00",
      "Jumat 5 Maret, 09.00",
      "Sabtu 6 Maret, 09.00",
    ]);
    // Winter in Sydney: 20 hours behind.
    expect(there(reminderTime(new Date("2027-07-07T13:59:00Z"), 0, zoneThere))).toBe("Selasa 6 Juli, 09.00");
    // A deadline before nine in the morning is no reason to move anyone in Sydney.
    expect(reminderTime(new Date("2027-03-06T21:00:00Z"), 0, SYDNEY).toISOString()).toBe("2027-03-06T22:00:00.000Z");
  });

  it("reminds the penerobos and the KI there on the last day", async () => {
    const raro = await createKelompok(w.db, w.admin, { name: "Rarotonga", timezone: zoneThere, desaId: w.barat.id });
    await addUser(w.db, "penerobos-rarotonga", { level: "kelompok", role: "penerobos", kelompokId: raro.id, phone: "68200123" });
    // 6 April, 09:30 in Rarotonga. The deadline is there on 7 April at 03:59.
    await queueReminders(w.db, new Date("2027-04-06T19:30:00Z"));
    const [message] = await w.db.select().from(messageOutbox);
    expect(message).toMatchObject({ kind: "remind_penerobos", toPhone: "68200123" });
    expect(message?.key).toContain(":0-days:");
  });
});

// No number there begins with 0, so this one is nobody's.
it("reads numbers from the Cook Islands", () => {
  expect(parsePhone("00 123", "682")).toBe("68200123");
  expect(parsePhone("+682 00 123", "61")).toBe("68200123");
  expect(parsePhone("0400 000 000", "682")).toBeNull();
  expect(formatPhone("68200123")).toBe("+682 00 123");
});

it("the demo data has the eight kelompok of Desa Timur", async () => {
  const db = await testDb();
  await seedIfEmpty(db);
  expect((await db.select().from(desa)).map((d) => d.name)).toEqual(["Desa Timur"]);
  const all = await db.select().from(kelompok).orderBy(kelompok.sortOrder);
  expect(all.map((k) => k.name)).toEqual(["Sydney 1", "Sydney 2", "Brisbane", "Cairns", "Hobart", "Wellington", "Auckland", "Rarotonga"]);
  expect(all.find((k) => k.slug === "hobart")?.timezone).toBe("Australia/Hobart");
});

const all = path.resolve(import.meta.dirname, "../drizzle");

/** A database as the version before the migration with this name left it. */
async function databaseBefore(migration: string) {
  const before = fs.mkdtempSync(path.join(os.tmpdir(), "laporan-"));
  fs.cpSync(all, before, { recursive: true });
  const journal = JSON.parse(fs.readFileSync(path.join(all, "meta/_journal.json"), "utf8")) as { entries: { tag: string; when: number }[] };
  const ours = journal.entries.findIndex((e) => e.tag.endsWith(`_${migration}`));
  // The migrator skips a migration that is older than the last one it ran.
  expect(journal.entries.map((e) => e.when)).toEqual(journal.entries.map((e) => e.when).sort((a, b) => a - b));
  fs.writeFileSync(path.join(before, "meta/_journal.json"), JSON.stringify({ ...journal, entries: journal.entries.slice(0, ours) }));

  const pg = new PGlite();
  await migrate(drizzle(pg), { migrationsFolder: before });
  fs.rmSync(before, { recursive: true });
  return pg;
}

it("a database from before there were several desa keeps everything, under Desa Timur", async () => {
  const pg = await databaseBefore("banyak_desa");
  await pg.exec(`insert into kelompok (slug, name, timezone) values ('satu', 'Satu', 'Australia/Sydney');
    insert into users (username, name, level, role, kelompok_id, password_hash) values
      ('pengurus-desa', 'x', 'desa', 'pengurus', null, 'x'), ('admin', 'x', 'admin', null, null, 'x'), ('imam-satu', 'x', 'kelompok', 'ki', 1, 'x');
    insert into periods (year, month, deadline_at) values (2026, 12, now());
    insert into reports (kelompok_id, period_id, status, total_jamaah) values (1, 1, 'draft', 60);
    insert into notulen (title, type, visibility, year, month, storage_key, original_name, size_bytes, uploaded_by) values ('Pleno', 'pleno_desa_kelompok', 'all', 2026, 12, 'n', 'n.pdf', 1, 1);
    update faq set answer = 'Jawaban admin' where question like '%lupa kata sandi%'`);
  await migrate(drizzle(pg), { migrationsFolder: all });

  const { rows } = await pg.query("select u.username, d.name, u.blocked_at from users u left join desa d on d.id = u.desa_id order by u.id");
  expect(rows).toEqual([
    { username: "pengurus-desa", name: "Desa Timur", blocked_at: null },
    { username: "admin", name: null, blocked_at: null },
    { username: "imam-satu", name: null, blocked_at: null },
  ]);
  for (const table of ["kelompok", "notulen"]) {
    expect((await pg.query(`select d.slug from ${table} t join desa d on d.id = t.desa_id`)).rows).toEqual([{ slug: "desa-timur" }]);
  }
  expect((await pg.query("select total_jamaah from reports")).rows).toEqual([{ total_jamaah: 60 }]);
  const answers = (await pg.query<{ answer: string }>("select answer from faq where question like '%lupa kata sandi%' or question like '%terkunci%' or question like '%Laporan lainnya%' order by id")).rows;
  expect(answers[0]?.answer).toContain("Kalau kosong, laporan tetap lengkap");
  expect(answers[1]?.answer).toContain("Sistem sedang dikunci admin");
  expect(answers[2]?.answer).toBe("Jawaban admin");
});

it("a report approved under the old rules is locked, and answers admin has changed stay as they are", async () => {
  const pg = await databaseBefore("persetujuan_final");
  await pg.exec(`insert into desa (slug, name) values ('desa', 'Desa');
    insert into kelompok (desa_id, slug, name, timezone) values (1, 'satu', 'Satu', 'Australia/Sydney');
    insert into users (username, name, level, role, kelompok_id, password_hash) values
      ('penerobos-satu', 'x', 'kelompok', 'penerobos', 1, 'x'), ('admin', 'x', 'admin', null, null, 'x');
    insert into periods (year, month, deadline_at) values (2027, 3, '2027-04-07T13:59:00Z');
    insert into reports (kelompok_id, period_id, status, submitted_at, approved_at, grace_ends_at) values
      (1, 1, 'approved', '2027-04-01T23:00:00Z', '2027-04-01T23:30:00Z', '2027-04-02T01:30:00Z');
    insert into settings (key, value) values ('graceMinutes', '120');
    update faq set answer = 'Jawaban admin' where question like 'Ada yang salah%'`);
  await migrate(drizzle(pg), { migrationsFolder: all });

  const db = drizzle(pg, { schema }) as unknown as Db;
  const inside = new Date("2027-04-02T00:00:00Z");
  const own = { id: 1, username: "penerobos-satu", name: "x", level: "kelompok" as const, role: "penerobos" as const, kelompokId: 1, desaId: 1, mustChangePassword: false };
  const ref = { kelompokId: 1, month: { year: 2027, month: 3 } };
  const report = await getReport(db, own, ref, inside);
  expect(report.state).toBe("approved");
  expect(offers(report, own).pullBack).toBe(false);
  await expect(changeReport(db, own, ref, { type: "pull_back" }, { now: inside })).rejects.toThrow("hanya admin");
  expect((await pg.query("select key from settings")).rows).toEqual([]);

  const answers = await listFaq(db);
  const answer = (part: string) => answers.find((f) => f.question.includes(part))?.answer;
  expect(answer("Ada yang salah")).toBe("Jawaban admin");
  expect(answer("terkunci")).toContain("KI sudah menyetujui laporan ini.");
  expect(answer("dilakukan KI")).toContain("KI tanda tangan di layar");
  expect((await getSheet(db, own, ref, inside)).signed).toBeNull();
  for (const f of await listFaq(await testDb())) expect(f.answer).not.toMatch(/waktu untuk memperbaiki|Sisa waktu|“Tidak ada”/);
});

it("reports, history and accounts from before a report could be passed on stay as they are", async () => {
  const pg = await databaseBefore("wakil_ki_dan_tambahan_desa");
  await pg.exec(`insert into desa (slug, name) values ('desa-timur', 'Desa Timur');
    insert into kelompok (desa_id, slug, name, timezone) values (1, 'sydney-1', 'Sydney 1', 'Australia/Sydney'), (1, 'hobart', 'Hobart', 'Australia/Hobart');
    insert into users (username, name, level, role, kelompok_id, password_hash) values
      ('penerobos-sydney1-a', 'a', 'kelompok', 'penerobos', 1, 'x'), ('ki-sydney1', 'b', 'kelompok', 'ki', 1, 'x'), ('wakilki-sydney1-a', 'c', 'kelompok', 'wakil_ki', 1, 'x');
    insert into periods (year, month, deadline_at) values (2027, 3, '2027-04-07T13:59:00Z');
    insert into reports (kelompok_id, period_id, status, submitted_at, submitted_by, approved_at, approved_by, usulan_none) values
      (1, 1, 'submitted', '2027-04-01T23:00:00Z', 1, null, null, true), (2, 1, 'approved', '2027-04-01T23:00:00Z', 1, '2027-04-01T23:30:00Z', 2, false);
    insert into report_bullets (report_id, section, position, body) values (2, 'usulan', 1, 'Contoh');
    insert into report_events (report_id, type, from_status, to_status, revision, actor_id) values (1, 'submitted', 'draft', 'submitted', 1, 1)`);
  const tables = ["users", "kelompok", "periods", "reports", "report_bullets", "report_events"];
  const everything = async () => Promise.all(tables.map(async (table) => (await pg.query<Record<string, unknown>>(`select * from ${table} order by id`)).rows));
  const before = await everything();
  const faqBefore = (await pg.query("select id, question from faq order by id")).rows;
  await migrate(drizzle(pg), { migrationsFolder: all });
  const empty: Record<string, object> = { reports: { passed_to: null }, report_events: { to_user_id: null } };
  expect(await everything()).toEqual(before.map((rows, i) => rows.map((row) => ({ ...row, ...empty[tables[i] ?? ""] }))));
  expect((await pg.query("select id, question from faq order by id")).rows).toEqual(faqBefore);

  const db = drizzle(pg, { schema }) as unknown as Db;
  const penerobos = { id: 1, username: "penerobos-sydney1-a", name: "a", level: "kelompok" as const, role: "penerobos" as const, kelompokId: 1, desaId: 1, mustChangePassword: false };
  expect((await changeReport(db, penerobos, { kelompokId: 1, month }, { type: "pass_on", to: 3 }, { now })).passedTo).toBe(3);
});

it("accounts and signatures from before the Wakil KI and PKU stay as they are, and the new roles fit in", async () => {
  const pg = await databaseBefore("wakil_ki_dan_pku");
  await pg.exec(`insert into desa (slug, name) values ('desa-timur', 'Desa Timur');
    insert into kelompok (desa_id, slug, name, timezone) values (1, 'sydney-1', 'Sydney 1', 'Australia/Sydney');
    insert into users (username, name, level, role, kelompok_id, desa_id, password_hash) values
      ('penerobos-sydney-1', 'a', 'kelompok', 'penerobos', 1, null, 'x'), ('imam-sydney-1', 'b', 'kelompok', 'ki', 1, null, 'x'),
      ('ku-sydney-1', 'c', 'kelompok', 'ku', 1, null, 'x'), ('pengurus-sydney-1', 'd', 'kelompok', 'pengurus', 1, null, 'x'),
      ('ku-desa-timur', 'e', 'desa', 'ku', null, 1, 'x'), ('pengurus-desa-timur', 'f', 'desa', 'pengurus', null, 1, 'x'), ('admin', 'g', 'admin', null, null, null, 'x');
    insert into periods (year, month, deadline_at) values (2027, 3, '2027-04-07T13:59:00Z');
    insert into reports (kelompok_id, period_id, status, approved_at, approved_by) values (1, 1, 'approved', '2027-04-01T23:30:00Z', 2);
    insert into report_signatures (report_id, revision, approved_at, signed_by, signer_name, signature) values (1, 1, '2027-04-01T23:30:00Z', 2, 'b', '[[1, 1, 500, 300]]')`);
  const people = async () => (await pg.query("select id, username, name, level, role::text, kelompok_id, desa_id, active, blocked_at from users order by id")).rows;
  const before = await people();
  const faqBefore = (await pg.query("select * from faq order by id")).rows;
  await migrate(drizzle(pg), { migrationsFolder: all });
  expect(await people()).toEqual(before);
  // One starting answer was corrected later: WhatsApp messages follow the language too.
  const corrected = (f: (typeof faqBefore)[number]) => ((f as { question: string }).question === "Bagaimana mengganti bahasa aplikasi?" ? { ...(f as object), answer: expect.stringContaining("Pesan WhatsApp untuk Anda ikut memakai bahasa ini") } : f);
  expect((await pg.query("select * from faq order by id")).rows.slice(0, faqBefore.length)).toEqual(faqBefore.map(corrected));

  const db = drizzle(pg, { schema }) as unknown as Db;
  const imam = { id: 2, username: "imam-sydney-1", name: "b", level: "kelompok" as const, role: "ki" as const, kelompokId: 1, desaId: 1, mustChangePassword: false };
  expect((await getSheet(db, imam, { kelompokId: 1, month }, now)).signed).toMatchObject({ name: "b", role: "ki" });
  for (const role of schema.userRole.enumValues) {
    await addUser(db, `x-${role}`, { level: "kelompok", role, kelompokId: 1 });
    await addUser(db, `y-${role}`, { level: "desa", role, desaId: 1 });
  }
});
