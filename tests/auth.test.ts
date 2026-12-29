import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { changeOwnPassword, resetPassword, skipPasswordPrompt } from "@/lib/auth/account";
import { defaultPassword, randomPassword } from "@/lib/auth/default-password";
import { lockedUntil, logIn } from "@/lib/auth/login";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { deleteSession, readSession } from "@/lib/auth/session";
import { loginAttempts, sessions, users } from "@/lib/db/schema";
import { ForbiddenError } from "@/lib/errors";
import { normalizePhone } from "@/lib/phone";
import { addUser, testWorld } from "./helpers";

const PASSWORD = "sandi-untuk-tes";
/** Hashing is slow on purpose, so once is enough. */
const hashed = hashPassword(PASSWORD);
const now = new Date("2027-01-10T00:00:00Z");
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
let w: Awaited<ReturnType<typeof testWorld>>;

const tryLogin = (login: string, password = PASSWORD, at = now, ip = "1.1.1.1") =>
  logIn(w.db, { login, password, ip, userAgent: "test" }, at);

beforeEach(async () => {
  w = await testWorld();
  await w.db
    .update(users)
    .set({ passwordHash: await hashed, phone: "61400000001" })
    .where(eq(users.id, w.penerobos.id));
});

describe("logging in", () => {
  it("works with the user ID in any case, and starts a session", async () => {
    const result = await tryLogin(" Penerobos-Satu ");
    if (!result.ok) throw new Error(result.error);
    expect(await readSession(w.db, result.token, now)).toMatchObject({ id: w.penerobos.id, role: "penerobos" });
    const [stored] = await w.db.select().from(sessions);
    expect(stored?.tokenHash).not.toContain(result.token);
  });

  it("works with the phone number however it is written", async () => {
    for (const phone of ["0400 000 001", "+61 400 000 001", "61400000001", "400000001", "+61 (0)400-000-001"]) {
      expect((await tryLogin(phone)).ok).toBe(true);
    }
  });

  it("asks for the user ID when two accounts share a number", async () => {
    await addUser(w.db, "kembar", { level: "admin", role: null, phone: "61400000001" });
    expect(await tryLogin("0400000001")).toEqual({ ok: false, error: "ambiguous_phone" });
  });

  it("gives the same answer for a wrong password, an unknown ID and a switched-off account", async () => {
    const invalid = { ok: false, error: "invalid" };
    expect(await tryLogin("penerobos-satu", "salah")).toEqual(invalid);
    expect(await tryLogin("tidak-ada")).toEqual(invalid);
    await w.db.update(users).set({ active: false }).where(eq(users.id, w.penerobos.id));
    expect(await tryLogin("penerobos-satu")).toEqual(invalid);
  });
});

describe("the log of wrong tries", () => {
  it("never holds what was typed when it matches no account, and still locks it", async () => {
    const typed = "Rahasia-Saya-123";
    for (let i = 0; i < 5; i++) expect(await tryLogin(typed)).toMatchObject({ error: "invalid" });
    expect(await tryLogin(typed)).toMatchObject({ error: "locked" });
    await tryLogin("penerobos-satu", "salah");
    const logged = (await w.db.select().from(loginAttempts)).map((row) => row.login);
    expect(logged.join(" ").toLowerCase()).not.toContain("rahasia");
    expect(new Set(logged.slice(0, 6)).size).toBe(1);
    expect(logged.at(-1)).toBe("penerobos-satu");
  });
});

describe("rate limit", () => {
  const failFiveTimes = async () => {
    for (let i = 0; i < 5; i++) expect(await tryLogin("penerobos-satu", "salah")).toMatchObject({ error: "invalid" });
  };

  it("locks a login for 15 minutes after five wrong tries, also for the right password and the phone number", async () => {
    await failFiveTimes();
    expect(await tryLogin("penerobos-satu")).toEqual({ ok: false, error: "locked", until: later(15) });
    expect(await tryLogin("0400000001", PASSWORD, later(14))).toMatchObject({ error: "locked" });
    expect((await tryLogin("penerobos-satu", PASSWORD, later(15))).ok).toBe(true);
  });

  it("does not lock other people", async () => {
    await failFiveTimes();
    expect(await tryLogin("imam-satu", "salah")).toMatchObject({ error: "invalid" });
  });

  it("starts counting again after a correct password", async () => {
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 4; i++) await tryLogin("penerobos-satu", "salah");
      expect((await tryLogin("penerobos-satu")).ok).toBe(true);
    }
  });

  it("holds when the tries come all at once", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => tryLogin("penerobos-satu", "salah")));
    expect(results.filter((r) => !r.ok && r.error === "invalid")).toHaveLength(5);
  });

  it("stops one address trying many logins", async () => {
    for (let i = 0; i < 50; i++) await tryLogin(`tebak-${i}`, "x");
    expect(await tryLogin("penerobos-satu")).toMatchObject({ error: "locked" });
    expect((await tryLogin("penerobos-satu", PASSWORD, now, "2.2.2.2")).ok).toBe(true);
  }, 60_000);

  it("counts five tries within 15 minutes, not spread out", () => {
    expect(lockedUntil([0, 5, 10, 14, 16].map(later), later(17))).toBeNull();
    expect(lockedUntil([0, 5, 10, 14, 15].map(later), later(17))).toEqual(later(30));
  });
});

