import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startFakeWaha, type FakeWaha } from "../scripts/fake-waha";
import { logIn } from "@/lib/auth/login";
import { hashPassword } from "@/lib/auth/password";
import { askForCode, checkCode, finishReset, getResetStep, PER_APP, RESET_LIMITS, roomAgainAt, sendCode } from "@/lib/auth/reset";
import { createSession, readSession } from "@/lib/auth/session";
import { setLanguage } from "@/lib/data/account";
import { setAccountActive, setAccountBlocked } from "@/lib/data/accounts";
import { changeReport, saveReport } from "@/lib/data/reports";
import { messageOutbox, passwordResets, settings, users } from "@/lib/db/schema";
import { canResetByCode } from "@/lib/permissions";
import { dispatch } from "@/lib/whatsapp/dispatch";
import { listMessages, sendAgain } from "@/lib/whatsapp/log";
import { canSendNow } from "@/lib/whatsapp/review-link";
import { WahaClient } from "@/lib/whatsapp/waha";
import { addUser, COMPLETE, testWorld } from "./helpers";

// Numbers from the range Australia keeps free for films and books.
const PHONE = "61491570006";
const SHARED = "61491570156";
const OLD = "sandi-yang-lama";
/** Hashing is slow on purpose, so once is enough. */
const hashed = hashPassword(OLD);
const NEW = "sandi-yang-baru";
/** 23:00 in Sydney, when other messages wait for the morning. */
const now = new Date("2027-04-02T12:00:00Z");
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

let w: Awaited<ReturnType<typeof testWorld>>;
let waha: FakeWaha;
let client: WahaClient;
/** Everything the server wrote to its log. */
let printed: unknown[][];

beforeEach(async () => {
  vi.stubEnv("APP_URL", "https://laporan.example/");
  printed = [];
  for (const method of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...line) => void printed.push(line));
  }
  w = await testWorld();
  await w.db.update(users).set({ phone: PHONE, passwordHash: await hashed }).where(eq(users.id, w.penerobos.id));
  await w.db.insert(settings).values({ key: "whatsappSending", value: true, updatedAt: later(-60) });
  waha = await startFakeWaha({ status: "WORKING" });
  client = new WahaClient({ url: waha.url, apiKey: waha.apiKey, sendTimeoutMs: 300 });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await waha.close();
});

const run = (at: Date) => dispatch(w.db, client, { now: () => at, gapMs: 0, sleep: async () => {} });
const outbox = () => w.db.select().from(messageOutbox).orderBy(asc(messageOutbox.id));
const rows = () => w.db.select().from(passwordResets).orderBy(asc(passwordResets.id));
const lock = () => w.db.insert(settings).values({ key: "systemLocked", value: true });

let address = 0;
/** What the page does: note the question, answer, then send. Every question from another address, unless one is given. */
async function ask(login: string, at = now, ip = `10.0.0.${++address}`) {
  const asked = await askForCode(w.db, { login, ip }, at);
  if (!asked.ok) return asked;
  if (await sendCode(w.db, asked.id, login, at)) await run(at);
  return asked;
}
async function token(login: string, at = now) {
  const asked = await ask(login, at);
  if (!asked.ok) throw new Error(asked.because);
  return asked.token;
}
const codeIn = (text: string | undefined) => /\d{6}/.exec(text ?? "")?.[0] ?? "";
const lastCode = () => codeIn(waha.sent.at(-1)?.text);
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");
const verified = async (login: string, at = now) => {
  const result = await checkCode(w.db, await token(login, at), lastCode(), at);
  if (!result.ok) throw new Error(result.error);
  return result.token;
};
const finish = (t: string, { userId = null as number | null, password = NEW, at = now } = {}) =>
  finishReset(w.db, { token: t, userId, password, userAgent: "test" }, at);
const tryLogin = (login: string, password: string) => logIn(w.db, { login, password, ip: "1.1.1.1", userAgent: null }, now);

