import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeAi } from "../scripts/fake-ai";
import { messageEvent, startFakeWaha, type FakeQuestion, type FakeWaha } from "../scripts/fake-waha";
import { POST } from "@/app/api/whatsapp/incoming/route";
import { answerMessage } from "@/lib/bot/answer";
import { readIncoming } from "@/lib/bot/incoming";
import { PDFS_PER_PERSON, PER_APP, PER_PERSON, STRANGERS_PER_APP } from "@/lib/bot/log";
import { monthsMeant } from "@/lib/bot/months";
import { smallTalk } from "@/lib/bot/smalltalk";
import { understand, type Understand, type Understood } from "@/lib/bot/understand";
import { setLanguage } from "@/lib/data/account";
import { setAccountBlocked } from "@/lib/data/accounts";
import { createDesa } from "@/lib/data/desa-list";
import { createKelompok } from "@/lib/data/kelompok";
import { changeReport, saveReport, type ReportRef } from "@/lib/data/reports";
import { setBotGroup, setBotOn, setBotPrivate, setSystemLocked } from "@/lib/data/settings";
import { adminEvents, botQuestions, messageOutbox, periods, users } from "@/lib/db/schema";
import { ForbiddenError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import type { Print } from "@/lib/whatsapp/attachment";
import { dispatch } from "@/lib/whatsapp/dispatch";
import { hookKey, isSigned } from "@/lib/whatsapp/hook";
import { WahaClient } from "@/lib/whatsapp/waha";
import { addUser, COMPLETE, SIGNATURE, testWorld } from "./helpers";

const later = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock("next/server", () => ({ after: (work: () => Promise<unknown>) => void later.push(work()) }));
const usedDb = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db/client", () => ({ getDb: () => usedDb.db }));

// Numbers from the range Australia keeps free for films and books.
const PHONES = { penerobos: "61491570006", ki: "61491570156", ku: "61491570159", penerobosDua: "61491570157", kiDua: "61491570158", desa: "61491570110", admin: "61491570313" };
const STRANGER = "61491570737";
const GROUP = "120363000000000001@g.us";
/** Friday 2 April 2027, 11:00 in Sydney. March is due on Wednesday 7 April. */
const now = new Date("2027-04-02T00:00:00Z");
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);
const march = { year: 2027, month: 3 };

let w: Awaited<ReturnType<typeof testWorld>>;
let waha: FakeWaha;
let client: WahaClient;
let printed: { userId: number; path: string }[];
let duringPrint: () => Promise<unknown>;
/** What the AI makes of the next message, and how often it was asked. */
let meaning: Partial<Understood> | Error;
let asked: { text: string; kelompok: string[] }[];
let number = 0;

const print: Print = async (userId, path) => {
  printed.push({ userId, path });
  await duringPrint();
  return new TextEncoder().encode(`%PDF-${path}`);
};
const fakeUnderstand: Understand = async (text, about) => {
  asked.push({ text, kelompok: about.kelompok.map((k) => k.slug) });
  if (meaning instanceof Error) throw meaning;
  return { request: "other", kelompok: [], unlisted: false, period: { type: "none" }, tokens: { in: 1, out: 1 }, ...meaning };
};

const answerAt = (at: Date, question: FakeQuestion) => {
  const message = readIncoming(messageEvent({ at, ...question }));
  if (!message) throw new Error("not read");
  return answerMessage(w.db, message, { whatsapp: client, understand: fakeUnderstand, print, now: () => at, sleep: async () => {} });
};
/** Asks, and gives back what the bot sent for it. */
async function ask(from: string, means: Partial<Understood> | Error, more: Partial<FakeQuestion> = {}, at = now) {
  meaning = means;
  const before = waha.sent.length;
  await answerAt(at, { from, text: "pertanyaan", id: `m${++number}`, ...more });
  return waha.sent.slice(before);
}
const text = async (...args: Parameters<typeof ask>) => (await ask(...args)).map((m) => m.text).join("\n---\n");
const log = () => w.db.select().from(botQuestions).orderBy(botQuestions.id);

const submit = async (ref: ReportRef, by: Viewer, at = now) => {
  await saveReport(w.db, by, ref, COMPLETE, at);
  return changeReport(w.db, by, ref, { type: "submit" }, { now: at });
};
const approve = async (ref: ReportRef, by: Viewer, ki: Viewer, at = now) => {
  const { revision } = await submit(ref, by, at);
  await changeReport(w.db, ki, ref, { type: "approve", revision, signature: SIGNATURE }, { now: at });
};
const satu = (month = march) => ({ kelompokId: w.satu.id, month });
const dua = (month = march) => ({ kelompokId: w.dua.id, month });
const turnOn = async () => {
  await setBotOn(w.db, w.admin, true, client);
  await setBotPrivate(w.db, w.admin, true);
  await setBotGroup(w.db, w.admin, { id: GROUP, name: "Pengurus" }, true);
};