describe("sessions and passwords", () => {
  const session = async (at = now) => {
    const r = await tryLogin("penerobos-satu", PASSWORD, at);
    if (!r.ok) throw new Error(r.error);
    return r.token;
  };

  it("ends after 30 days, on logout, and when the account is switched off", async () => {
    const token = await session();
    expect(await readSession(w.db, token, later(30 * 24 * 60 + 1))).toBeNull();
    expect(await readSession(w.db, "made-up", now)).toBeNull();
    await w.db.update(users).set({ active: false }).where(eq(users.id, w.penerobos.id));
    expect(await readSession(w.db, token, now)).toBeNull();
    await w.db.update(users).set({ active: true }).where(eq(users.id, w.penerobos.id));
    await deleteSession(w.db, token);
    expect(await readSession(w.db, token, now)).toBeNull();
  });

  it("changing the password needs the current one and signs out other devices", async () => {
    const mine = await session();
    const other = await session();
    const change = (current: string, next: string) =>
      changeOwnPassword(w.db, w.penerobos, { current, next, sessionToken: mine });
    await expect(change("salah", "sandi-yang-baru")).rejects.toMatchObject({ code: "wrong_password" });
    await expect(change(PASSWORD, "pendek")).rejects.toMatchObject({ code: "too_short" });
    await expect(change(PASSWORD, PASSWORD)).rejects.toMatchObject({ code: "same" });
    await expect(change(PASSWORD, "Penerobos-Satu")).rejects.toMatchObject({ code: "is_username" });
    await change(PASSWORD, "sandi-yang-baru");
    expect(await readSession(w.db, mine, now)).not.toBeNull();
    expect(await readSession(w.db, other, now)).toBeNull();
    expect(await tryLogin("penerobos-satu")).toMatchObject({ error: "invalid" });
    expect((await tryLogin("penerobos-satu", "sandi-yang-baru")).ok).toBe(true);
  });

  it("an admin reset signs out, unlocks, and asks for a new password", async () => {
    const token = await session();
    for (let i = 0; i < 5; i++) await tryLogin("penerobos-satu", "salah");
    await resetPassword(w.db, w.admin, w.penerobos.id, "dari-admin");
    expect(await readSession(w.db, token, now)).toBeNull();
    const result = await tryLogin("penerobos-satu", "dari-admin");
    if (!result.ok) throw new Error(result.error);
    expect((await readSession(w.db, result.token, now))?.mustChangePassword).toBe(true);
  });

  it("lets everyone but admin put off the first change", async () => {
    await expect(skipPasswordPrompt(w.db, w.admin)).rejects.toThrow(ForbiddenError);
    await expect(skipPasswordPrompt(w.db, w.ku)).resolves.toBeUndefined();
  });

  it("hashes with a new salt every time", async () => {
    const [a, b] = await Promise.all([hashPassword("sama"), hashPassword("sama")]);
    expect(a).not.toBe(b);
    expect(await verifyPassword("sama", a)).toBe(true);
    expect(await verifyPassword("beda", a)).toBe(false);
    expect(await verifyPassword("sama", "not-a-hash")).toBe(false);
  });
});

describe("first passwords", () => {
  it("fills in a pattern, and is random without one or when a value is missing", () => {
    expect(defaultPassword("{peran}+{kelompok}", { peran: "KI", kelompok: "Sydney 1" })).toBe("ki+sydney1");
    expect(defaultPassword(null, {})).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){2}$/);
    expect(defaultPassword("{nama}x", {})).toMatch(/-/);
    expect(randomPassword()).not.toBe(randomPassword());
  });
});

it("stores phone numbers in one form", () => {
  expect(normalizePhone("0400 000 001")).toBe("61400000001");
  expect(normalizePhone("021 000 0001", "64")).toBe("64210000001");
  expect(normalizePhone("+62 812-0000-0001")).toBe("6281200000001");
  expect(normalizePhone("0061 400 000 001")).toBe("61400000001");
  expect(normalizePhone("penerobos")).toBeNull();
});
