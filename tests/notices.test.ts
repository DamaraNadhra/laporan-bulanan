import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeWaha, type FakeWaha } from "../scripts/fake-waha";
import { STEPS } from "@/app/admin/whatsapp/notifications/steps";
import { botTitle, headline, reached } from "@/app/admin/whatsapp/states";
import { updateAccount } from "@/lib/data/accounts";
import { reopenReport } from "@/lib/data/admin-home";
import { listHistory } from "@/lib/data/history";
import { getNoticeSettings } from "@/lib/data/notices";
import { changeReport, saveReport, type ReportRef } from "@/lib/data/reports";
import { setNoticeSwitch, setWhatsappSending } from "@/lib/data/settings";
import { messageOutbox, settings, users } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { english, indonesian } from "@/lib/language";
import { dispatch } from "@/lib/whatsapp/dispatch";
import { sendAgain } from "@/lib/whatsapp/log";
import { queueReminders } from "@/lib/whatsapp/notices";
import { askForReport } from "@/lib/whatsapp/own";
import { whyNotTold } from "@/lib/whatsapp/review-link";
import { RECEIVERS, SWITCHES, switchOf, type Audience } from "@/lib/whatsapp/switches";
import { WahaClient } from "@/lib/whatsapp/waha";
import { addUser, COMPLETE, SIGNATURE, testWorld } from "./helpers";

// Numbers from the range Australia keeps free for films and books.
const PHONES = { penerobos: "61491570006", ki: "61491570156", admin: "61491570313" };
const month = { year: 2027, month: 3 };
/** Friday 2 April 2027, 11:00 in Sydney. The deadline is Wednesday 7 April, 23:59 in Sydney. */
const now = new Date("2027-04-02T00:00:00Z");
const hours = (n: number) => new Date(now.getTime() + n * 3_600_000);

let w: Awaited<ReturnType<typeof testWorld>>;
let ref: ReportRef;
let waha: FakeWaha;
let client: WahaClient;

beforeEach(async () => {
  vi.stubEnv("APP_URL", "https://laporan.example/");
  w = await testWorld();
  ref = { kelompokId: w.satu.id, month };
  for (const [who, phone] of Object.entries(PHONES)) {
    await w.db.update(users).set({ phone }).where(eq(users.id, w[who as keyof typeof PHONES].id));
  }
  await w.db.insert(settings).values({ key: "whatsappSending", value: true, updatedAt: hours(-1) });
  waha = await startFakeWaha({ status: "WORKING" });
  client = new WahaClient({ url: waha.url, apiKey: waha.apiKey, sendTimeoutMs: 300 });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await waha.close();
});

const outbox = () => w.db.select().from(messageOutbox).orderBy(asc(messageOutbox.id));
const run = (at: Date) => dispatch(w.db, client, { now: () => at, gapMs: 0, sleep: async () => {}, print: async () => new TextEncoder().encode("%PDF-") });
const submit = async (at = now) => {
  await saveReport(w.db, w.penerobos, ref, COMPLETE, at);
  return changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now: at });
};
const approve = async (at = now) => {
  const { revision } = await submit(at);
  await changeReport(w.db, w.ki, ref, { type: "approve", revision, signature: SIGNATURE }, { now: at });
};
const off = (...names: (typeof SWITCHES)[number][]) => Promise.all(names.map((name) => setNoticeSwitch(w.db, w.admin, name, false)));
const to = (phone: string) => `${phone}@c.us`;
const setPhone = (id: number, phone: string | null) => w.db.update(users).set({ phone }).where(eq(users.id, id));

