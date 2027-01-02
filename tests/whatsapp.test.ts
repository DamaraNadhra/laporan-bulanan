import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeWaha, type FakeWaha } from "../scripts/fake-waha";
import { setLanguage } from "@/lib/data/account";
import { changeReport, getReport, saveReport, type ReportRef } from "@/lib/data/reports";
import { setWhatsappSending } from "@/lib/data/settings";
import { messageOutbox, periods, settings, users } from "@/lib/db/schema";
import { ForbiddenError } from "@/lib/errors";
import { english, indonesian, type Translate } from "@/lib/language";
import { dispatch } from "@/lib/whatsapp/dispatch";
import { countMessages, listMessages, listWithoutPhone, queueTest, sendAgain } from "@/lib/whatsapp/log";
import { queueReminders } from "@/lib/whatsapp/notices";
import { reviewLinkSent, reviewLinkWorks } from "@/lib/whatsapp/review-link";
import { asRead, messages, NOTICE_KINDS } from "@/lib/whatsapp/messages";
import { nextSendTime, reminderTime } from "@/lib/whatsapp/schedule";
import { WahaClient } from "@/lib/whatsapp/waha";
import { COMPLETE, SIGNATURE, testWorld } from "./helpers";

// Numbers from the range Australia keeps free for films and books.
const PHONES = { penerobos: "61491570006", ki: "61491570156", penerobosDua: "61491570157", kiDua: "61491570158" };
const month = { year: 2027, month: 3 };
/** Friday 2 April 2027, 11:00 in Sydney. The deadline is Wednesday 7 April, 23:59 in Sydney. */
const now = new Date("2027-04-02T00:00:00Z");
const hours = (n: number, from = now) => new Date(from.getTime() + n * 3_600_000);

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
  waha = await startFakeWaha({ status: "WORKING" });
  client = new WahaClient({ url: waha.url, apiKey: waha.apiKey, sendTimeoutMs: 300 });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await waha.close();
});

const outbox = () => w.db.select().from(messageOutbox).orderBy(asc(messageOutbox.id));
const run = (at: Date) => dispatch(w.db, client, { now: () => at, gapMs: 0, sleep: async () => {} });
const turnOn = (since: Date) =>
  w.db
    .insert(settings)
    .values({ key: "whatsappSending", value: true, updatedAt: since })
    .onConflictDoUpdate({ target: settings.key, set: { value: true, updatedAt: since } });
const submit = async (at = now) => {
  await saveReport(w.db, w.penerobos, ref, COMPLETE, at);
  return changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now: at });
};

describe("messages about a report", () => {
  it("go to the KI when it is sent, to the penerobos when it is returned or reopened, and to both when it is approved", async () => {
    const sent = await submit();
    await changeReport(w.db, w.ki, ref, { type: "return", revision: sent.revision, note: "Cek jumlah balita." }, { now });
    const again = await submit(hours(1));
    await changeReport(w.db, w.ki, ref, { type: "approve", revision: again.revision, signature: SIGNATURE }, { now: hours(1) });
    await changeReport(w.db, w.admin, ref, { type: "reopen", note: "Diminta KI." }, { now: hours(5) });

    const rows = await outbox();
    expect(rows.map((r) => [r.kind, r.toPhone])).toEqual([
      ["submitted", PHONES.ki],
      ["returned", PHONES.penerobos],
      ["submitted", PHONES.ki],
      ["approved", PHONES.penerobos],
      ["approved", PHONES.ki],
      ["reopened", PHONES.penerobos],
    ]);
    for (const r of rows) expect(r.body).toContain("https://laporan.example/reports/satu/2027-03");
    expect(rows[1]?.body).toContain("Cek jumlah balita.");
    // Approval is final, so nobody is told until when it can still be corrected.
    for (const r of rows.slice(3, 5)) expect(r.body).not.toMatch(/pukul|memperbaiki/);
    expect(rows[5]?.body).toContain("Diminta KI.");
    // Status and a link, never figures.
    for (const r of rows) expect(r.body).not.toContain(String(COMPLETE.totalJamaah));
  });

  it("wait until 08:00 when it is night for that kelompok", async () => {
    const night = new Date("2027-04-02T12:00:00Z"); // 23:00 in Sydney
    const sent = await submit(night);
    await changeReport(w.db, w.ki, ref, { type: "approve", revision: sent.revision, signature: SIGNATURE }, { now: night });
    const [, approved] = await outbox();
    expect(approved?.sendAfter.toISOString()).toBe("2027-04-02T21:00:00.000Z");
  });

  it("are not made for someone without a number, and only once for two accounts with one number", async () => {
    await w.db.update(users).set({ phone: null }).where(eq(users.id, w.ki.id));
    await submit();
    expect(await outbox()).toHaveLength(0);
    expect((await listWithoutPhone(w.db, w.admin)).map((p) => p.label)).toEqual(["KI Satu"]);
  });
});

