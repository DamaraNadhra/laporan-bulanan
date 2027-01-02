import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeWaha, type FakeWaha } from "../scripts/fake-waha";
import { PRINT_COOKIE, readPrintPass, withPrintPass } from "@/lib/auth/print-pass";
import { setAccountBlocked } from "@/lib/data/accounts";
import { setLanguage } from "@/lib/data/account";
import { createDesa } from "@/lib/data/desa-list";
import { createKelompok } from "@/lib/data/kelompok";
import { changeReport, saveReport, type ReportRef } from "@/lib/data/reports";
import { setSystemLocked } from "@/lib/data/settings";
import { messageOutbox, periods, settings, users } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import type { Print } from "@/lib/whatsapp/attachment";
import { dispatch } from "@/lib/whatsapp/dispatch";
import { listMessages, sendAgain } from "@/lib/whatsapp/log";
import { queueReminders } from "@/lib/whatsapp/notices";
import { parseSeveral } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { ASK_AGAIN_AFTER_MS, askForDesa, askForDesaPeriod, askForPeriod, askForReport, ownResult } from "@/lib/whatsapp/own";
import { WahaClient } from "@/lib/whatsapp/waha";
import { addUser, COMPLETE, SIGNATURE, testWorld } from "./helpers";

const cookie = vi.hoisted(() => ({ name: "", value: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === cookie.name ? cookie : undefined) }),
  headers: async () => new Headers(),
}));
const usedDb = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db/client", () => ({ getDb: () => usedDb.db }));

// Numbers from the range Australia keeps free for films and books.
const PHONES = { penerobos: "61491570006", ki: "61491570156", ku: "61491570159", penerobosDua: "61491570157", kiDua: "61491570158", desa: "61491570110", admin: "61491570313" };
const month = { year: 2027, month: 3 };
/** Friday 2 April 2027, 11:00 in Sydney. The deadline is Wednesday 7 April, 23:59 in Sydney. */
const now = new Date("2027-04-02T00:00:00Z");
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);

let w: Awaited<ReturnType<typeof testWorld>>;
let ref: ReportRef;
let waha: FakeWaha;
let client: WahaClient;
/** Every PDF that was made: for whom, and of which page. */
let printed: { userId: number; path: string }[];
let duringPrint: () => Promise<unknown>;

const print: Print = async (userId, path) => {
  printed.push({ userId, path });
  await duringPrint();
  return new TextEncoder().encode(`%PDF-${path}#${printed.length}`);
};

beforeEach(async () => {
  vi.stubEnv("APP_URL", "https://laporan.example/");
  w = await testWorld();
  usedDb.db = w.db;
  ref = { kelompokId: w.satu.id, month };
  for (const [who, phone] of Object.entries(PHONES)) {
    await w.db.update(users).set({ phone }).where(eq(users.id, w[who as keyof typeof PHONES].id));
  }
  waha = await startFakeWaha({ status: "WORKING" });
  client = new WahaClient({ url: waha.url, apiKey: waha.apiKey, sendTimeoutMs: 300 });
  printed = [];
  duringPrint = async () => {};
});
afterEach(async () => {
  vi.unstubAllEnvs();
  Object.assign(cookie, { name: "", value: "" });
  await waha.close();
});

const outbox = () => w.db.select().from(messageOutbox).orderBy(asc(messageOutbox.id));
const run = (at: Date) => dispatch(w.db, client, { now: () => at, gapMs: 0, sleep: async () => {}, print });
const turnOn = (since = minutes(-60)) =>
  w.db
    .insert(settings)
    .values({ key: "whatsappSending", value: true, updatedAt: since })
    .onConflictDoUpdate({ target: settings.key, set: { value: true, updatedAt: since } });
/** Sends the report to the KI, and to WhatsApp whatever waits. */
const submit = async (at = now, of: ReportRef = ref, by: Viewer = w.penerobos) => {
  await saveReport(w.db, by, of, COMPLETE, at);
  return changeReport(w.db, by, of, { type: "submit" }, { now: at });
};
const approve = async (at = now) => {
  const { revision } = await submit(at);
  await changeReport(w.db, w.ki, ref, { type: "approve", revision, signature: SIGNATURE }, { now: at });
};
const reopen = (at: Date) => changeReport(w.db, w.admin, ref, { type: "reopen" }, { now: at });
const pdfs = () => waha.sent.filter((m) => m.file);
const to = (phone: string) => `${phone}@c.us`;