describe("the whole way", () => {
  it("sends a code to the account's own number, takes a new password, and signs in", async () => {
    const other = await createSession(w.db, w.penerobos.id, "another device", now);
    for (let i = 0; i < 6; i++) await tryLogin("penerobos-satu", "salah");
    const first = await token(" Penerobos-Satu ");
    expect(waha.sent.map((m) => m.chatId)).toEqual([`${PHONE}@c.us`]);
    expect(await getResetStep(w.db, first, now)).toMatchObject({ step: "code", state: "open", askAgainAt: later(1) });

    const checked = await checkCode(w.db, first, lastCode(), now);
    if (!checked.ok) throw new Error(checked.error);
    expect(await getResetStep(w.db, checked.token, now)).toEqual({
      step: "password",
      accounts: [{ id: w.penerobos.id, username: "penerobos-satu", role: "Penerobos Satu" }],
    });
    const session = await finish(checked.token);
    expect(await readSession(w.db, session.token, now)).toMatchObject({ id: w.penerobos.id, mustChangePassword: false });
    expect(await readSession(w.db, other.token, now)).toBeNull();
    // Also no longer locked after the wrong tries.
    expect((await tryLogin("penerobos-satu", NEW)).ok).toBe(true);
    expect(await tryLogin("penerobos-satu", OLD)).toEqual({ ok: false, error: "invalid" });

    await run(now);
    expect(waha.sent).toHaveLength(2);
    expect(waha.sent[1]).toMatchObject({ chatId: `${PHONE}@c.us`, text: expect.stringContaining("segera beri tahu admin") });
    expect(waha.sent[1]?.text).toContain("penerobos-satu");
  });

  it("takes a phone number however login takes it", async () => {
    for (const [i, phone] of ["0491 570 006", "+61 491 570 006", "+61 (0)491-570-006"].entries()) {
      await token(phone, later(i * 60 + i));
      expect(waha.sent).toHaveLength(i + 1);
    }
  });

  it("says what the code is for, how long it works, and to share it with nobody", async () => {
    await token("penerobos-satu");
    const text = waha.sent[0]?.text ?? "";
    expect(text).toMatch(/^Assalamualaikum\.\n\n\*\d{6}\* adalah kode untuk membuat kata sandi baru di Laporan Bulanan\./);
    expect(text).toContain("Berlaku 10 menit");
    expect(text).toContain("Jangan berikan kode ini kepada siapa pun");
  });

  it("writes the code and the news in the language of the account", async () => {
    await setLanguage(w.db, w.penerobos, "en");
    const t = await verified("penerobos-satu");
    expect(waha.sent[0]?.text).toMatch(/^Assalamualaikum\.\n\n\*\d{6}\* is your code to make a new password in Laporan Bulanan\.\n\nIt works for 10 minutes and only once\. Do not give this code to anyone/);
    await finish(t);
    await run(now);
    expect(waha.sent[1]?.text).toMatch(/The password of the account penerobos-satu .* on Friday 2 April, 23:00 Sydney time\.\n\nIf it was not you, tell admin straight away\./);
    expect((await outbox())[0]?.body).toContain("•••••• is your code");
  });

  it("asks which account only after the code was right, when a number has several", async () => {
    for (const { id } of [w.ki, w.ku, w.admin]) await w.db.update(users).set({ phone: SHARED }).where(eq(users.id, id));
    const first = await token("0491570156");
    expect(waha.sent).toHaveLength(1);
    expect(JSON.stringify(await getResetStep(w.db, first, now))).not.toContain("satu");
    const checked = await checkCode(w.db, first, lastCode(), now);
    if (!checked.ok) throw new Error(checked.error);
    const step = await getResetStep(w.db, checked.token, now);
    expect(step?.step === "password" && step.accounts.map((a) => a.username)).toEqual(["imam-satu", "ku-satu"]);

    await expect(finish(checked.token)).rejects.toMatchObject({ code: "choose" });
    for (const userId of [w.admin.id, w.penerobos.id]) await expect(finish(checked.token, { userId })).rejects.toMatchObject({ code: "choose" });
    const session = await finish(checked.token, { userId: w.ku.id });
    expect(await readSession(w.db, session.token, now)).toMatchObject({ id: w.ku.id });
  });

  it("changes only the account whose user ID was typed, also when others share its number", async () => {
    for (const { id } of [w.ki, w.ku]) await w.db.update(users).set({ phone: SHARED }).where(eq(users.id, id));
    const step = await getResetStep(w.db, await verified("ku-satu"), now);
    expect(step?.step === "password" && step.accounts.map((a) => a.username)).toEqual(["ku-satu"]);
  });

  it("holds the new password to the same rules as everywhere", async () => {
    const t = await verified("penerobos-satu");
    await expect(finish(t, { password: "pendek" })).rejects.toMatchObject({ code: "too_short" });
    await expect(finish(t, { password: "Penerobos-Satu" })).rejects.toMatchObject({ code: "is_username" });
    await finish(t);
  });
});