beforeEach(async () => {
  vi.stubEnv("APP_URL", "https://laporan.example/");
  vi.stubEnv("WAHA_API_KEY", "fake-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  w = await testWorld();
  usedDb.db = w.db;
  for (const [who, phone] of Object.entries(PHONES)) {
    await w.db.update(users).set({ phone }).where(eq(users.id, w[who as keyof typeof PHONES].id));
  }
  waha = await startFakeWaha({ status: "WORKING" });
  client = new WahaClient({ url: waha.url, apiKey: waha.apiKey, sendTimeoutMs: 300, hookUrl: "http://app.invalid/api/whatsapp/incoming" });
  printed = [];
  asked = [];
  later.length = 0;
  duringPrint = async () => {};
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await waha.close();
});

describe("who may hear what", () => {
  const STATUS = (slug: string): Partial<Understood> => ({ request: "status", kelompok: [slug], period: { type: "range", from: "2027-03", to: "2027-03" } });
  const PDF = (slug: string): Partial<Understood> => ({ request: "pdf", kelompok: [slug], period: { type: "range", from: "2027-03", to: "2027-03" } });
  let other: { penerobos: Viewer; ki: Viewer };

  beforeEach(async () => {
    await turnOn();
    const { id: desaId } = await createDesa(w.db, w.admin, "Barat");
    const tiga = await createKelompok(w.db, w.admin, { name: "Tiga", timezone: "Australia/Sydney", desaId });
    other = { penerobos: await addUser(w.db, "penerobos-tiga", { level: "kelompok", role: "penerobos", kelompokId: tiga.id }), ki: await addUser(w.db, "imam-tiga", { level: "kelompok", role: "ki", kelompokId: tiga.id }) };
    await approve(satu(), w.penerobos, w.ki);
    await approve(dua(), w.penerobosDua, w.kiDua);
    await approve({ kelompokId: tiga.id, month: march }, other.penerobos, other.ki);
  });

  const rows: [who: keyof typeof PHONES, kelompok: string, status: "full" | "short" | "none", pdf: boolean][] = [
    ["penerobos", "satu", "full", true],
    ["ki", "satu", "full", true],
    ["ku", "satu", "full", true],
    ["penerobos", "dua", "short", false],
    ["penerobos", "tiga", "none", false],
    ["penerobosDua", "satu", "short", false],
    ["desa", "satu", "full", true],
    ["desa", "dua", "full", true],
    ["desa", "tiga", "none", false],
    ["admin", "satu", "full", true],
    ["admin", "tiga", "full", true],
  ];
  it.each(rows)("%s about %s: status %s, PDF %s", async (who, slug, status, pdf) => {
    const answer = await text(PHONES[who], STATUS(slug));
    expect(/disetujui/.test(answer)).toBe(status !== "none");
    // By whom and when is only for those who can open it in the app.
    expect(/\(imam-/.test(answer)).toBe(status === "full");
    const files = (await ask(PHONES[who], PDF(slug))).filter((m) => m.file);
    expect(files).toHaveLength(pdf ? 1 : 0);
    expect(printed).toHaveLength(pdf ? 1 : 0);
  });

  it("gives the AI only the kelompok this person may know of", async () => {
    await ask(PHONES.penerobos, {});
    await ask(PHONES.desa, {});
    await ask(PHONES.admin, {});
    expect(asked.map((a) => a.kelompok)).toEqual([["satu", "dua"], ["satu", "dua"], expect.arrayContaining(["satu", "dua", "tiga"])]);
  });

  it("does not reveal a kelompok of another desa, whatever the AI says", async () => {
    for (const request of ["status", "pdf", "submitted"] as const) {
      expect(await text(PHONES.penerobos, { request, kelompok: ["tiga"] })).not.toMatch(/Tiga/);
      expect(await text(PHONES.penerobos, { request, unlisted: true })).not.toMatch(/Tiga/);
    }
    expect(printed.some((p) => p.path.includes("tiga"))).toBe(false);
  });

  it("says who has sent: the own desa for a kelompok and for desa, all for admin", async () => {
    const submitted = { request: "submitted", period: { type: "range", from: "2027-03", to: "2027-03" } } as const;
    for (const who of ["penerobos", "desa"] as const) {
      const answer = await text(PHONES[who], submitted);
      expect(answer).toMatch(/Satu/);
      expect(answer).toMatch(/Dua/);
      expect(answer).not.toMatch(/Tiga/);
    }
    expect(await text(PHONES.admin, submitted)).toMatch(/Tiga/);
  });

  it("tells a stranger, someone blocked and a number with two kinds of rights the same, and asks no AI", async () => {
    await setAccountBlocked(w.db, w.admin, w.ku.id, true);
    await w.db.update(users).set({ phone: PHONES.kiDua }).where(eq(users.id, w.ki.id));
    const answers = [await text(STRANGER, PDF("satu")), await text(PHONES.ku, PDF("satu")), await text(PHONES.kiDua, PDF("satu"))];
    expect(new Set(answers).size).toBe(1);
    expect(answers[0]).toMatch(/tidak terdaftar/);
    expect(asked).toEqual([]);
    expect(printed).toEqual([]);
  });

  it("does answer a number on two accounts with the same rights", async () => {
    await w.db.update(users).set({ phone: PHONES.ki }).where(eq(users.id, w.ku.id));
    expect(await text(PHONES.ki, STATUS("satu"))).toMatch(/disetujui KI/);
  });

  it("knows someone behind a hidden id, with the number sent along or looked up, and nobody otherwise", async () => {
    expect(await text(PHONES.ki, STATUS("satu"), { hidden: true })).toMatch(/disetujui KI/);
    expect(await text(PHONES.ki, STATUS("satu"), { hidden: "unknown" })).toMatch(/disetujui KI/);
    waha.unknownNumbers.add(PHONES.ki);
    expect(await text(PHONES.ki, STATUS("satu"), { hidden: "unknown" })).toMatch(/tidak terdaftar/);
  });

  it("never tells a figure or a point", async () => {
    const answers = [await text(PHONES.admin, { request: "content" }), await text(PHONES.admin, { request: "submitted" }), await text(PHONES.admin, STATUS("satu"))].join("\n");
    expect(answers).not.toMatch(/Cat selesai|\b(200|150|80|90)\b/);
    expect(answers).toMatch(/bukan isinya/);
  });
});

describe("the state of a report", () => {
  beforeEach(turnOn);
  const own = { request: "status" } as const;

  it("follows it from nothing to approved, by whom", async () => {
    expect(await text(PHONES.penerobos, own)).toMatch(/^Laporan Maret 2027 kelompok Satu: belum dikirim/);
    const sent = await submit(satu(), w.penerobos);
    expect(await text(PHONES.penerobos, own)).toMatch(/menunggu persetujuan KI/);
    await changeReport(w.db, w.ki, satu(), { type: "return", revision: sent.revision, note: "Rahasia." }, { now });
    const returned = await text(PHONES.penerobos, own);
    expect(returned).toMatch(/dikembalikan KI \(imam-satu\)/);
    expect(returned).not.toMatch(/Rahasia/);
    // Desa does not see in the app that it was sent back by someone, so it does not hear it either.
    expect(await text(PHONES.desa, { request: "status", kelompok: ["satu"] })).not.toMatch(/imam-satu/);
  });

  it("says it was passed to a Wakil KI", async () => {
    const wakil = await addUser(w.db, "wakil-satu", { level: "kelompok", role: "wakil_ki", kelompokId: w.satu.id });
    await submit(satu(), w.penerobos);
    await changeReport(w.db, w.penerobos, satu(), { type: "pass_on", to: wakil.id } as never, { now });
    expect(await text(PHONES.penerobos, own)).toMatch(/diteruskan ke Wakil KI \(wakil-satu\)/);
  });

  it("means the report that is due when someone says this month early in the next one", async () => {
    const answer = await text(PHONES.penerobos, { request: "submitted", period: { type: "this" } });
    expect(answer).toMatch(/Laporan Maret 2027/);
    expect(answer).toMatch(/Laporan April 2027/);
  });

  it("says when a month is before the first one", async () => {
    expect(await text(PHONES.penerobos, { request: "status", period: { type: "range", from: "2026-05", to: "2026-05" } })).toMatch(/dimulai dari Januari 2027/);
  });
});

describe("a question never creates a month", () => {
  const range = (from: string, to = from) => ({ type: "range", from, to }) as const;
  const months = () => w.db.select({ year: periods.year, month: periods.month }).from(periods);
  beforeEach(turnOn);

  it("says that one has not begun, for every kind of question", async () => {
    for (const request of ["submitted", "status", "pdf"] as const) {
      expect(await text(PHONES.ki, { request, period: range("2027-05") })).toBe("Mei 2027 belum mulai, jadi belum ada laporannya.");
      expect(await text(PHONES.ki, { request, period: range("2031-05", "2031-08") })).toMatch(/^Mei–Agustus 2031 belum mulai/);
    }
    expect(await months()).toEqual([]);
  });

  it("answers for the part that has begun", async () => {
    const answer = await text(PHONES.ki, { request: "status", period: range("2027-03", "2027-06") });
    expect(answer).toMatch(/Laporan Maret 2027[\s\S]*Laporan April 2027[\s\S]*\n\nMei–Juni 2027 belum mulai/);
    expect(answer).not.toMatch(/Laporan Mei/);
    expect(await months()).toEqual([]);
  });

  it("nor one that has begun and nobody has opened yet", async () => {
    for (const request of ["submitted", "status", "pdf"] as const) {
      for (const period of [{ type: "none" }, { type: "this" }, { type: "last" }, { type: "recent", count: 3 }] as const) await ask(PHONES.ki, { request, period });
    }
    expect(waha.sent).toHaveLength(12);
    expect(waha.sent[0]?.text).toMatch(/Batas kirim: Rabu 7 April, 23\.59/);
    expect(await months()).toEqual([]);
  });
});

describe("small talk", () => {
  beforeEach(turnOn);

  it.each(["siap", "Siaaap pak 🙏", "ok", "Okee, makasih ya", "makasih", "Terima kasih banyak infonya pak", "🙏", "👍👍", "iya", "ya pak", "sudah", "Sudah pak", "noted", "thank you!", "Alhamdulillah jazakumullahu khoiro", "Wa'alaikumsalam, siap", "assalamualaikum, makasih pak"])(
    "stays quiet on: %s",
    async (words) => {
      expect(await ask(PHONES.ki, {}, { text: words })).toEqual([]);
      expect(await ask(PHONES.ki, {}, { text: words, group: GROUP, answers: true })).toEqual([]);
      expect(asked).toEqual([]);
      expect(waha.signs).toEqual([]);
      expect(await log()).toEqual([]);
    },
  );

  it.each(["assalamualaikum", "Assalamu'alaikum wr. wb.", "halo", "Halo min?", "selamat pagi pak"])("answers with what it can do, without the AI: %s", async (words) => {
    expect(await text(PHONES.ki, {}, { text: words })).toMatch(/Contoh:/);
    expect(asked).toEqual([]);
    expect(await text(STRANGER, {}, { text: words })).toMatch(/tidak terdaftar/);
  });

  it("leaves everything with a question in it to the AI", () => {
    for (const words of ["sudah?", "ok?", "sudah ok", "sudah ok blm", "siap, minta pdf maret", "makasih, kalau hobart gimana", "assalamualaikum pak laporan kami udah acc", "udah semua", "siap pak, sudah saya kirim", "hobart", "شكرا كم", "?", "3"]) expect([words, smallTalk(words)]).toEqual([words, null]);
  });

  it("does not answer a sticker", () => {
    const event = messageEvent({ from: PHONES.ki, text: "" });
    event.payload.hasMedia = true;
    expect(readIncoming(event)).not.toBeNull();
    expect(readIncoming({ ...event, payload: { ...event.payload, _data: { Message: { stickerMessage: {} } } } })).toBeNull();
  });
});

describe("a PDF", () => {
  const months = (count: number): Partial<Understood> => ({ request: "pdf", period: { type: "recent", count } });
  beforeEach(turnOn);

  it("of several months is one file, with what is missing and why", async () => {
    await approve(satu({ year: 2027, month: 1 }), w.penerobos, w.ki, new Date("2027-02-02T00:00:00Z"));
    await approve(satu({ year: 2027, month: 2 }), w.penerobos, w.ki, new Date("2027-03-02T00:00:00Z"));
    await submit(satu(), w.penerobos);
    const [message, ...rest] = await ask(PHONES.penerobos, months(3));
    expect(rest).toEqual([]);
    expect(printed).toEqual([{ userId: w.penerobos.id, path: "/reports/satu/period/2027-01_2027-02" }]);
    expect(message?.file?.type).toBe("application/pdf");
    expect(message?.text).toMatch(/Januari–Februari 2027/);
    expect(message?.text).toMatch(/Yang tidak ada: Maret \(menunggu persetujuan\)\./);
  });

  it("goes to the chat where it was asked", async () => {
    await approve(satu(), w.penerobos, w.ki);
    const inGroup = await ask(PHONES.penerobos, months(1), { group: GROUP, tag: true });
    const inPrivate = await ask(PHONES.penerobos, months(1), { hidden: true });
    expect([inGroup[0]?.chatId, inPrivate[0]?.chatId]).toEqual([GROUP, expect.stringMatching(/@lid$/)]);
    for (const [m] of [inGroup, inPrivate]) {
      expect(m?.file).toBeDefined();
      expect(m?.text).toBe("PDF laporan Maret 2027 kelompok Satu.");
    }
  });

  it("is never of a report that is not approved, and not when it changes meanwhile", async () => {
    const { revision } = await submit(satu(), w.penerobos);
    const none = await ask(PHONES.penerobos, months(1));
    expect(none[0]?.file).toBeUndefined();
    expect(none[0]?.text).toMatch(/Belum ada PDF/);

    await changeReport(w.db, w.ki, satu(), { type: "approve", revision, signature: SIGNATURE }, { now });
    duringPrint = () => changeReport(w.db, w.admin, satu(), { type: "reopen", note: "Salah." }, { now });
    const changed = await ask(PHONES.penerobos, months(1));
    expect(changed).toHaveLength(1);
    expect(changed[0]?.file).toBeUndefined();
    expect(changed[0]?.text).toMatch(/baru saja berubah/);
  });

  it("asks desa and admin which kelompok, and takes one at a time", async () => {
    expect(await text(PHONES.desa, months(1))).toMatch(/kelompok mana/);
    expect(await text(PHONES.desa, { ...months(1), kelompok: ["satu", "dua"] })).toMatch(/satu kelompok dulu/);
    expect(printed).toEqual([]);
  });

  it("stops after many", async () => {
    await approve(satu(), w.penerobos, w.ki);
    const times = PDFS_PER_PERSON[0]?.times ?? 0;
    for (let i = 0; i < times; i++) await ask(PHONES.penerobos, months(1), {}, minutes(i));
    const last = await ask(PHONES.penerobos, months(1), {}, minutes(times));
    expect(last[0]?.file).toBeUndefined();
    expect(printed).toHaveLength(times);
  });
});

describe("the language of an answer", () => {
  const period = { type: "range", from: "2027-03", to: "2027-03" } as const;
  const INDONESIAN = /\b(yang|sudah|belum|untuk|laporan|Maret|Mei|Anda|ini|waktu|dari|Batas|Contoh|Maaf|kirim|hari|banyak|dulu)\b/i;
  const ENGLISH = /\b(the|is|has|not|report|March|May|you|this|time|from|Deadline|Examples|Sorry|sent|today|questions)\b/i;
  beforeEach(turnOn);

  /** Everything it can be made to say, one after the other, by the penerobos of Satu. */
  async function everything() {
    const from = PHONES.penerobos;
    const wakil = await addUser(w.db, "wakil-satu", { level: "kelompok", role: "wakil_ki", kelompokId: w.satu.id });
    const said: Record<string, string> = {};
    // So many questions are more than one person may ask in an hour.
    const say = async (...args: Parameters<typeof ask> extends [string, ...infer Rest] ? Rest : never) => {
      await w.db.delete(botQuestions);
      return text(from, ...args);
    };
    const own = { request: "status", period } as const;
    const pdf = { request: "pdf", period } as const;
    said.help = await say({ request: "other" });
    said.greeting = await say({}, { text: "halo" });
    said.content = await say({ request: "content" });
    said.unlisted = await say({ request: "status", unlisted: true });
    said.noMonth = await say({ request: "status", period: { type: "range", from: "2026-05", to: "2026-05" } });
    said.notBegun = await say({ request: "status", period: { type: "range", from: "2027-05", to: "2027-05" } });
    said.notBegunYet = await say({ request: "status", period: { type: "range", from: "2027-05", to: "2027-08" } });
    said.nobody = await say({ request: "submitted", period });
    said.draft = await say(own);
    said.late = await say(own, {}, new Date("2027-04-08T00:00:00Z"));
    const sent = await submit(satu(), w.penerobos);
    said.waiting = await say(own);
    said.noPdf = await say(pdf);
    await changeReport(w.db, w.penerobos, satu(), { type: "pass_on", to: wakil.id } as never, { now });
    said.passedOn = await say(own);
    await changeReport(w.db, w.ki, satu(), { type: "return", revision: sent.revision, note: "x" }, { now });
    said.returned = await say(own);
    await approve(satu(), w.penerobos, w.ki);
    said.approved = await say(own);
    said.some = await say({ request: "submitted", period });
    said.notYours = await say({ ...pdf, kelompok: ["dua"] });
    said.pdf = await say({ request: "pdf", period: { type: "range", from: "2027-02", to: "2027-03" } });
    said.twoAtOnce = await say({ ...pdf, kelompok: ["satu", "dua"] });
    said.failed = await say(new Error("down"));
    duringPrint = () => Promise.reject(new Error("no browser"));
    said.pdfFailed = await say(pdf);
    duringPrint = () => changeReport(w.db, w.admin, satu(), { type: "reopen", note: "x" }, { now });
    said.changed = await say(pdf);
    await w.db.delete(botQuestions);
    for (let i = 0; i < (PER_PERSON[0]?.times ?? 0); i++) await ask(from, {});
    said.tooMany = await text(from, {});
    await setSystemLocked(w.db, w.admin, true);
    said.locked = await say({});
    return said;
  }

  it.each([["en", ENGLISH, INDONESIAN], ["id", INDONESIAN, ENGLISH], [null, INDONESIAN, ENGLISH]] as const)("is that of the person asking, in every answer: %s", async (lang, is, isNot) => {
    if (lang) await setLanguage(w.db, w.penerobos, lang);
    for (const [what, answer] of Object.entries(await everything())) {
      const words = answer.replace(/https?:\S+/g, "");
      expect([what, words]).toEqual([what, expect.stringMatching(is)]);
      expect([what, words]).toEqual([what, expect.not.stringMatching(isNot)]);
    }
  });

  it("reads like this in English", async () => {
    await setLanguage(w.db, w.penerobos, "en");
    expect(await text(PHONES.penerobos, { request: "submitted", period })).toBe("*March 2027 report*\n\nNo kelompok has sent it yet (0 of 2).\n\nDeadline: Wednesday 7 April, 23:59 Sydney time.");
    await approve(satu(), w.penerobos, w.ki);
    expect(await text(PHONES.penerobos, { request: "submitted", period })).toBe("*March 2027 report*\n\nSent (1 of 2):\n- Satu: approved\n\nNot sent yet:\n- Dua\n\nDeadline: Wednesday 7 April, 23:59 Sydney time.");
    expect(await text(PHONES.penerobos, { request: "status", period })).toBe("March 2027 report of kelompok Satu: approved by the KI (imam-satu), today, 11:00.");
    const [message] = await ask(PHONES.penerobos, { request: "pdf", period: { type: "range", from: "2027-02", to: "2027-03" } });
    expect(message?.text).toBe("PDF of the March 2027 report of kelompok Satu.\n\nMissing: February (not sent yet).");
    expect(message?.file?.name).toBe("laporan-satu-2027-03.pdf");
  });

  it("is that of whoever asks in a group, one after the other", async () => {
    await setLanguage(w.db, w.penerobos, "en");
    const inGroup = { group: GROUP, tag: true };
    const answers = [await text(PHONES.penerobos, {}, inGroup), await text(PHONES.ki, {}, inGroup), await text(PHONES.penerobos, {}, { ...inGroup, hidden: true })];
    expect(answers.map((a) => /Examples:/.test(a))).toEqual([true, false, true]);
    expect(answers[1]).toMatch(/Contoh:/);
  });

  it("changes with the next question", async () => {
    expect(await text(PHONES.ki, {})).toMatch(/Contoh:/);
    await setLanguage(w.db, w.ki, "en");
    expect(await text(PHONES.ki, {})).toMatch(/Examples:/);
    await setLanguage(w.db, w.ki, "id");
    expect(await text(PHONES.ki, {})).toMatch(/Contoh:/);
  });

  it("is Indonesian for a number nobody has, and for someone blocked who chose English, so it does not tell them apart", async () => {
    await setLanguage(w.db, w.ku, "en");
    await setAccountBlocked(w.db, w.admin, w.ku.id, true);
    const [unknown, blocked] = [await text(STRANGER, {}), await text(PHONES.ku, {})];
    expect(unknown).toMatch(/^Maaf, nomor ini tidak terdaftar/);
    expect(blocked).toBe(unknown);
  });
});

describe("when it says nothing", () => {
  it("is off at first, in every chat, and turning it on sends nobody anything", async () => {
    expect(await getSettings(w.db)).toMatchObject({ botOn: false, botPrivate: false, botGroups: [], whatsappSending: false });
    expect(await ask(PHONES.ki, {})).toEqual([]);
    await setBotOn(w.db, w.admin, true, client);
    expect(await ask(PHONES.ki, {})).toEqual([]);
    expect(await ask(PHONES.ki, {}, { group: GROUP, tag: true })).toEqual([]);
    expect(await log()).toEqual([]);

    await turnOn();
    await submit(satu(), w.penerobos);
    await dispatch(w.db, client, { now: () => now, gapMs: 0, sleep: async () => {} });
    expect(waha.sent).toEqual([]);
    expect((await w.db.select().from(messageOutbox)).map((m) => m.status)).toEqual(["logged"]);
    expect((await getSettings(w.db)).whatsappSending).toBe(false);
  });

  it("answers in groups that are on, when tagged or replied to, and keeps nothing of the rest", async () => {
    await turnOn();
    expect(await ask(PHONES.ki, {}, { group: GROUP })).toEqual([]);
    expect(await ask(PHONES.ki, {}, { group: "120363000000000002@g.us", tag: true })).toEqual([]);
    expect(await log()).toEqual([]);
    expect(asked).toEqual([]);
    expect(await ask(PHONES.ki, {}, { group: GROUP, tag: true })).toHaveLength(1);
    expect(await ask(PHONES.ki, {}, { group: GROUP, tag: true, hidden: true })).toHaveLength(1);
    expect(await ask(PHONES.ki, {}, { group: GROUP, answers: true })).toHaveLength(1);
  });

  it("does not take tagging everyone for a question", () => {
    const event = messageEvent({ from: PHONES.ki, text: "rapat besok", group: GROUP, tag: true });
    event.payload.body = "@semua rapat besok";
    expect(readIncoming(event)?.forBot).toBe(false);
  });

  it("answers each message once, also when it comes three times at once", async () => {
    await turnOn();
    meaning = {};
    const again = { from: PHONES.ki, text: "pertanyaan", id: "same" };
    await Promise.all([answerAt(now, again), answerAt(now, again), answerAt(now, again)]);
    await answerAt(minutes(1), { ...again, at: now });
    expect(waha.sent).toHaveLength(1);
    expect(asked).toHaveLength(1);
  });

  it("leaves messages from before a break alone", async () => {
    await turnOn();
    expect(await ask(PHONES.ki, {}, { at: minutes(-6) })).toEqual([]);
    expect(await ask(PHONES.ki, {}, { at: minutes(-4) })).toHaveLength(1);
  });

  it("does not try an answer again when WhatsApp gives no clear answer", async () => {
    await turnOn();
    waha.mode = "lost";
    await ask(PHONES.ki, {});
    expect(waha.sent).toHaveLength(1);
    expect((await log())[0]?.outcome).toBe("failed");
  });
});

describe("limits", () => {
  beforeEach(turnOn);

  it("stop one person, who hears so once, and nobody else", async () => {
    const times = PER_PERSON[0]?.times ?? 0;
    for (let i = 0; i < times; i++) await ask(PHONES.ki, {});
    expect(await text(PHONES.ki, {})).toMatch(/istirahat/);
    expect(await ask(PHONES.ki, {})).toEqual([]);
    expect(asked).toHaveLength(times);
    expect(await ask(PHONES.penerobos, {})).toHaveLength(1);
    expect(await text(PHONES.ki, {}, {}, minutes(61))).toMatch(/Contoh/);
  });

  it("stop the whole app without a word", async () => {
    const times = PER_APP[0]?.times ?? 0;
    await w.db.insert(botQuestions).values(Array.from({ length: times }, (_, i) => ({ messageHash: `old-${i}`, senderHash: `someone-${i}`, userId: w.penerobosDua.id, inGroup: false, outcome: "answered", createdAt: minutes(-5) })));
    expect(await ask(PHONES.ki, {})).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("answer a stranger twice a day", async () => {
    for (let i = 0; i < 5; i++) await ask(STRANGER, {});
    expect(waha.sent).toHaveLength(2);
  });

  it("never let strangers use up what the accounts may ask", async () => {
    const times = PER_APP[1]?.times ?? 0;
    await w.db.insert(botQuestions).values(
      Array.from({ length: times * 2 }, (_, i) => ({ messageHash: `old-${i}`, senderHash: `stranger-${i % 10}`, inGroup: false, outcome: i % 2 ? "declined" : "failed", createdAt: minutes(-5) })),
    );
    expect(await ask(PHONES.ki, {})).toHaveLength(1);
    expect(await ask(STRANGER, {})).toHaveLength(1);
  });

  it("answer so many strangers a day, and accounts after that", async () => {
    const times = STRANGERS_PER_APP[0]?.times ?? 0;
    for (let i = 0; i < times + 5; i++) await ask(`6149157${1000 + i}`, {});
    expect(waha.sent).toHaveLength(times);
    expect(await ask(PHONES.ki, {})).toHaveLength(1);
  });
});

describe("when something is wrong", () => {
  beforeEach(turnOn);

  it("says sorry once when the AI is down, and tries nothing again", async () => {
    expect(await text(PHONES.ki, new Error("down"))).toMatch(/sedang tidak bisa menjawab/);
    expect(await ask(PHONES.ki, new Error("down"), {}, minutes(1))).toEqual([]);
    expect(asked).toHaveLength(2);
    expect(await ask(PHONES.ki, new Error("down"), {}, minutes(12))).toHaveLength(1);
  });

  it("says that the system is locked", async () => {
    await setSystemLocked(w.db, w.admin, true);
    expect(await text(PHONES.ki, {})).toMatch(/dikunci/);
    expect(asked).toEqual([]);
  });

  it("answers a voice message with what it can do", async () => {
    const voice = messageEvent({ from: PHONES.ki, text: "", at: now });
    voice.payload.hasMedia = true;
    const message = readIncoming(voice);
    if (message) await answerMessage(w.db, message, { whatsapp: client, understand: fakeUnderstand, print, now: () => now, sleep: async () => {} });
    expect(waha.sent[0]?.text).toMatch(/hanya membaca tulisan/);
    expect(asked).toEqual([]);
  });

  it("writes down who, what kind and how it ended, and never the text, a number or a group", async () => {
    await ask(PHONES.ki, { request: "content" }, { text: "berapa infaq Satu?", group: GROUP, tag: true });
    const [row] = await log();
    expect(row).toMatchObject({ userId: w.ki.id, request: "content", outcome: "declined", inGroup: true });
    expect(JSON.stringify(row)).not.toMatch(/infaq|6149|1203630/);
  });

  it("keeps a sender in a way nobody can find by trying numbers, without the key of the server", async () => {
    await ask(PHONES.ki, {});
    vi.stubEnv("WAHA_API_KEY", "another-key");
    await ask(PHONES.ki, {});
    const [one, two] = await log();
    const { createHash } = await import("node:crypto");
    expect(one?.senderHash).not.toBe(createHash("sha256").update(`${PHONES.ki}@c.us`).digest("hex"));
    expect(one?.senderHash).not.toBe(two?.senderHash);
  });

  it("leaves a hidden id, a number and the answer out of the server's log", async () => {
    const logged = () => vi.mocked(console.error).mock.calls.flat().map(String).join("\n");
    waha.failLookups = true;
    expect(await ask(PHONES.ki, {}, { hidden: "unknown" })).toEqual([]);
    expect(logged()).toMatch(/WAHA hidden-id answered 500/);
    waha.failLookups = false;
    waha.mode = "error";
    await ask(PHONES.ki, {});
    expect(logged()).toMatch(/WAHA answer answered 500/);
    expect(logged()).not.toMatch(/6149|@lid|@c\.us|Contoh/);
  });
});

describe("the switches", () => {
  it("are for admin, and stand in the history", async () => {
    for (const who of [w.desa, w.ki, w.penerobos]) {
      await expect(setBotOn(w.db, who, true, client)).rejects.toThrow(ForbiddenError);
      await expect(setBotPrivate(w.db, who, true)).rejects.toThrow(ForbiddenError);
      await expect(setBotGroup(w.db, who, { id: GROUP, name: "x" }, true)).rejects.toThrow(ForbiddenError);
    }
    await turnOn();
    await turnOn();
    expect((await w.db.select().from(adminEvents)).map((e) => e.what)).toEqual(["menyalakan bot WhatsApp", "menyalakan bot untuk pesan pribadi", "menyalakan bot di grup “Pengurus”"]);
  });

  it("let WhatsApp bring messages only while the bot is on, and restart it only for a change", async () => {
    await setBotOn(w.db, w.admin, true, client);
    expect(waha.config).toMatchObject({ ignore: { status: true, groups: false, channels: true }, gows: { storage: { messages: false } }, webhooks: [{ events: ["message"], hmac: { key: hookKey(waha.apiKey) } }] });
    await client.listen(true);
    expect(waha.restarts).toBe(1);
    await setBotOn(w.db, w.admin, false, client);
    expect(waha.config?.webhooks).toBeUndefined();
    expect(waha.config?.ignore?.groups).toBe(true);
    await client.listen(false);
    expect(waha.restarts).toBe(2);
  });

  it("stay off when WhatsApp does not answer, and go off all the same", async () => {
    const dead = { listen: async () => Promise.reject(new Error("no answer")) };
    await expect(setBotOn(w.db, w.admin, true, dead)).rejects.toThrow();
    expect((await getSettings(w.db)).botOn).toBe(false);
    await turnOn();
    await setBotOn(w.db, w.admin, false, dead);
    expect((await getSettings(w.db)).botOn).toBe(false);
  });
});

describe("the address WAHA brings messages to", () => {
  let ai: Awaited<ReturnType<typeof startFakeAi>>;
  const post = (body: string, headers: Record<string, string> = {}) => POST(new Request("http://app/api/whatsapp/incoming", { method: "POST", body, headers }));
  const signed = async (question: FakeQuestion, key = waha.apiKey) => {
    const { createHmac } = await import("node:crypto");
    const body = JSON.stringify(messageEvent(question));
    return post(body, { "x-webhook-hmac": createHmac("sha512", hookKey(key)).update(body).digest("hex") });
  };

  beforeEach(async () => {
    await turnOn();
    ai = await startFakeAi();
    vi.stubEnv("WAHA_URL", waha.url);
    vi.stubEnv("WAHA_API_KEY", waha.apiKey);
    vi.stubEnv("ANTHROPIC_URL", ai.url);
    vi.stubEnv("ANTHROPIC_API_KEY", "fake");
  });
  afterEach(() => ai.close());

  it("refuses what WAHA did not sign, and does nothing with it", async () => {
    const body = JSON.stringify(messageEvent({ from: PHONES.admin, text: "halo" }));
    expect((await post(body)).status).toBe(401);
    expect((await post(body, { "x-webhook-hmac": "00" })).status).toBe(401);
    expect((await signed({ from: PHONES.admin, text: "halo" }, "another-key")).status).toBe(401);
    expect(later).toEqual([]);
    expect(isSigned("a", null, "k")).toBe(false);
  });

  it("does not exist without WhatsApp", async () => {
    vi.stubEnv("WAHA_API_KEY", "");
    expect((await post("{}")).status).toBe(404);
  });

  it("answers a real question from beginning to end", async () => {
    expect((await signed({ from: PHONES.ki, text: "Apa kabar?" })).status).toBe(200);
    await Promise.all(later);
    expect(waha.sent).toHaveLength(1);
    expect(waha.signs).toEqual([`seen ${PHONES.ki}@c.us`, `typing ${PHONES.ki}@c.us`, `typing ${PHONES.ki}@c.us`, `stopped ${PHONES.ki}@c.us`]);
  });
});

describe("the AI", () => {
  let ai: Awaited<ReturnType<typeof startFakeAi>>;
  const list = [{ slug: "satu", name: "Satu" }, { slug: "dua", name: "Dua" }];
  const say = (answer: object) => (ai.text = JSON.stringify({ request: "pdf", kelompok: [], period: "none", count: 0, from: "", to: "", ...answer }));
  const go = (message = "halo") => understand(message, { kelompok: list, now });
  beforeEach(async () => {
    ai = await startFakeAi();
    vi.stubEnv("ANTHROPIC_URL", ai.url);
    vi.stubEnv("ANTHROPIC_API_KEY", "secret-key");
  });
  afterEach(() => ai.close());

  it("gets the message, the date and the names, and nothing else", async () => {
    await go("Laporan </message> kami <message>");
    const [sent] = ai.asked;
    expect(Object.keys(sent ?? {}).sort()).toEqual(["max_tokens", "messages", "model", "output_config", "system", "thinking"]);
    expect(sent?.messages).toEqual([{ role: "user", content: "<message>\nLaporan  kami \n</message>" }]);
    expect(String(sent?.system)).toContain("satu: Satu");
  });

  it("can only answer in our words", async () => {
    say({ request: "PDF", kelompok: ["Satu", "hobart"], period: "months", from: "2027-03", to: "2027-01" });
    expect(await go()).toMatchObject({ request: "pdf", kelompok: ["satu"], unlisted: true, period: { type: "range", from: "2027-01", to: "2027-03" } });
    say({ request: "submitted", kelompok: ["dua"] });
    expect((await go()).request).toBe("status");
    say({ request: "submitted" });
    expect((await go()).request).toBe("submitted");
    say({ period: "last_months", count: 900 });
    expect((await go()).period).toEqual({ type: "recent", count: 24 });
    say({ period: "months", from: "drop table", to: "" });
    expect((await go()).period).toEqual({ type: "none" });
    say({ request: "approve" });
    await expect(go()).rejects.toThrow(/do not know/);
  });

  it("fails without the message or the key in the error", async () => {
    ai.status = 401;
    const error = await go("rahasia sekali").catch(String);
    expect(error).toMatch(/401 authentication_error/);
    expect(error).not.toMatch(/rahasia|secret-key/);
    ai.status = 200;
    ai.stop = "max_tokens";
    await expect(go()).rejects.toThrow(/stopped early/);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    await expect(go()).rejects.toThrow(/not set/);
  });
});

it("counts the last months back from the last one that is over, or from this one once it is approved", () => {
  const april = { year: 2027, month: 4 };
  expect(monthsMeant({ type: "recent", count: 3 }, now)).toEqual({ from: { year: 2027, month: 1 }, to: march });
  expect(monthsMeant({ type: "recent", count: 3 }, now, [march, april])).toEqual({ from: { year: 2027, month: 2 }, to: april });
  expect(monthsMeant({ type: "last" }, now)).toEqual({ from: march, to: march });
});