describe("the message to admin when a KI approves", () => {
  const toAdmin = async () => (await outbox()).filter((r) => r.kind === "approved_admin");

  it("asks to look at the report, on admin's side, without figures or a PDF", async () => {
    await approve();
    await run(now);
    const sent = waha.sent.filter((m) => m.chatId === to(PHONES.admin));
    expect(sent).toHaveLength(1);
    expect(sent[0]?.file).toBeFalsy();
    expect(sent[0]?.text).toContain("Laporan Maret 2027 kelompok Satu sudah disetujui KI");
    expect(sent[0]?.text).toContain('Silakan diperiksa. Kalau ada yang salah, tekan "Buka lagi"');
    expect(sent[0]?.text).toContain("https://laporan.example/admin/months/2027-03/satu");
    expect(sent[0]?.text).not.toContain(String(COMPLETE.totalJamaah));
  });

  it("goes to every admin in use with a number, once for each number", async () => {
    const more = { level: "admin", role: null } as const;
    const second = await addUser(w.db, "admin-b", { ...more, phone: "61491570110" });
    await addUser(w.db, "admin-c", { ...more, phone: PHONES.admin });
    await addUser(w.db, "admin-d", more);
    const blocked = await addUser(w.db, "admin-e", { ...more, phone: "61491570157" });
    await w.db.update(users).set({ blockedAt: now }).where(eq(users.id, blocked.id));
    const removed = await addUser(w.db, "admin-f", { ...more, phone: "61491570158" });
    await w.db.update(users).set({ active: false }).where(eq(users.id, removed.id));
    await approve();
    expect((await toAdmin()).map((r) => r.toUserId)).toEqual([w.admin.id, second.id]);
  });

  it("goes to a number that admin puts on an admin account", async () => {
    await setPhone(w.admin.id, null);
    await updateAccount(w.db, w.admin, w.admin.id, { level: "admin", role: null, kelompokId: null, name: "Contoh Admin", phone: "+61 491 570 737" });
    await approve();
    expect((await toAdmin()).map((r) => r.toPhone)).toEqual(["61491570737"]);
  });

  it("waits until 08:00 in Sydney", async () => {
    const night = new Date("2027-04-02T12:00:00Z"); // 23:00
    await approve(night);
    await run(night);
    expect(waha.sent.filter((m) => m.chatId === to(PHONES.admin))).toEqual([]);
    expect((await toAdmin())[0]?.sendAfter.toISOString()).toBe("2027-04-02T21:00:00.000Z");
  });

  it("is dropped when the report was opened again before it went out, or the account is no longer admin", async () => {
    waha.status = "SCAN_QR_CODE";
    await approve();
    await reopenReport(w.db, w.admin, ref, "Salah ketik", hours(1));
    waha.status = "WORKING";
    await run(hours(1));
    expect((await toAdmin())[0]).toMatchObject({ status: "logged", lastError: "obsolete" });

    waha.status = "SCAN_QR_CODE";
    await approve(hours(2));
    await w.db.update(users).set({ level: "desa", role: "pengurus", desaId: w.desaId }).where(eq(users.id, w.admin.id));
    waha.status = "WORKING";
    await run(hours(2));
    expect((await toAdmin())[1]).toMatchObject({ status: "logged", lastError: "obsolete" });
    expect(waha.sent.filter((m) => m.chatId === to(PHONES.admin))).toEqual([]);
  });

  it("leaves someone who also is penerobos or KI with the message that has the PDF", async () => {
    await setPhone(w.admin.id, PHONES.ki);
    await approve();
    expect((await outbox()).filter((r) => r.toPhone === PHONES.ki).map((r) => r.kind)).toEqual(["submitted", "approved"]);
  });
});