describe("the PDF of an approved report", () => {
  beforeEach(() => turnOn());

  it("goes once to the penerobos and the KI of that kelompok, and to nobody else", async () => {
    await approve();
    await run(now);
    await run(minutes(30));
    expect(pdfs().map((m) => m.chatId)).toEqual([to(PHONES.penerobos), to(PHONES.ki)]);
    expect(printed).toEqual([
      { userId: w.penerobos.id, path: "/reports/satu/2027-03/sheet" },
      { userId: w.ki.id, path: "/reports/satu/2027-03/sheet" },
    ]);
    const [first] = pdfs();
    expect(first?.file).toMatchObject({ name: "laporan-satu-2027-03.pdf", type: "application/pdf" });
    expect(first?.file?.bytes.toString()).toBe("%PDF-/reports/satu/2027-03/sheet#1");
    for (const m of pdfs()) {
      expect(m.text).toContain("PDF-nya terlampir");
      expect(m.text).not.toContain("menggantikan");
      expect(m.text).not.toContain(String(COMPLETE.totalJamaah));
    }
    expect((await outbox()).filter((r) => r.kind === "approved").map((r) => [r.status, r.attempts])).toEqual([["sent", 1], ["sent", 1]]);
  });

  it("goes out once with several copies of the app running", async () => {
    await approve();
    await Promise.all([run(now), run(now), run(now)]);
    await run(minutes(30));
    expect(pdfs().map((m) => m.chatId).sort()).toEqual([to(PHONES.penerobos), to(PHONES.ki)].sort());
    expect(printed).toHaveLength(2);
  });

  it("is never sent for a report that is only sent, returned or opened again", async () => {
    const { revision } = await submit();
    await run(now);
    await changeReport(w.db, w.ki, ref, { type: "return", revision, note: "Cek balita." }, { now: minutes(5) });
    await run(minutes(5));
    waha.status = "STOPPED";
    await approve(minutes(10));
    await run(minutes(10));
    await reopen(minutes(20));
    waha.status = "WORKING";
    await run(minutes(20));
    expect(pdfs()).toEqual([]);
    expect(printed).toEqual([]);
  });

  it("goes out again after a correction, and says that it replaces the earlier one", async () => {
    await approve();
    await run(now);
    await reopen(minutes(30));
    await approve(minutes(40));
    await run(minutes(40));
    expect(pdfs().map((m) => [m.chatId, m.text.includes("menggantikan")])).toEqual([
      [to(PHONES.penerobos), false],
      [to(PHONES.ki), false],
      [to(PHONES.penerobos), true],
      [to(PHONES.ki), true],
    ]);
  });

  it("does not claim to replace a PDF that never went out", async () => {
    waha.status = "STOPPED";
    await approve();
    await run(now);
    await reopen(minutes(30));
    await approve(minutes(40));
    waha.status = "WORKING";
    await run(minutes(40));
    expect(pdfs().map((m) => m.text.includes("menggantikan"))).toEqual([false, false]);
  });

  it("is not sent when the report is opened again while the PDF is being made", async () => {
    await approve();
    duringPrint = async () => {
      duringPrint = async () => {};
      await reopen(minutes(1));
    };
    await run(now);
    await run(minutes(5));
    expect(pdfs()).toEqual([]);
    expect(printed).toHaveLength(1);
    expect((await outbox()).filter((r) => r.kind === "approved").map((r) => [r.status, r.lastError])).toEqual([["logged", "obsolete"], ["logged", "obsolete"]]);
  });

  it("is not sent to someone who was removed, moved away, or given another number, also while it is being made", async () => {
    await approve();
    await w.db.update(users).set({ active: false }).where(eq(users.id, w.penerobos.id));
    duringPrint = () => w.db.update(users).set({ kelompokId: w.dua.id }).where(eq(users.id, w.ki.id));
    await run(now);
    expect(printed).toHaveLength(1);
    expect(pdfs()).toEqual([]);

    await w.db.update(users).set({ active: true }).where(eq(users.id, w.penerobos.id));
    await askForReport(w.db, w.penerobos, ref, minutes(1));
    duringPrint = () => w.db.update(users).set({ phone: "61491570737" }).where(eq(users.id, w.penerobos.id));
    await run(minutes(1));
    expect(pdfs()).toEqual([]);
  });

  it("is one message for a penerobos and a KI with the same number", async () => {
    await w.db.update(users).set({ phone: PHONES.penerobos }).where(eq(users.id, w.ki.id));
    await approve();
    await run(now);
    expect(pdfs().map((m) => m.chatId)).toEqual([to(PHONES.penerobos)]);
  });

  it("waits for the morning", async () => {
    const night = new Date("2027-04-02T12:00:00Z"); // 23:00 in Sydney
    await approve(night);
    await run(night);
    expect(printed).toEqual([]);
    await run(new Date("2027-04-02T21:00:00Z"));
    expect(pdfs()).toHaveLength(2);
  });

  it("is not made while the switch is off, and not sent later", async () => {
    await w.db.delete(settings);
    await approve();
    await run(now);
    await turnOn(minutes(10));
    await run(minutes(11));
    expect(printed).toEqual([]);
    expect(waha.sent).toEqual([]);
    expect((await outbox()).map((r) => r.status)).toEqual(["logged", "logged", "logged", "logged"]);
  });

  it("is not repeated without a clear answer", async () => {
    for (const mode of ["error", "lost", "slow"] as const) {
      await approve();
      await w.db.delete(messageOutbox);
      waha.sent.length = 0;
      const id = await askForReport(w.db, w.ki, ref, now);
      waha.mode = mode;
      await run(now);
      waha.mode = "ok";
      await run(minutes(60));
      expect((await outbox()).map((r) => [r.id, r.status])).toEqual([[id, "unknown"]]);
      expect(pdfs()).toHaveLength(mode === "error" ? 0 : 1);
      await reopen(minutes(1));
    }
  });

  it("is tried again when the PDF cannot be made, and then left to admin", async () => {
    await approve();
    duringPrint = () => Promise.reject(new Error("no browser"));
    for (const at of [0, 5, 10, 15, 20]) await run(minutes(at));
    expect(pdfs()).toEqual([]);
    expect(printed).toHaveLength(6);
    const failed = (await outbox()).filter((r) => r.kind === "approved");
    expect(failed.map((r) => [r.status, r.lastError])).toEqual([["failed", "no_pdf"], ["failed", "no_pdf"]]);

    duringPrint = async () => {};
    await sendAgain(w.db, w.admin, failed[0]?.id ?? 0, minutes(30));
    await run(minutes(30));
    expect(pdfs().map((m) => m.chatId)).toEqual([to(PHONES.penerobos)]);
    await reopen(minutes(40));
    await expect(sendAgain(w.db, w.admin, failed[1]?.id ?? 0, minutes(41))).rejects.toMatchObject({ code: "obsolete" });
  });

  it("is not made for a number without WhatsApp", async () => {
    waha.unknownNumbers.add(PHONES.penerobos).add(PHONES.ki);
    await approve();
    await run(now);
    expect(printed).toEqual([]);
    expect((await outbox()).filter((r) => r.kind === "approved").map((r) => r.lastError)).toEqual(["no_whatsapp", "no_whatsapp"]);
  });
});