it("asks nobody for a month before the first one, January 2027 unless admin changed it", async () => {
  // Three days before December's report would have been due, one day before, and the last day.
  for (const day of ["04", "06", "07"]) await queueReminders(w.db, new Date(`2027-01-${day}T00:00:00Z`));
  expect(await outbox()).toEqual([]);
  await queueReminders(w.db, new Date("2027-02-04T00:00:00Z"));
  const rows = await outbox();
  expect(rows.map((r) => r.toPhone)).toContain(PHONES.penerobos);
  for (const r of rows) expect(r.body.toLowerCase()).toContain("laporan januari 2027");
});

describe("while the switch is off", () => {
  it("logs everything, sends nothing, and never sends it later", async () => {
    await submit();
    await queueReminders(w.db, new Date("2027-04-03T23:30:00Z"));
    await run(new Date("2027-04-03T23:30:00Z"));
    const rows = await outbox();
    expect(rows.length).toBeGreaterThan(1);
    expect(new Set(rows.map((r) => r.status))).toEqual(new Set(["logged"]));

    await turnOn(new Date("2027-04-04T00:00:00Z"));
    await run(new Date("2027-04-04T00:05:00Z"));
    expect(waha.sent).toEqual([]);
  });

  it("keeps back a message that was waiting for the morning when the switch went on", async () => {
    await submit(new Date("2027-04-02T12:00:00Z"));
    await turnOn(new Date("2027-04-02T13:00:00Z"));
    await run(new Date("2027-04-02T22:00:00Z"));
    expect(waha.sent).toEqual([]);
    expect((await outbox())[0]?.status).toBe("logged");
  });
});