describe("the answer tells nothing about the account", () => {
  /** Everything a person can see, from asking until the last try. */
  const seen = async (login: string) => {
    const t = await token(login);
    const code = lastCode() || "123456";
    const steps: unknown[] = [await getResetStep(w.db, t, now), await askForCode(w.db, { login, ip: "10.1.1.1" }, now)];
    for (let i = 0; i < 6; i++) steps.push(await checkCode(w.db, t, wrong(code), now));
    steps.push(await getResetStep(w.db, t, now), await getResetStep(w.db, t, later(11)));
    return JSON.stringify(steps);
  };

  it("for a login that exists, does not exist, has no number, is blocked, deregistered or admin", async () => {
    await setAccountBlocked(w.db, w.admin, w.penerobosDua.id, true);
    await setAccountActive(w.db, w.admin, w.kiDua.id, false);
    for (const { id } of [w.penerobosDua, w.kiDua, w.admin]) await w.db.update(users).set({ phone: SHARED }).where(eq(users.id, id));
    const real = await seen("penerobos-satu");
    expect(waha.sent).toHaveLength(1);
    for (const login of ["tidak-ada", "ku-satu", "penerobos-dua", "imam-dua", "admin", "0491570156", "0491570999"]) {
      expect(await seen(login), login).toBe(real);
    }
    expect(waha.sent).toHaveLength(1);
    expect(real).not.toContain(PHONE.slice(-3));
  });

  it("is given before anyone looks up whose login it is", async () => {
    await askForCode(w.db, { login: "penerobos-satu", ip: "1.1.1.1" }, now);
    await askForCode(w.db, { login: "tidak-ada", ip: "1.1.1.1" }, now);
    const [real, unknown] = await rows();
    const blank = { phone: null, userId: null, codeHash: null, tries: 0, verifiedAt: null, usedAt: null, createdAt: now, ip: "1.1.1.1" };
    expect(real).toMatchObject(blank);
    expect(unknown).toMatchObject(blank);
    expect(real?.login).not.toContain("penerobos");
    expect(await outbox()).toEqual([]);
  });

  it("takes about as long to refuse a code when there is none", async () => {
    const time = async (login: string) => {
      const t = await token(login);
      await checkCode(w.db, t, "000000", now);
      const took: number[] = [];
      for (let i = 0; i < 4; i++) {
        const start = performance.now();
        await checkCode(w.db, t, "000000", now);
        took.push(performance.now() - start);
      }
      return Math.min(...took);
    };
    const [real, unknown] = [await time("penerobos-satu"), await time("tidak-ada")];
    expect(unknown / real).toBeGreaterThan(0.5);
    expect(unknown / real).toBeLessThan(2);
  });

  it("does not say that the limit of a number is reached", async () => {
    for (let i = 0; i < 3; i++) await token("penerobos-satu", later(i * 2));
    expect(waha.sent).toHaveLength(3);
    const silent = await ask("0491570006", later(7));
    expect(silent.ok).toBe(true);
    expect(waha.sent).toHaveLength(3);
  });
});