describe("asking for a PDF", () => {
  beforeEach(() => turnOn());
  const approved = async () => {
    await approve();
    await w.db.delete(messageOutbox);
  };

  it("sends it to the number of the person asking and only there, for everyone who may open the report", async () => {
    await approved();
    const people = ["penerobos", "ki", "ku", "desa", "admin"] as const;
    for (const who of people) await askForReport(w.db, w[who], ref, now);
    await run(now);
    expect(pdfs().map((m) => m.chatId)).toEqual(people.map((who) => to(PHONES[who])));
    expect(printed.map((p) => p.userId)).toEqual(people.map((who) => w[who].id));
  });

  it("is refused for another kelompok, and for a report that is not approved, to admin too", async () => {
    for (const who of ["penerobos", "ki", "desa", "admin"] as const) {
      await expect(askForReport(w.db, w[who], ref, now)).rejects.toMatchObject({ code: "not_approved" });
    }
    await submit();
    await expect(askForReport(w.db, w.admin, ref, now)).rejects.toMatchObject({ code: "not_approved" });
    await changeReport(w.db, w.penerobos, ref, { type: "pull_back" }, { now });
    await approved();
    for (const who of ["penerobosDua", "kiDua"] as const) await expect(askForReport(w.db, w[who], ref, now)).rejects.toThrow(NotFoundError);
    expect(await outbox()).toEqual([]);
  });

  it("needs a registered number", async () => {
    await approved();
    await w.db.update(users).set({ phone: null }).where(eq(users.id, w.ku.id));
    await expect(askForReport(w.db, w.ku, ref, now)).rejects.toMatchObject({ code: "no_phone" });
  });

  it("is one message for two taps, and a new one only when someone asks again later", async () => {
    await approved();
    const [a, b] = await Promise.all([askForReport(w.db, w.ku, ref, now), askForReport(w.db, w.ku, ref, now)]);
    expect(a).toBe(b);
    await run(now);
    expect(await askForReport(w.db, w.ku, ref, minutes(5))).toBe(a);
    await run(minutes(5));
    expect(pdfs()).toHaveLength(1);
    const later = new Date(now.getTime() + ASK_AGAIN_AFTER_MS + 1);
    expect(await askForReport(w.db, w.ku, ref, later)).not.toBe(a);
    await run(later);
    expect(pdfs()).toHaveLength(2);
  });

  it("says what happened, only to the person who asked, and never shows the whole number", async () => {
    await approved();
    const id = await askForReport(w.db, w.ku, ref, now);
    await run(now);
    expect(await ownResult(w.db, w.ku, id, now)).toEqual({ ok: true, title: "PDF terkirim", text: "Pukul 11.00 ke nomor Anda yang berakhiran 159." });
    await expect(ownResult(w.db, w.ki, id, now)).rejects.toThrow(NotFoundError);

    const night = new Date("2027-04-02T12:00:00Z");
    const waiting = await askForReport(w.db, w.ki, ref, night);
    await run(night);
    expect((await ownResult(w.db, w.ki, waiting, night)).title).toBe("PDF dikirim pukul 08.00");
    expect(pdfs()).toHaveLength(1);
  });

  it("is only logged while the switch is off, and can be asked for once it is on", async () => {
    await approved();
    await w.db.delete(settings);
    const off = await askForReport(w.db, w.ku, ref, now);
    await run(now);
    expect((await ownResult(w.db, w.ku, off, now)).text).toContain("belum dinyalakan");
    await turnOn(minutes(1));
    await askForReport(w.db, w.ku, ref, minutes(2));
    await run(minutes(2));
    expect(pdfs()).toHaveLength(1);
  });

  it("counts as the earlier PDF when the report is corrected", async () => {
    await approved();
    await askForReport(w.db, w.ki, ref, now);
    await run(now);
    await reopen(minutes(10));
    await approve(minutes(20));
    await run(minutes(20));
    const last = pdfs().slice(1);
    expect(last.map((m) => [m.chatId, m.text.includes("menggantikan")])).toEqual([[to(PHONES.penerobos), false], [to(PHONES.ki), true]]);
  });

  it("gives desa and admin the desa report, and nobody else", async () => {
    await expect(askForDesa(w.db, w.desa, month, now)).rejects.toMatchObject({ code: "not_approved" });
    await approved();
    for (const who of ["penerobos", "ki", "ku"] as const) await expect(askForDesa(w.db, w[who], month, now)).rejects.toThrow(ForbiddenError);
    await askForDesa(w.db, w.desa, month, now);
    await askForDesa(w.db, w.admin, month, now);
    await run(now);
    expect(pdfs().map((m) => [m.chatId, m.file?.name])).toEqual([
      [to(PHONES.desa), "laporan-desa-2027-03.pdf"],
      [to(PHONES.admin), "laporan-desa-2027-03.pdf"],
    ]);
    expect(printed[0]).toEqual({ userId: w.desa.id, path: "/desa/2027-03/report" });
  });

  it("makes the desa report again when a report in it is opened again meanwhile", async () => {
    await approve();
    const other = { kelompokId: w.dua.id, month };
    const { revision } = await submit(now, other, w.penerobosDua);
    await changeReport(w.db, w.kiDua, other, { type: "approve", revision, signature: SIGNATURE }, { now });
    await w.db.delete(messageOutbox);
    await askForDesa(w.db, w.desa, month, now);
    duringPrint = async () => {
      duringPrint = async () => {};
      await reopen(minutes(1));
    };
    await run(now);
    expect(pdfs().map((m) => m.file?.bytes.toString())).toEqual(["%PDF-/desa/2027-03/report#2"]);

    await askForDesa(w.db, w.admin, month, minutes(2));
    duringPrint = () => changeReport(w.db, w.admin, other, { type: "reopen" }, { now: minutes(2) }).catch(() => null);
    await run(minutes(2));
    expect(pdfs()).toHaveLength(1);
  });

  it("shows admin in the log what went out, without a copy of the PDF", async () => {
    await approved();
    await askForReport(w.db, w.ku, ref, now);
    await run(now);
    const { messages } = await listMessages(w.db, w.admin, {}, now);
    expect(messages).toMatchObject([{ kind: "own_report", to: "KU Satu", state: "sent" }]);
    expect(JSON.stringify(await outbox())).not.toContain("%PDF");
  });
});