describe("while the switch is on", () => {
  beforeEach(() => turnOn(hours(-1)));

  it("sends each message once, with two copies of the app running and after a restart", async () => {
    await submit();
    await Promise.all([run(now), run(now), run(now)]);
    await run(hours(1));
    expect(waha.sent).toHaveLength(1);
    expect(waha.sent[0]?.chatId).toBe(`${PHONES.ki}@c.us`);
    expect((await outbox())[0]).toMatchObject({ status: "sent", attempts: 1 });
  });

  it("only logs while the app does not know its own address", async () => {
    vi.stubEnv("APP_URL", "");
    await submit();
    await run(now);
    expect(waha.sent).toEqual([]);
    expect((await outbox())[0]?.status).toBe("logged");
  });

  it("does not repeat a message without a clear answer", async () => {
    for (const mode of ["error", "lost", "slow"] as const) {
      waha.mode = mode;
      await w.db.delete(messageOutbox);
      waha.sent.length = 0;
      await queueTest(w.db, w.admin, { phone: PHONES.ki, requestId: `permintaan-${mode}` }, now);
      await run(now);
      waha.mode = "ok";
      await run(hours(1));
      expect((await outbox()).map((r) => r.status)).toEqual(["unknown"]);
      expect(waha.sent.length).toBe(mode === "error" ? 0 : 1);
    }
  });

  it("stays unknown when the app stops halfway", async () => {
    await submit();
    const stops = { ...client, connection: () => client.connection(), sendText: () => new Promise<never>(() => {}) };
    void dispatch(w.db, stops as never, { now: () => now, gapMs: 0 });
    await expect.poll(async () => (await outbox())[0]?.status).toBe("unknown");
    await run(hours(2));
    expect(waha.sent).toEqual([]);
  });

  it("says so when a number has no WhatsApp or WAHA refuses", async () => {
    waha.unknownNumbers.add(PHONES.ki);
    await submit();
    await run(now);
    expect((await outbox())[0]).toMatchObject({ status: "failed", lastError: "no_whatsapp" });
    waha.unknownNumbers.clear();
    waha.mode = "refuse";
    await queueTest(w.db, w.admin, { phone: PHONES.ki, requestId: "permintaan-1" }, now);
    await run(now);
    expect((await outbox())[1]).toMatchObject({ status: "failed", lastError: "refused" });
  });

  it("waits while WhatsApp is not connected, and gives up after a day", async () => {
    waha.status = "SCAN_QR_CODE";
    await submit();
    await run(now);
    expect((await outbox())[0]?.status).toBe("pending");
    waha.status = "WORKING";
    await run(hours(3));
    expect(waha.sent).toHaveLength(1);

    waha.status = "FAILED";
    await queueTest(w.db, w.admin, { phone: PHONES.ki, requestId: "permintaan-2" }, now);
    await run(hours(25));
    expect((await outbox())[1]).toMatchObject({ status: "failed", lastError: "not_connected" });
  });

  it("drops a message that is no longer true", async () => {
    waha.status = "SCAN_QR_CODE";
    await submit();
    await changeReport(w.db, w.penerobos, ref, { type: "pull_back" }, { now: hours(1) });
    waha.status = "WORKING";
    await run(hours(2));
    expect(waha.sent).toEqual([]);
    expect((await outbox())[0]).toMatchObject({ status: "logged", lastError: "obsolete" });
  });

  it("goes to the number on the account at that moment, or to nobody when it was taken off", async () => {
    waha.status = "SCAN_QR_CODE";
    await submit();
    await w.db.update(users).set({ phone: "61491570313" }).where(eq(users.id, w.ki.id));
    expect((await listMessages(w.db, w.admin, {}, now)).messages[0]?.phone).toBe("61491570313");
    waha.status = "WORKING";
    await run(hours(1));
    expect(waha.sent.map((m) => m.chatId)).toEqual(["61491570313@c.us"]);
    expect((await outbox())[0]?.toPhone).toBe("61491570313");

    waha.status = "SCAN_QR_CODE";
    await changeReport(w.db, w.penerobos, ref, { type: "pull_back" }, { now: hours(2) });
    await submit(hours(2));
    await w.db.update(users).set({ phone: null }).where(eq(users.id, w.ki.id));
    waha.status = "WORKING";
    await run(hours(3));
    expect(waha.sent).toHaveLength(1);
    expect((await outbox())[1]).toMatchObject({ status: "logged", lastError: "obsolete" });
  });

  it("still sends what was waiting when admin saves the switch again as it was", async () => {
    waha.status = "SCAN_QR_CODE";
    await submit();
    await setWhatsappSending(w.db, w.admin, true);
    waha.status = "WORKING";
    await run(hours(1));
    expect(waha.sent).toHaveLength(1);
  });

  it("keeps quiet at night, also for a message that was due earlier", async () => {
    waha.status = "SCAN_QR_CODE";
    await submit();
    waha.status = "WORKING";
    await run(new Date("2027-04-02T10:00:00Z")); // 21:00 in Sydney
    expect(waha.sent).toEqual([]);
    expect((await outbox())[0]?.sendAfter.toISOString()).toBe("2027-04-02T21:00:00.000Z");
  });

  it("sends a failed message again only when admin asks, and once", async () => {
    waha.mode = "refuse";
    await submit();
    await run(now);
    waha.mode = "ok";
    await run(hours(1));
    expect(waha.sent).toEqual([]);

    const [failed] = await outbox();
    if (!failed) throw new Error("no message");
    await expect(sendAgain(w.db, w.penerobos, failed.id, hours(1))).rejects.toThrow(ForbiddenError);
    const twice = await Promise.allSettled([sendAgain(w.db, w.admin, failed.id, hours(1)), sendAgain(w.db, w.admin, failed.id, hours(1))]);
    expect(twice.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await run(hours(1));
    expect(waha.sent).toHaveLength(1);
    const { messages } = await listMessages(w.db, w.admin, {}, hours(1));
    expect(messages.map((m) => m.state)).toEqual(["sent", "resent"]);
  });
});

describe("what the penerobos reads about the KI's link", () => {
  const link = async (at: Date) => reviewLinkSent(w.db, w.penerobos, await getReport(w.db, w.penerobos, ref, at), at);

  it("is a promise only when a message would really go out", async () => {
    expect(await reviewLinkWorks(w.db, client, w.penerobos, w.satu.id)).toBe(false);
    await turnOn(now);
    expect(await reviewLinkWorks(w.db, client, w.penerobos, w.satu.id)).toBe(true);
    waha.status = "STOPPED";
    expect(await reviewLinkWorks(w.db, client, w.penerobos, w.satu.id)).toBe(false);
    waha.status = "WORKING";
    await w.db.update(users).set({ phone: null }).where(eq(users.id, w.ki.id));
    expect(await reviewLinkWorks(w.db, client, w.penerobos, w.satu.id)).toBe(false);
    await expect(reviewLinkWorks(w.db, client, w.penerobosDua, w.satu.id)).rejects.toThrow();
  });

  it("says the KI has it only after it was sent, for this version of the report", async () => {
    await submit();
    await run(now);
    expect(await link(now)).toEqual({ sentAt: null, soon: false });
    await turnOn(hours(1));
    await changeReport(w.db, w.penerobos, ref, { type: "pull_back" }, { now: hours(2) });
    await submit(hours(2));
    expect(await link(hours(2))).toEqual({ sentAt: null, soon: true });
    await run(hours(2));
    expect(await link(hours(2))).toEqual({ sentAt: hours(2), soon: false });
    await changeReport(w.db, w.penerobos, ref, { type: "pull_back" }, { now: hours(3) });
    waha.mode = "error";
    await submit(hours(3));
    await run(hours(3));
    expect(await link(hours(3))).toEqual({ sentAt: null, soon: false });
  });
});

describe("reminders", () => {
  /** Runs the scheduler every ten minutes, as if the app were on the whole time. */
  const live = async (from: string, to: string) => {
    for (let t = new Date(from).getTime(); t <= new Date(to).getTime(); t += 600_000) {
      await queueReminders(w.db, new Date(t));
      await run(new Date(t));
    }
  };
  const seen = async (kind: string, phone: string) =>
    (await outbox()).filter((r) => r.kind === kind && r.toPhone === phone).map((r) => r.sendAfter.toISOString());

  it("reach a penerobos 3 days before, 1 day before and on the day, at 09:00 where they live", async () => {
    await turnOn(hours(-1));
    await live("2027-04-03T12:00:00Z", "2027-04-08T00:00:00Z");
    // Daylight saving ends in both countries on 4 April, before 09:00.
    expect(await seen("remind_penerobos", PHONES.penerobos)).toEqual([
      "2027-04-03T23:00:00.000Z",
      "2027-04-05T23:00:00.000Z",
      "2027-04-06T23:00:00.000Z",
    ]);
    expect(await seen("remind_penerobos", PHONES.penerobosDua)).toEqual([
      "2027-04-03T21:00:00.000Z",
      "2027-04-05T21:00:00.000Z",
      "2027-04-06T21:00:00.000Z",
    ]);
    // And to both KI, once each: see whatsapp-pdf.test.ts.
    expect(waha.sent).toHaveLength(8);
  }, 60_000);

  it("stop once the report is with the KI, and are queued once by several copies", async () => {
    await submit();
    const at = new Date("2027-04-04T00:00:00Z");
    await Promise.all([queueReminders(w.db, at), queueReminders(w.db, at)]);
    expect(await seen("remind_penerobos", PHONES.penerobos)).toEqual([]);
    expect(await seen("remind_penerobos", PHONES.penerobosDua)).toHaveLength(1);
  });

  it("are skipped when the app was down the whole day, and sent late the same day", async () => {
    await queueReminders(w.db, new Date("2027-04-04T05:00:00Z"));
    expect(await seen("remind_penerobos", PHONES.penerobos)).toHaveLength(1);
    await w.db.delete(messageOutbox);
    await queueReminders(w.db, new Date("2027-04-04T11:00:00Z"));
    expect(await outbox()).toEqual([]);
  });

  it("follow a deadline that admin moved", async () => {
    await queueReminders(w.db, new Date("2027-04-03T23:30:00Z"));
    await w.db.update(periods).set({ deadlineAt: new Date("2027-04-10T13:59:00Z") }).where(eq(periods.month, 3));
    await turnOn(hours(-1));
    await run(new Date("2027-04-03T23:31:00Z"));
    expect(waha.sent).toEqual([]);
    await queueReminders(w.db, new Date("2027-04-06T23:30:00Z"));
    expect((await seen("remind_penerobos", PHONES.penerobos)).at(-1)).toBe("2027-04-06T23:00:00.000Z");
  });

  it("reach a KI after 24 hours and on the deadline day", async () => {
    await submit();
    await live("2027-04-02T00:00:00Z", "2027-04-08T00:00:00Z");
    expect(await seen("remind_ki_waiting", PHONES.ki)).toEqual(["2027-04-03T00:00:00.000Z"]);
    expect(await seen("remind_ki_deadline", PHONES.ki)).toEqual(["2027-04-06T23:00:00.000Z"]);
  }, 60_000);

  it("are one message a day for the KI, not two", async () => {
    await submit(new Date("2027-04-06T00:00:00Z"));
    await live("2027-04-06T00:00:00Z", "2027-04-09T00:00:00Z");
    expect(await seen("remind_ki_deadline", PHONES.ki)).toHaveLength(1);
    expect(await seen("remind_ki_waiting", PHONES.ki)).toHaveLength(0);
  }, 60_000);

  it("use the Sydney date of the deadline, and local time", () => {
    const deadline = new Date("2027-01-07T12:59:00Z"); // already 8 January in Auckland
    expect(reminderTime(deadline, 0, "Pacific/Auckland").toISOString()).toBe("2027-01-06T20:00:00.000Z");
    expect(reminderTime(deadline, 0, "Australia/Brisbane").toISOString()).toBe("2027-01-06T23:00:00.000Z");
    expect(reminderTime(new Date("2027-03-02T12:59:00Z"), 3, "Australia/Sydney").toISOString()).toBe("2027-02-26T22:00:00.000Z");
    const at = (iso: string) => nextSendTime(new Date(iso), "Australia/Brisbane").toISOString();
    expect(at("2027-01-06T21:59:00Z")).toBe("2027-01-06T22:00:00.000Z");
    expect(at("2027-01-06T09:59:00Z")).toBe("2027-01-06T09:59:00.000Z");
    expect(at("2027-01-31T10:00:00Z")).toBe("2027-01-31T22:00:00.000Z");
  });
});

describe("the language of a message", () => {
  const link = "https://laporan.example/reports/satu/2027-03";
  const about = { kelompok: "Satu", month, link };
  const range = { from: { year: 2027, month: 1 }, to: month };
  const deadline = new Date("2027-04-07T13:59:00Z");
  const every = (t: Translate) => {
    const say = messages(t);
    return {
      submitted: say.submitted(about),
      passed_on: say.passed_on(about),
      returned: say.returned(about, "x"),
      returned_ki: say.returned_ki(about, "x"),
      approved: say.approved(about, { replaces: true }),
      approved_admin: say.approved_admin(about),
      reopened: say.reopened(about, "x"),
      own_report: say.own_report(about),
      own_desa: say.own_desa({ desa: "Desa Timur", month, link }),
      own_period: say.own_period({ kelompok: "Satu", range, link }),
      own_desa_period: say.own_desa_period({ desa: "Desa Timur", range, link }),
      remind_penerobos: say.remind_penerobos(about, deadline),
      remind_ki_copy: say.remind_ki_copy(about, deadline),
      remind_ki_waiting: say.remind_ki_waiting(about),
      remind_ki_deadline: say.remind_ki_deadline(about, deadline),
      reset_code: say.reset_code("*123456*", 10),
      password_changed: say.password_changed("penerobos-satu", deadline),
      test: say.test(),
    } satisfies Record<(typeof NOTICE_KINDS)[number], string>;
  };
  const INDONESIAN = /\b(yang|sudah|belum|untuk|laporan(?! Bulanan)|Maret|Januari|Anda|ini|waktu|dari|Batas|Catatan)\b/;
  const ENGLISH = /\b(the|is|has|report|March|January|you|your|this|time|from|Deadline|Note)\b/;

  it.each(NOTICE_KINDS)("is one of the two from beginning to end: %s", (kind) => {
    const [id, en] = [every(indonesian)[kind], every(english)[kind]];
    const words = (body: string) => body.replaceAll(link, "");
    expect(words(id)).toMatch(INDONESIAN);
    expect(words(id)).not.toMatch(ENGLISH);
    expect(words(en)).toMatch(ENGLISH);
    expect(words(en)).not.toMatch(INDONESIAN);
    expect([asRead(id).lang, asRead(en).lang]).toEqual(["id", "en"]);
    expect(asRead(en).closing).toBe("Automatic message from Laporan Bulanan. No need to reply.");
    expect(en.includes(link)).toBe(id.includes(link));
  });

  const bodies = async (kind: string) => Object.fromEntries((await outbox()).filter((r) => r.kind === kind).map((r) => [r.toPhone, asRead(r.body)]));

  it("is each receiver's own when one event goes to several people", async () => {
    await w.db.update(users).set({ phone: "61491570313" }).where(eq(users.id, w.admin.id));
    await setLanguage(w.db, w.penerobos, "en");
    await setLanguage(w.db, w.admin, "id");
    const { revision } = await submit();
    expect((await bodies("submitted"))[PHONES.ki]?.text).toMatch(/^Assalamualaikum\.\n\nLaporan Maret 2027 kelompok Satu sudah dikirim/);
    await changeReport(w.db, w.ki, ref, { type: "approve", revision, signature: SIGNATURE }, { now });
    const approved = await bodies("approved");
    expect(approved[PHONES.penerobos]?.text).toMatch(/^Assalamualaikum\.\n\nThe March 2027 report of kelompok Satu has been approved by the KI/);
    expect(approved[PHONES.ki]?.text).toMatch(/Laporan Maret 2027 kelompok Satu sudah disetujui KI/);
    expect((await bodies("approved_admin"))["61491570313"]?.lang).toBe("id");
  });

  it("is each receiver's own in reminders, and leaves what people typed alone", async () => {
    await setLanguage(w.db, w.ki, "en");
    await queueReminders(w.db, new Date("2027-04-03T23:00:00Z"));
    expect((await bodies("remind_penerobos"))[PHONES.penerobos]?.lang).toBe("id");
    const copy = await bodies("remind_ki_copy");
    expect(copy[PHONES.ki]?.text).toContain("Deadline: Wednesday 7 April, 23:59 Sydney time.");
    expect(copy[PHONES.kiDua]?.text).toContain("Batas kirim: Rabu 7 April, 23.59 waktu Sydney.");

    await setLanguage(w.db, w.penerobos, "en");
    const { revision } = await submit();
    await changeReport(w.db, w.ki, ref, { type: "return", revision, note: "Cek jumlah balita." }, { now });
    expect((await bodies("returned"))[PHONES.penerobos]?.text).toContain("Note from the KI:\nCek jumlah balita.");
  });

  it("changes for messages made after the choice, and not for one that waits", async () => {
    await turnOn(hours(-1));
    const night = new Date("2027-04-02T12:00:00Z");
    await submit(night);
    await setLanguage(w.db, w.ki, "en");
    await run(new Date("2027-04-02T22:00:00Z"));
    expect(waha.sent[0]?.text).toMatch(/menunggu persetujuan Anda/);
    await queueReminders(w.db, new Date("2027-04-03T23:30:00Z"));
    await run(new Date("2027-04-03T23:30:00Z"));
    expect(waha.sent.filter((m) => m.chatId === `${PHONES.ki}@c.us`)[1]?.text).toMatch(/still waiting for your approval/);
  });

  it("of a test is that of whoever has the number, and Indonesian for a number nobody has", async () => {
    await setLanguage(w.db, w.ki, "en");
    for (const [i, phone] of [PHONES.ki, PHONES.penerobos, "61491570737"].entries()) await queueTest(w.db, w.admin, { phone: `+${phone}`, requestId: `permintaan-${i}` }, now);
    expect((await outbox()).map((r) => asRead(r.body).lang)).toEqual(["en", "id", "id"]);
  });
});

describe("the admin page", () => {
  it("is for admin only", async () => {
    for (const viewer of [w.penerobos, w.ki, w.ku, w.desa]) {
      await expect(listMessages(w.db, viewer)).rejects.toThrow(ForbiddenError);
      await expect(countMessages(w.db, viewer)).rejects.toThrow(ForbiddenError);
      await expect(listWithoutPhone(w.db, viewer)).rejects.toThrow(ForbiddenError);
      await expect(queueTest(w.db, viewer, { phone: PHONES.ki, requestId: "permintaan" })).rejects.toThrow(ForbiddenError);
    }
  });

  it("sends a test once, only logs it while the switch is off, and refuses a wrong number", async () => {
    const test = { phone: "+61 491 570 006", requestId: "permintaan" };
    await Promise.all([queueTest(w.db, w.admin, test, now), queueTest(w.db, w.admin, test, now)]);
    await run(now);
    expect((await outbox()).map((r) => [r.toPhone, r.status])).toEqual([[PHONES.penerobos, "logged"]]);
    expect(waha.sent).toEqual([]);
    await expect(queueTest(w.db, w.admin, { ...test, phone: "bukan nomor" })).rejects.toMatchObject({ code: "phone" });
  });

  it("shows the closing line without its marks, and leaves other underscores alone", () => {
    const sent = messages(indonesian).returned({ kelompok: "Satu", month, link: "http://localhost/laporan" }, "Lihat _berkas_satu_");
    const { text, closing } = asRead(sent);
    expect(closing).toBe("Pesan otomatis dari Laporan Bulanan. Tidak perlu dibalas.");
    expect(sent).toBe(`${text}\n\n_${closing}_`);
    expect(text).toContain("Lihat _berkas_satu_");
    expect(asRead("Tanpa penutup")).toEqual({ text: "Tanpa penutup", closing: null, lang: "id" });
  });
});

describe("the WAHA client", () => {
  it("links a number: starts a session, shows the code, and reports the number", async () => {
    waha.status = null;
    expect(await client.connection()).toEqual({ state: "stopped", phone: null });
    await client.connect();
    expect((await client.connection()).state).toBe("scan");
    expect(Buffer.from((await client.qr()) ?? []).subarray(1, 4).toString()).toBe("PNG");
    waha.status = "WORKING";
    expect(await client.connection()).toEqual({ state: "working", phone: PHONES.penerobos });
    expect(await client.qr()).toBeNull();
    await client.disconnect();
    expect((await client.connection()).state).toBe("stopped");
  });

  it("knows when WAHA is off or the key is wrong", async () => {
    const wrongKey = new WahaClient({ url: waha.url, apiKey: "salah" });
    expect((await wrongKey.connection()).state).toBe("unreachable");
    await expect(wrongKey.sendText(PHONES.ki, "x")).rejects.toMatchObject({ reason: "refused" });
    await waha.close();
    expect((await client.connection()).state).toBe("unreachable");
    await expect(client.sendText(PHONES.ki, "x")).rejects.toMatchObject({ reason: "unreachable" });
  });
});