describe("a code", () => {
  it("is stored only as a hash, and is in no log, no error and not in admin's message log", async () => {
    const codes: string[] = [];
    let at = now;
    for (const mode of ["ok", "refuse", "error", "lost", "slow"] as const) {
      waha.mode = mode;
      const spy = vi.spyOn(client, "sendText");
      await token("penerobos-satu", at);
      codes.push(codeIn(spy.mock.calls[0]?.[1]));
      spy.mockRestore();
      at = new Date(at.getTime() + 5 * 3_600_000);
    }
    expect(codes.every((c) => /^\d{6}$/.test(c))).toBe(true);
    const { messages } = await listMessages(w.db, w.admin, {}, at);
    expect(messages).toHaveLength(5);
    const everything = [await outbox(), await rows(), messages, await listMessages(w.db, w.admin, {}, at), printed.map((line) => line.map(String))];
    for (const code of codes) expect(JSON.stringify(everything)).not.toContain(code);
    expect(printed.length).toBeGreaterThan(0);
    expect(messages[0]).toMatchObject({ kind: "reset_code", body: expect.stringContaining("•••••• adalah kode") });
    expect((await rows()).at(-1)?.codeHash).toMatch(/^scrypt\$/);
  });

  it("differs every time", async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      await token("penerobos-satu", later(i * 2));
      seen.add(lastCode());
    }
    expect(seen.size).toBe(3);
  });

  it("works for ten minutes", async () => {
    const t = await token("penerobos-satu");
    expect(await checkCode(w.db, t, lastCode(), later(RESET_LIMITS.minutes))).toEqual({ ok: false, error: "over" });
    expect((await checkCode(w.db, t, lastCode(), later(9.9))).ok).toBe(true);
  });

  it("works once, also when it is typed twice at the same moment", async () => {
    const t = await token("penerobos-satu");
    const results = await Promise.all([checkCode(w.db, t, lastCode(), now), checkCode(w.db, t, lastCode(), now)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect((await checkCode(w.db, t, lastCode(), now)).ok).toBe(false);
    const good = results.find((r) => r.ok);
    if (!good?.ok) throw new Error("no code was right");
    expect((await checkCode(w.db, good.token, lastCode(), now)).ok).toBe(false);

    const done = await Promise.allSettled([finish(good.token), finish(good.token)]);
    expect(done.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(finish(good.token)).rejects.toMatchObject({ code: "over" });
  });

  it("is cancelled by a newer one, also when that was asked for in another way", async () => {
    const first = await token("penerobos-satu");
    const old = lastCode();
    const second = await token("0491570006");
    expect((await checkCode(w.db, first, old, now)).ok).toBe(false);
    expect((await checkCode(w.db, first, lastCode(), now)).ok).toBe(false);
    expect((await checkCode(w.db, second, lastCode(), now)).ok).toBe(true);
  });

  it("allows five wrong tries, also all at once", async () => {
    const t = await token("penerobos-satu");
    const code = lastCode();
    const results = await Promise.all(Array.from({ length: 9 }, () => checkCode(w.db, t, wrong(code), now)));
    expect(results.filter((r) => !r.ok && r.error === "wrong").map((r) => "left" in r && r.left).sort()).toEqual([1, 2, 3, 4]);
    expect(await checkCode(w.db, t, code, now)).toEqual({ ok: false, error: "used_up" });
    expect(await getResetStep(w.db, t, now)).toMatchObject({ state: "used_up" });
  });

  it("works only in the browser that asked, and not to skip the code", async () => {
    const t = await token("penerobos-satu");
    expect(await checkCode(w.db, "made-up", lastCode(), now)).toEqual({ ok: false, error: "over" });
    expect(await checkCode(w.db, undefined, lastCode(), now)).toEqual({ ok: false, error: "over" });
    await expect(finish(t)).rejects.toMatchObject({ code: "over" });
    const checked = await checkCode(w.db, t, lastCode(), now);
    if (!checked.ok) throw new Error(checked.error);
    // The cookie from before the code is worth nothing now.
    await expect(finish(t)).rejects.toMatchObject({ code: "over" });
    await expect(finish(checked.token, { at: later(10) })).rejects.toMatchObject({ code: "over" });
  });
});

describe("limits", () => {
  it("per login: once a minute, three an hour, six a day, whether it exists or not", async () => {
    for (const login of ["penerobos-satu", "tidak-ada"]) {
      expect((await ask(login)).ok).toBe(true);
      expect(await ask(login, later(0.5))).toEqual({ ok: false, because: "login", until: later(1) });
      expect((await ask(login, later(1))).ok).toBe(true);
      expect((await ask(login, later(2))).ok).toBe(true);
      expect(await ask(login, later(4))).toEqual({ ok: false, because: "login", until: later(60) });
      for (const at of [60, 61, 62]) expect((await ask(login, later(at))).ok).toBe(true);
      expect(await ask(login, later(300))).toEqual({ ok: false, because: "login", until: later(24 * 60) });
    }
    expect(waha.sent).toHaveLength(6);
  });

  it("per number, over all accounts and ways to ask", async () => {
    for (const { id } of [w.ki, w.ku, w.penerobosDua, w.kiDua]) await w.db.update(users).set({ phone: SHARED }).where(eq(users.id, id));
    for (const login of ["imam-satu", "ku-satu", "penerobos-dua", "imam-dua", "0491570156"]) await token(login);
    expect(waha.sent).toHaveLength(3);
    await token("imam-dua", later(61));
    expect(waha.sent).toHaveLength(4);
  });

  it("per address, over all logins", async () => {
    for (let i = 0; i < 10; i++) expect((await ask(`tebak-${i}`, now, "10.9.9.9")).ok).toBe(true);
    expect(await ask("penerobos-satu", later(1), "10.9.9.9")).toEqual({ ok: false, because: "address", until: later(60) });
    expect((await ask("penerobos-satu", later(1), "10.9.9.8")).ok).toBe(true);
  });

  it("for the whole app", async () => {
    const perHour = PER_APP[0]?.times ?? 0;
    for (let i = 0; i <= perHour; i++) {
      await addUser(w.db, `ku-${i}`, { level: "kelompok", role: "ku", kelompokId: w.satu.id, phone: `614915701${String(i).padStart(2, "0")}` });
      expect((await ask(`ku-${i}`)).ok).toBe(true);
    }
    expect(waha.sent).toHaveLength(perHour);
  }, 60_000);

  it("hold when questions come all at once", async () => {
    const all = await Promise.all(Array.from({ length: 8 }, (_, i) => askForCode(w.db, { login: "penerobos-satu", ip: `10.2.0.${i}` }, now)));
    expect(all.filter((r) => r.ok)).toHaveLength(1);
  });

  it("make room again when the oldest is old enough", () => {
    const limits = [{ times: 2, within: 60_000 * 10 }];
    expect(roomAgainAt([], limits, now)).toBeNull();
    expect(roomAgainAt([now], limits, now)).toBeNull();
    expect(roomAgainAt([later(-3), later(-1), later(-9)], limits, now)).toEqual(later(7));
  });
});

describe("who gets no code", () => {
  it("is anyone blocked, deregistered, without a number, or admin", () => {
    const account = { level: "kelompok", active: true, blockedAt: null, phone: PHONE } as const;
    expect(canResetByCode(account)).toBe(true);
    expect(canResetByCode({ ...account, level: "desa" })).toBe(true);
    expect(canResetByCode({ ...account, level: "admin" })).toBe(false);
    expect(canResetByCode({ ...account, active: false })).toBe(false);
    expect(canResetByCode({ ...account, blockedAt: now })).toBe(false);
    expect(canResetByCode({ ...account, phone: null })).toBe(false);
  });

  it("also holds when it happens on the way", async () => {
    const t = await verified("penerobos-satu");
    await setAccountBlocked(w.db, w.admin, w.penerobos.id, true);
    await expect(finish(t)).rejects.toMatchObject({ code: "no_account" });
    await setAccountBlocked(w.db, w.admin, w.penerobos.id, false);
    await w.db.update(users).set({ phone: SHARED }).where(eq(users.id, w.penerobos.id));
    await expect(finish(t)).rejects.toMatchObject({ code: "no_account" });
    await w.db.update(users).set({ phone: PHONE, level: "admin", role: null, kelompokId: null }).where(eq(users.id, w.penerobos.id));
    await expect(finish(t)).rejects.toMatchObject({ code: "no_account" });
  });

  it("is both people when a number without its country fits two", async () => {
    await w.db.update(users).set({ phone: "64491570006" }).where(eq(users.id, w.ku.id));
    await token("0491570006");
    expect(waha.sent).toEqual([]);
    await token("+61491570006", later(61));
    expect(waha.sent.map((m) => m.chatId)).toEqual([`${PHONE}@c.us`]);
  });
});

describe("sending", () => {
  it("happens at night and during the system lock, ahead of what was waiting", async () => {
    await w.db.update(users).set({ phone: SHARED }).where(eq(users.id, w.ki.id));
    const ref = { kelompokId: w.satu.id, month: { year: 2027, month: 3 } };
    const afternoon = later(-12 * 60);
    waha.status = "SCAN_QR_CODE";
    await saveReport(w.db, w.penerobos, ref, COMPLETE, afternoon);
    await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now: afternoon });
    waha.status = "WORKING";
    await w.db.update(settings).set({ updatedAt: later(-24 * 60) });

    const morning = later(10 * 60);
    const asked = await askForCode(w.db, { login: "penerobos-satu", ip: "1.1.1.1" }, morning);
    if (!asked.ok) throw new Error("refused");
    await sendCode(w.db, asked.id, "penerobos-satu", morning);
    await run(morning);
    expect(waha.sent.map((m) => m.chatId)).toEqual([`${PHONE}@c.us`, `${SHARED}@c.us`]);

    await lock();
    const night = later(24 * 60);
    const t = await verified("penerobos-satu", night);
    await finish(t, { at: night });
    await run(night);
    expect(waha.sent).toHaveLength(4);
  });

  it("does not wait for the pause between messages", async () => {
    await w.db.insert(messageOutbox).values({ key: "test:1", kind: "test", toPhone: SHARED, body: "x", status: "sent", attemptedAt: now, createdAt: now });
    const asked = await askForCode(w.db, { login: "penerobos-satu", ip: "1.1.1.1" }, now);
    if (!asked.ok) throw new Error("refused");
    await sendCode(w.db, asked.id, "penerobos-satu", now);
    const sleep = async () => {
      throw new Error("it waited");
    };
    await dispatch(w.db, client, { now: () => now, gapMs: 4_000, sleep });
    expect(waha.sent).toHaveLength(1);
  });

  it("says how long is left when it was held up, and drops a code that could not go out in time", async () => {
    waha.status = "SCAN_QR_CODE";
    await token("penerobos-satu");
    waha.status = "WORKING";
    await run(later(4));
    expect(waha.sent[0]?.text).toContain("Berlaku 6 menit");

    waha.status = "SCAN_QR_CODE";
    await token("penerobos-satu", later(20));
    waha.status = "WORKING";
    await run(later(30));
    expect(waha.sent).toHaveLength(1);
    expect((await outbox()).at(-1)).toMatchObject({ status: "failed", lastError: "expired" });
  });

  it("drops a waiting code when a newer one was asked for or the number has changed", async () => {
    waha.status = "SCAN_QR_CODE";
    await token("penerobos-satu");
    await token("penerobos-satu", later(2));
    waha.status = "WORKING";
    await run(later(3));
    expect(waha.sent).toHaveLength(1);
    expect((await outbox()).map((r) => r.status)).toEqual(["logged", "sent"]);

    waha.status = "SCAN_QR_CODE";
    await token("penerobos-satu", later(5));
    await w.db.update(users).set({ phone: SHARED }).where(eq(users.id, w.penerobos.id));
    waha.status = "WORKING";
    await run(later(6));
    expect(waha.sent).toHaveLength(1);
  });

  it("cannot be repeated by admin", async () => {
    waha.mode = "refuse";
    await token("penerobos-satu");
    const [message] = await outbox();
    expect(message?.status).toBe("failed");
    await expect(sendAgain(w.db, w.admin, message?.id ?? 0, now)).rejects.toMatchObject({ code: "code" });
  });

  it("is only offered while messages really go out", async () => {
    expect(await canSendNow(w.db, client)).toBe(true);
    waha.status = "SCAN_QR_CODE";
    expect(await canSendNow(w.db, client)).toBe(false);
    waha.status = "WORKING";
    await w.db.update(settings).set({ value: false }).where(eq(settings.key, "whatsappSending"));
    expect(await canSendNow(w.db, client)).toBe(false);
    await w.db.update(settings).set({ value: true }).where(eq(settings.key, "whatsappSending"));
    vi.stubEnv("APP_URL", "");
    expect(await canSendNow(w.db, client)).toBe(false);
  });
});