it("says in the language of the person asking what the PDF is, and makes the same PDF", async () => {
  await turnOn();
  await approve();
  const range = { from: { year: 2027, month: 1 }, to: month };
  const asked = async (at: Date) => {
    await askForReport(w.db, w.desa, ref, at);
    await askForPeriod(w.db, w.desa, { kelompokId: w.satu.id, range }, at);
    await askForDesa(w.db, w.desa, month, at);
    await askForDesaPeriod(w.db, w.desa, range, at);
    printed = [];
    const before = waha.sent.length;
    await run(at);
    return { said: waha.sent.slice(before).filter((m) => m.chatId === to(PHONES.desa)).map((m) => m.text.split("\n\n")[1]), files: pdfs().slice(-4).map((m) => m.file?.name), pages: printed.map((p) => p.path) };
  };
  await run(now);
  const id = await asked(now);
  await setLanguage(w.db, w.desa, "en");
  const en = await asked(new Date(now.getTime() + ASK_AGAIN_AFTER_MS + 60_000));
  expect(id.said[0]).toBe("Ini PDF laporan Maret 2027 kelompok Satu yang Anda minta.");
  expect(en.said).toEqual([
    "Here is the PDF you asked for: the March 2027 report of kelompok Satu.",
    expect.stringMatching(/^Here is the PDF you asked for: the January–March 2027 report of kelompok Satu\./),
    expect.stringMatching(/^Here is the PDF you asked for: the March 2027 report of Desa Timur\./),
    expect.stringMatching(/^Here is the PDF you asked for: the January–March 2027 report of Desa Timur\./),
  ]);
  expect(en.pages).toHaveLength(4);
  expect([en.pages, en.files]).toEqual([id.pages, id.files]);
});