describe("the switches", () => {
  it("each have one line on admin's page", () => {
    expect(STEPS.flatMap((step) => step.lines.map((line) => line.name)).toSorted()).toEqual([...SWITCHES].toSorted());
  });

  it("are all on until admin turns one off, and only admin can", async () => {
    expect(Object.values((await getNoticeSettings(w.db, w.admin)).on)).toEqual(SWITCHES.map(() => true));
    for (const viewer of [w.penerobos, w.ki, w.desa]) {
      await expect(setNoticeSwitch(w.db, viewer, "submitted", false)).rejects.toThrow(ForbiddenError);
      await expect(getNoticeSettings(w.db, viewer)).rejects.toThrow(ForbiddenError);
    }
    await off("returned");
    const { on } = await getNoticeSettings(w.db, w.admin);
    expect(SWITCHES.filter((name) => !on[name])).toEqual(["returned"]);
  });

  it("hold back their own message only, write down why, and do not send it later", async () => {
    await off("submitted");
    await submit();
    await run(now);
    expect(waha.sent).toEqual([]);
    expect((await outbox())[0]).toMatchObject({ kind: "submitted", status: "logged", lastError: "muted" });
    await setNoticeSwitch(w.db, w.admin, "submitted", true);
    await run(hours(1));
    expect(waha.sent).toEqual([]);
  });

  it("tell each receiver of an approval apart", async () => {
    await off("approved_ki", "approved_admin", "submitted");
    await approve();
    await run(now);
    expect(waha.sent.map((m) => m.chatId)).toEqual([to(PHONES.penerobos)]);
  });

  it("still reach a number on two accounts when only one of the two is off", async () => {
    await setPhone(w.ki.id, PHONES.penerobos);
    await off("approved_penerobos", "submitted", "remind_penerobos");
    await approve();
    await run(now);
    expect(waha.sent.filter((m) => m.chatId === to(PHONES.penerobos))).toHaveLength(1);
    expect((await outbox()).filter((r) => r.kind === "approved").map((r) => r.toUserId)).toEqual([w.ki.id]);
  });

  it("stop a message that was waiting for the morning", async () => {
    await submit(new Date("2027-04-02T12:00:00Z"));
    await off("submitted");
    await run(new Date("2027-04-02T22:00:00Z"));
    expect(waha.sent).toEqual([]);
    expect((await outbox())[0]).toMatchObject({ status: "logged", lastError: "muted" });
  });

  it("do not let a message that was held back stand in the way of a reminder that is on", async () => {
    await off("submitted");
    await submit(new Date("2027-04-06T22:00:00Z")); // the morning of the deadline, 08:00
    await queueReminders(w.db, new Date("2027-04-06T23:30:00Z"));
    expect((await outbox()).filter((r) => r.toPhone === PHONES.ki).map((r) => [r.kind, r.status])).toEqual([
      ["submitted", "logged"],
      ["remind_ki_deadline", "pending"],
    ]);
  });

  it("work for both reminders three days before", async () => {
    const at = new Date("2027-04-03T23:30:00Z");
    await off("remind_penerobos");
    await queueReminders(w.db, at);
    await run(at);
    expect(waha.sent.map((m) => m.chatId)).toEqual([to(PHONES.ki)]);
  });

  it("refuse a PDF someone asks for, and sending a held one again", async () => {
    waha.mode = "refuse";
    await approve();
    await run(now);
    const failed = (await outbox()).find((r) => r.kind === "approved_admin");
    if (!failed) throw new Error("no message");
    await off("own_pdf", "approved_admin");
    await expect(askForReport(w.db, w.ki, ref, now)).rejects.toMatchObject({ code: "muted" });
    await expect(sendAgain(w.db, w.admin, failed.id, hours(1))).rejects.toMatchObject({ code: "muted" });
  });

  it("are in the history, in both languages, and only when something changed", async () => {
    await off("approved_admin");
    await off("approved_admin");
    await setNoticeSwitch(w.db, w.admin, "approved_admin", true);
    expect((await listHistory(w.db, w.admin)).entries.map((e) => e.what)).toEqual([
      "menyalakan pesan “Laporan disetujui, untuk admin”",
      "mematikan pesan “Laporan disetujui, untuk admin”",
    ]);
    expect((await listHistory(w.db, w.admin, 1, 50, english)).entries[0]?.what).toBe("turned on the message “Report approved, for admin”");
  });

  it("come with the accounts that have no number", async () => {
    await setPhone(w.ki.id, null);
    await w.db.update(users).set({ blockedAt: now }).where(eq(users.id, w.kiDua.id));
    const { people } = await getNoticeSettings(w.db, w.admin);
    expect(people.ki).toEqual({ total: 1, without: [{ id: w.ki.id, name: w.ki.name }] });
    expect(people.penerobos).toEqual({ total: 2, without: [{ id: w.penerobosDua.id, name: w.penerobosDua.name }] });
    expect(people.admin).toEqual({ total: 1, without: [] });
  });

  it("say how many people they reach, by what is on, with one number counted once", async () => {
    const reach = async () => (await getNoticeSettings(w.db, w.admin)).reach;
    expect(await reach()).toEqual({ penerobos: 1, ki: 1, wakil_ki: 0, admin: 1 });
    await off("approved_admin");
    expect(await reach()).toEqual({ penerobos: 1, ki: 1, wakil_ki: 0, admin: 0 });
    await setPhone(w.penerobosDua.id, PHONES.penerobos);
    await setPhone(w.kiDua.id, PHONES.penerobos);
    expect(await reach()).toEqual({ penerobos: 1, ki: 1, wakil_ki: 0, admin: 0 });
    await off(...SWITCHES);
    expect(await reach()).toEqual({ penerobos: 0, ki: 0, wakil_ki: 0, admin: 0 });
  });

  it("name who gets each message the way the messages themselves are addressed", async () => {
    await approve();
    await reopenReport(w.db, w.admin, ref, "Salah ketik", hours(1));
    const roles = new Map<number | null, Audience>([[w.penerobos.id, "penerobos"], [w.ki.id, "ki"], [w.admin.id, "admin"]]);
    const queued = await outbox();
    expect(queued.length).toBeGreaterThan(3);
    for (const { kind, toUserId } of queued) {
      const who = roles.get(toUserId);
      const name = who && switchOf(kind, who === "admin" ? null : who);
      if (!who || !name) throw new Error(`no switch for ${kind}`);
      expect(RECEIVERS[name]).toContain(who);
    }
  });
});