describe("asking for a PDF over several months", () => {
  const range = { from: { year: 2027, month: 1 }, to: month };
  const satu = () => ({ kelompokId: w.satu.id, range });
  const PATH = "/reports/satu/period/2027-01_2027-03";
  beforeEach(() => turnOn());
  const approved = async () => {
    await approve();
    await w.db.delete(messageOutbox);
  };

  it("sends it to the number of the person asking and only there, for everyone who may open it", async () => {
    await approved();
    const people = ["penerobos", "ki", "ku", "desa", "admin"] as const;
    for (const who of people) await askForPeriod(w.db, w[who], satu(), now);
    await run(now);
    await run(minutes(5));
    expect(pdfs().map((m) => m.chatId)).toEqual(people.map((who) => to(PHONES[who])));
    expect(printed).toEqual(people.map((who) => ({ userId: w[who].id, path: PATH })));
    const [first] = pdfs();
    expect(first?.file?.name).toBe("laporan-satu-2027-01-sampai-2027-03.pdf");
    expect(first?.text).toContain("PDF laporan Januari–Maret 2027 kelompok Satu");
    expect(first?.text).toContain(`https://laporan.example${PATH}`);
    expect(first?.text).not.toContain(String(COMPLETE.totalJamaah));
  });

  it("is refused for another kelompok, and while no month in it is approved, to admin too", async () => {
    await submit();
    for (const who of ["penerobos", "ki", "desa", "admin"] as const) {
      await expect(askForPeriod(w.db, w[who], satu(), now)).rejects.toMatchObject({ code: "not_approved" });
    }
    await expect(askForDesaPeriod(w.db, w.admin, range, now)).rejects.toMatchObject({ code: "not_approved" });
    await changeReport(w.db, w.penerobos, ref, { type: "pull_back" }, { now });
    await approved();
    for (const who of ["penerobosDua", "kiDua"] as const) await expect(askForPeriod(w.db, w[who], satu(), now)).rejects.toThrow(NotFoundError);
    // Approved, but in the month before the period: that one is only compared with.
    const later = { from: { year: 2027, month: 4 }, to: { year: 2027, month: 6 } };
    await expect(askForPeriod(w.db, w.admin, { ...satu(), range: later }, now)).rejects.toMatchObject({ code: "not_approved" });
    expect(await outbox()).toEqual([]);
  });

  it("gives desa and admin the desa report, and nobody else", async () => {
    await approved();
    for (const who of ["penerobos", "ki", "ku"] as const) await expect(askForDesaPeriod(w.db, w[who], range, now)).rejects.toThrow(ForbiddenError);
    for (const who of ["desa", "admin"] as const) await askForDesaPeriod(w.db, w[who], range, now);
    await run(now);
    expect(pdfs().map((m) => [m.chatId, m.file?.name])).toEqual([
      [to(PHONES.desa), "laporan-desa-2027-01-sampai-2027-03.pdf"],
      [to(PHONES.admin), "laporan-desa-2027-01-sampai-2027-03.pdf"],
    ]);
    expect(printed[0]).toEqual({ userId: w.desa.id, path: "/desa/period/2027-01_2027-03" });
  });

  it("is not sent once the last approved month is opened again, or the person has moved away, also while it is being made", async () => {
    await approved();
    await askForPeriod(w.db, w.ku, satu(), now);
    await askForDesaPeriod(w.db, w.desa, range, now);
    duringPrint = async () => {
      duringPrint = async () => {};
      await reopen(minutes(1));
    };
    await run(minutes(1));
    expect(pdfs()).toEqual([]);
    expect(printed).toHaveLength(1);

    await approve(minutes(20));
    await w.db.delete(messageOutbox);
    await askForPeriod(w.db, w.ki, satu(), minutes(20));
    duringPrint = () => w.db.update(users).set({ kelompokId: w.dua.id }).where(eq(users.id, w.ki.id));
    await run(minutes(20));
    expect(pdfs()).toEqual([]);
    expect((await outbox()).map((r) => [r.kind, r.status, r.lastError])).toEqual([["own_period", "logged", "obsolete"]]);
  });

  it("is made again when a report in it changes meanwhile", async () => {
    await approve();
    const other = { kelompokId: w.dua.id, month };
    const { revision } = await submit(now, other, w.penerobosDua);
    await changeReport(w.db, w.kiDua, other, { type: "approve", revision, signature: SIGNATURE }, { now });
    await w.db.delete(messageOutbox);
    await askForDesaPeriod(w.db, w.desa, range, now);
    duringPrint = async () => {
      duringPrint = async () => {};
      await reopen(minutes(1));
    };
    await run(now);
    expect(pdfs().map((m) => m.file?.bytes.toString())).toEqual(["%PDF-/desa/period/2027-01_2027-03#2"]);
  });

  it("is one message for two taps, and another period is another message", async () => {
    await approved();
    const [a, b] = await Promise.all([askForPeriod(w.db, w.ku, satu(), now), askForPeriod(w.db, w.ku, satu(), now)]);
    expect(a).toBe(b);
    const semester = { from: range.from, to: { year: 2027, month: 6 } };
    expect(await askForPeriod(w.db, w.ku, { ...satu(), range: semester }, now)).not.toBe(a);
    await run(now);
    expect(pdfs()).toHaveLength(2);
    expect((await ownResult(w.db, w.ku, a, now)).title).toBe("PDF terkirim");
    const { messages } = await listMessages(w.db, w.admin, {}, now);
    expect(messages.map((m) => m.kind)).toEqual(["own_period", "own_period"]);
  });

  it("can be sent again by admin", async () => {
    await approved();
    waha.unknownNumbers.add(PHONES.ku);
    const id = await askForPeriod(w.db, w.ku, satu(), now);
    await run(now);
    waha.unknownNumbers.clear();
    await sendAgain(w.db, w.admin, id, minutes(5));
    await run(minutes(5));
    expect(printed).toEqual([{ userId: w.ku.id, path: PATH }]);
    expect(pdfs()).toHaveLength(1);
  });

  it("is not for one month, which has its own page", () => {
    expect(parseSeveral("2027-01_2027-03")).toEqual(range);
    for (const key of ["2027-03_2027-03", "2027-03_2027-01", "2027-03", "x"]) expect(parseSeveral(key)).toBeNull();
  });
});