describe("what the WhatsApp pages say", () => {
  const bot = { botOn: true, botPrivate: false, botGroups: ["a@g.us"] };
  const nowhere = { botOn: false, botPrivate: true, botGroups: ["a@g.us"] };

  it("names what goes out, and never the bot while it is off", () => {
    expect(headline("working", false, nowhere, indonesian)).toBe("Tidak ada pesan yang keluar");
    expect(headline("working", false, bot, indonesian)).toBe("Hanya bot yang menjawab, di 1 grup");
    expect(headline("working", true, nowhere, indonesian)).toBe("Notifikasi menyala");
    expect(headline("working", true, bot, english)).toBe("Notifications and the bot are on");
    expect(headline("failed", true, bot, indonesian)).toBe("Nomor terputus");
  });

  it("says where the bot answers", () => {
    expect(botTitle({ ...bot, botPrivate: true, botGroups: ["a@g.us", "b@g.us"] }, indonesian)).toBe("Bot menyala di pesan pribadi dan 2 grup");
    expect(botTitle({ botOn: true, botPrivate: false, botGroups: [] }, english)).toBe("The bot is on, but nowhere yet");
    expect(botTitle(nowhere, indonesian)).toBe("Bot mati");
  });

  it("adds up the people, and leaves out who gets nothing", () => {
    expect(reached({ penerobos: 10, ki: 6, wakil_ki: 4, admin: 0 }, indonesian)).toEqual({ total: 20, people: "20 orang", who: "10 penerobos, 6 KI, dan 4 Wakil KI" });
    expect(reached({ penerobos: 1, ki: 0, wakil_ki: 0, admin: 0 }, english)).toMatchObject({ total: 1, people: "1 person" });
  });
});

describe("the choice at the button", () => {
  const last = async () => (await outbox()).at(-1);

  it("tells the penerobos unless the KI or admin chose not to", async () => {
    const first = await submit();
    await changeReport(w.db, w.ki, ref, { type: "return", revision: first.revision, note: "Cek balita.", notify: false }, { now });
    expect(await last()).toMatchObject({ kind: "returned", status: "logged", lastError: "not_wanted" });
    const second = await submit(hours(1));
    await changeReport(w.db, w.ki, ref, { type: "return", revision: second.revision, note: "Cek balita." }, { now: hours(1) });
    expect(await last()).toMatchObject({ kind: "returned", status: "pending" });

    await approve(hours(2));
    await reopenReport(w.db, w.admin, ref, "Salah ketik", hours(3), false);
    expect(await last()).toMatchObject({ kind: "reopened", status: "logged", lastError: "not_wanted" });
    await approve(hours(4));
    await reopenReport(w.db, w.admin, ref, "Salah ketik", hours(5));
    expect(await last()).toMatchObject({ kind: "reopened", status: "pending" });
  });

  it("is only offered when a message would go out, and says why not", async () => {
    const why = () => whyNotTold(w.db, w.ki, w.satu.id, "returned");
    expect(await why()).toBeNull();
    await setPhone(w.penerobos.id, null);
    expect(await why()).toBe("no_phone");
    await off("returned");
    expect(await why()).toBe("muted");
    await setWhatsappSending(w.db, w.admin, false);
    expect(await why()).toBe("sending_off");
    await expect(whyNotTold(w.db, w.penerobosDua, w.satu.id, "returned")).rejects.toThrow(NotFoundError);
  });
});