describe("the reminder three days before the deadline", () => {
  const threeDays = new Date("2027-04-03T23:00:00Z"); // 09:00 on 4 April in Sydney
  const copies = async () => (await outbox()).filter((r) => r.kind === "remind_ki_copy").map((r) => r.toPhone);

  it("also goes to that kelompok's KI, who can tell it is a copy; the other two do not", async () => {
    await turnOn();
    for (let t = threeDays.getTime() - 86_400_000; t < threeDays.getTime() + 4 * 86_400_000; t += 1_800_000) {
      await Promise.all([queueReminders(w.db, new Date(t)), queueReminders(w.db, new Date(t))]);
      await run(new Date(t));
    }
    const ki = waha.sent.filter((m) => m.chatId === to(PHONES.ki));
    expect(ki).toHaveLength(1);
    expect(ki[0]?.text).toContain("Tembusan untuk KI. Pengingat ini ditujukan ke penerobos.");
    expect(ki[0]?.text).toContain("Batas kirim: Rabu 7 April, 23.59 waktu Sydney.");
    expect(waha.sent.filter((m) => m.chatId === to(PHONES.kiDua))).toHaveLength(1);
    expect(waha.sent.filter((m) => m.chatId === to(PHONES.penerobos))).toHaveLength(3);
    expect(waha.sent.every((m) => [PHONES.penerobos, PHONES.ki, PHONES.penerobosDua, PHONES.kiDua].map(to).includes(m.chatId))).toBe(true);
  }, 60_000);

  it("is not copied once the report is with the KI, also when it was sent just before", async () => {
    await turnOn();
    waha.status = "STOPPED";
    await queueReminders(w.db, threeDays);
    expect(await copies()).toEqual([PHONES.ki, PHONES.kiDua]);
    await submit(new Date(threeDays.getTime() + 60_000));
    waha.status = "WORKING";
    await run(new Date(threeDays.getTime() + 120_000));
    expect(waha.sent.filter((m) => m.chatId === to(PHONES.ki)).map((m) => m.text.includes("Tembusan"))).toEqual([false]);
  });

  it("is one message when penerobos and KI share a number, and none for a KI without one", async () => {
    await w.db.update(users).set({ phone: PHONES.penerobos }).where(eq(users.id, w.ki.id));
    await w.db.update(users).set({ phone: null }).where(eq(users.id, w.kiDua.id));
    await queueReminders(w.db, threeDays);
    expect((await outbox()).map((r) => [r.kind, r.toPhone])).toEqual([
      ["remind_penerobos", PHONES.penerobos],
      ["remind_penerobos", PHONES.penerobosDua],
    ]);
  });

  it("follows a deadline that admin moved", async () => {
    await turnOn();
    await queueReminders(w.db, threeDays);
    await w.db.update(periods).set({ deadlineAt: new Date("2027-04-10T13:59:00Z") }).where(eq(periods.month, 3));
    await run(threeDays);
    expect(waha.sent).toEqual([]);
  });
});

describe("the pass our own browser prints with", () => {
  const PAGE = "/reports/satu/2027-03/sheet";
  const show = (value: string) => Object.assign(cookie, { name: PRINT_COOKIE, value });

  it("opens one page as one person, and only while the PDF is made", async () => {
    const { requireViewer } = await import("@/lib/auth/current");
    let token = "";
    await withPrintPass(w.ki.id, PAGE, async (t) => {
      token = t;
      show(t);
      expect(await requireViewer({ returnTo: PAGE, printable: true })).toMatchObject({ id: w.ki.id, role: "ki" });
      // Another page, a page that is not printed, and every action: as if nobody is signed in.
      await expect(requireViewer({ returnTo: "/reports/dua/2027-03/sheet", printable: true })).rejects.toThrow("NEXT_REDIRECT");
      await expect(requireViewer({ returnTo: PAGE })).rejects.toThrow("NEXT_REDIRECT");
      await expect(requireViewer()).rejects.toThrow("NEXT_REDIRECT");
    });
    expect(readPrintPass(token)).toBeNull();
    await expect(requireViewer({ returnTo: PAGE, printable: true })).rejects.toThrow("NEXT_REDIRECT");
  });

  it("is over after a failure and after two minutes, and cannot be guessed", async () => {
    let token = "";
    await expect(withPrintPass(w.ki.id, PAGE, async (t) => Promise.reject(new Error((token = t))))).rejects.toThrow();
    expect(readPrintPass(token)).toBeNull();
    expect(readPrintPass("")).toBeNull();
    expect(readPrintPass("x".repeat(43))).toBeNull();
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      await withPrintPass(w.ki.id, PAGE, async (t) => {
        expect(readPrintPass(t)).toMatchObject({ userId: w.ki.id });
        vi.setSystemTime(Date.now() + 121_000);
        expect(readPrintPass(t)).toBeNull();
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not work for an account that was removed, and skips the question about the password", async () => {
    const { requireViewer } = await import("@/lib/auth/current");
    await withPrintPass(w.ki.id, PAGE, async (t) => {
      show(t);
      await w.db.update(users).set({ mustChangePassword: true }).where(eq(users.id, w.ki.id));
      expect(await requireViewer({ returnTo: PAGE, printable: true })).toMatchObject({ id: w.ki.id });
      await w.db.update(users).set({ active: false }).where(eq(users.id, w.ki.id));
      await expect(requireViewer({ returnTo: PAGE, printable: true })).rejects.toThrow("NEXT_REDIRECT");
    });
  });
});

describe("with several desa", () => {
  const range = { from: { year: 2027, month: 1 }, to: month };
  let barat: { id: number };
  let desaBarat: Viewer;
  let approvePerth: (at?: Date) => Promise<void>;
  let reopenPerth: (at: Date) => Promise<unknown>;

  beforeEach(async () => {
    await turnOn();
    barat = await createDesa(w.db, w.admin, "Barat");
    const perth = await createKelompok(w.db, w.admin, { name: "Perth", timezone: "Australia/Perth", desaId: barat.id });
    const own = (role: Viewer["role"]) => ({ level: "kelompok" as const, role, kelompokId: perth.id });
    const penerobos = await addUser(w.db, "penerobos-perth", own("penerobos"));
    const ki = await addUser(w.db, "imam-perth", own("ki"));
    desaBarat = await addUser(w.db, "pengurus-desa-barat", { level: "desa", role: "pengurus", desaId: barat.id, phone: "61491570737" });
    const of = { kelompokId: perth.id, month };
    approvePerth = async (at = now) => {
      const { revision } = await submit(at, of, penerobos);
      await changeReport(w.db, ki, of, { type: "approve", revision, signature: SIGNATURE }, { now: at });
      await w.db.delete(messageOutbox);
    };
    reopenPerth = (at) => changeReport(w.db, w.admin, of, { type: "reopen" }, { now: at });
  });

  it("sends the desa of the person asking, and to admin the one that was chosen", async () => {
    await approve();
    await approvePerth();
    for (const viewer of [w.desa, desaBarat]) {
      await askForDesa(w.db, viewer, month, now);
      await askForDesaPeriod(w.db, viewer, range, now);
    }
    for (const slug of ["desa", "desa-barat"]) {
      await askForDesa(w.db, w.admin, month, now, slug);
      await askForDesaPeriod(w.db, w.admin, range, now, slug);
    }
    await run(now);
    expect(pdfs().map((m, i) => [m.chatId, m.file?.name, printed[i]?.path])).toEqual([
      [to(PHONES.desa), "laporan-desa-2027-03.pdf", "/desa/2027-03/report"],
      [to(PHONES.desa), "laporan-desa-2027-01-sampai-2027-03.pdf", "/desa/period/2027-01_2027-03"],
      [to("61491570737"), "laporan-desa-barat-2027-03.pdf", "/desa/2027-03/report"],
      [to("61491570737"), "laporan-desa-barat-2027-01-sampai-2027-03.pdf", "/desa/period/2027-01_2027-03"],
      [to(PHONES.admin), "laporan-desa-2027-03.pdf", "/desa/2027-03/report?desa=desa"],
      [to(PHONES.admin), "laporan-desa-2027-01-sampai-2027-03.pdf", "/desa/period/2027-01_2027-03?desa=desa"],
      [to(PHONES.admin), "laporan-desa-barat-2027-03.pdf", "/desa/2027-03/report?desa=desa-barat"],
      [to(PHONES.admin), "laporan-desa-barat-2027-01-sampai-2027-03.pdf", "/desa/period/2027-01_2027-03?desa=desa-barat"],
    ]);
    expect(pdfs()[2]?.text).toContain("laporan Desa Barat Maret 2027");
    expect(pdfs()[7]?.text).toContain("https://laporan.example/desa/period/2027-01_2027-03?desa=desa-barat");
  });

  it("refuses another desa, and does not count what another desa has approved", async () => {
    await approve();
    await expect(askForDesa(w.db, w.desa, month, now, "desa-barat")).rejects.toThrow(NotFoundError);
    await expect(askForDesaPeriod(w.db, desaBarat, range, now, "desa")).rejects.toThrow(NotFoundError);
    await expect(askForPeriod(w.db, desaBarat, { kelompokId: w.satu.id, range }, now)).rejects.toThrow(NotFoundError);
    await expect(askForReport(w.db, desaBarat, ref, now)).rejects.toThrow(NotFoundError);
    await expect(askForDesa(w.db, desaBarat, month, now)).rejects.toMatchObject({ code: "not_approved" });
    await expect(askForDesaPeriod(w.db, w.admin, range, now, "desa-barat")).rejects.toMatchObject({ code: "not_approved" });
  });

  it("makes a PDF again only for a change in its own desa", async () => {
    await approve();
    await approvePerth();
    await askForDesa(w.db, w.desa, month, now);
    duringPrint = () => reopenPerth(minutes(1));
    await run(minutes(1));
    expect(printed).toHaveLength(1);
    expect(pdfs()).toHaveLength(1);
  });

  it("sends nothing to someone who went to another desa meanwhile", async () => {
    await approve();
    await w.db.delete(messageOutbox);
    await askForDesa(w.db, w.desa, month, now);
    await askForReport(w.db, w.desa, ref, now);
    await askForPeriod(w.db, w.desa, { kelompokId: w.satu.id, range }, now);
    duringPrint = () => w.db.update(users).set({ desaId: barat.id }).where(eq(users.id, w.desa.id));
    await run(now);
    expect(pdfs()).toEqual([]);
    expect(printed).toHaveLength(1);
    expect((await outbox()).map((r) => r.lastError)).toEqual(["obsolete", "obsolete", "obsolete"]);
  });

  it("prints the page of the desa in the address, and no other with the same pass", async () => {
    await approve();
    await approvePerth();
    const { loadDesaMonth } = await import("@/app/desa/load");
    const { loadDesaPeriod } = await import("@/app/desa/period/[range]/load");
    const month = (desa?: string) => loadDesaMonth(Promise.resolve({ month: "2027-03" }), Promise.resolve({ desa }), routes.desaReport, now);
    const several = (desa?: string) => loadDesaPeriod(Promise.resolve({ range: "2027-01_2027-03" }), Promise.resolve({ desa }), now);
    for (const [path, load] of [[routes.desaReport("2027-03", "desa-barat"), month], [routes.desaPeriod("2027-01_2027-03", "desa-barat"), several]] as const) {
      await withPrintPass(w.admin.id, path, async (token) => {
        Object.assign(cookie, { name: PRINT_COOKIE, value: token });
        expect((await load("desa-barat")).data.name).toBe("Desa Barat");
        await expect(load("desa")).rejects.toThrow("NEXT_REDIRECT");
        await expect(load()).rejects.toThrow("NEXT_REDIRECT");
      });
    }
  });

  it("still sends what was asked for before there were several", async () => {
    await approve();
    await w.db.delete(messageOutbox);
    const id = await askForDesa(w.db, w.desa, month, now);
    const [row] = await outbox();
    await w.db.update(messageOutbox).set({ key: row?.key.replace(/:desa-\d+/, "") }).where(eq(messageOutbox.id, id));
    await run(now);
    expect(pdfs().map((m) => m.file?.name)).toEqual(["laporan-desa-2027-03.pdf"]);
  });
});

describe("a blocked account", () => {
  beforeEach(() => turnOn());

  it("gets no PDF, also when it is blocked while the PDF is being made", async () => {
    await approve();
    await setAccountBlocked(w.db, w.admin, w.penerobos.id, true);
    duringPrint = () => setAccountBlocked(w.db, w.admin, w.ki.id, true);
    await run(now);
    expect(pdfs()).toEqual([]);
    expect(printed.map((p) => p.userId)).toEqual([w.ki.id]);
    expect((await outbox()).filter((r) => r.kind === "approved").map((r) => [r.status, r.lastError])).toEqual([["logged", "obsolete"], ["logged", "obsolete"]]);
  });

  it("cannot be printed for", async () => {
    const { requireViewer } = await import("@/lib/auth/current");
    const page = "/reports/satu/2027-03/sheet";
    await withPrintPass(w.ki.id, page, async (token) => {
      Object.assign(cookie, { name: PRINT_COOKIE, value: token });
      expect(await requireViewer({ returnTo: page, printable: true })).toMatchObject({ id: w.ki.id, desaId: w.desa.desaId });
      await setAccountBlocked(w.db, w.admin, w.ki.id, true);
      await expect(requireViewer({ returnTo: page, printable: true })).rejects.toThrow("NEXT_REDIRECT");
    });
  });
});

describe("while the system is locked", () => {
  beforeEach(() => turnOn());

  it("no PDF goes out: a new wish is refused, and what waited goes out once after unlocking", async () => {
    await approve();
    await setSystemLocked(w.db, w.admin, true, { now });
    for (const viewer of [w.ku, w.admin]) await expect(askForReport(w.db, viewer, ref, now)).rejects.toMatchObject({ code: "system_locked" });
    await run(minutes(5));
    expect(printed).toEqual([]);
    await setSystemLocked(w.db, w.admin, false, { now: minutes(10) });
    await run(minutes(10));
    await run(minutes(20));
    expect(pdfs().map((m) => m.chatId)).toEqual([to(PHONES.penerobos), to(PHONES.ki)]);
  });

  it("a PDF that was being made waits too, and it is no failed try", async () => {
    await approve();
    duringPrint = () => setSystemLocked(w.db, w.admin, true, { now });
    await run(now);
    expect(pdfs()).toEqual([]);
    expect(printed).toHaveLength(1);
    expect((await outbox()).filter((r) => r.kind === "approved").map((r) => [r.status, r.attempts])).toEqual([["pending", 0], ["pending", 0]]);
    duringPrint = async () => {};
    await setSystemLocked(w.db, w.admin, false, { now: minutes(30) });
    await run(minutes(30));
    expect(pdfs()).toHaveLength(2);
  });
});
