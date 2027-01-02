import { randomBytes, randomInt } from "node:crypto";
import { and, asc, eq, gt, isNotNull, isNull, lt, ne, notExists, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { desa, kelompok, messageOutbox, passwordResets, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { RuleError } from "@/lib/errors";
import { both, translate, type Translate } from "@/lib/language";
import { roleLabel } from "@/lib/labels";
import { canResetByCode } from "@/lib/permissions";
import { looksLikePhone, phoneCandidates } from "@/lib/phone";
import { asRead, HIDDEN_CODE, messages } from "@/lib/whatsapp/messages";
import { checkNewPassword } from "./account";
import { clearFailures, disguised, matchesLogin, readLogin } from "./login";
import { hashPassword, verifyPassword } from "./password";
import { createSession, deleteUserSessions, hashToken } from "./session";

/**
 * A new password with a code by WhatsApp. Whoever asks gets the same answer after the same work, whatever they typed: who
 * it belongs to is only looked up by `sendCode`, after that answer has gone out. Until the right code is typed, nothing on
 * screen may depend on whether there is an account.
 */
export const RESET_LIMITS = {
  /** From asking until the code stops working. Once it was right, the new password has to follow within the same time. */
  minutes: 10,
  /** Wrong tries for one code. */
  tries: 5,
} as const;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const LIFE_MS = RESET_LIMITS.minutes * MINUTE;

/** At most `times` within `within`. */
interface Limit {
  times: number;
  within: number;
}

/** For what was typed. People see these, as a countdown or a refusal. */
export const PER_LOGIN: Limit[] = [{ times: 1, within: MINUTE }, { times: 3, within: HOUR }, { times: 6, within: DAY }];
/** For one address. People on a shared Wi-Fi count together. */
export const PER_ADDRESS: Limit[] = [{ times: 10, within: HOUR }, { times: 30, within: DAY }];
/**
 * For one WhatsApp number, however it was asked for: by user ID, by phone number, or for another account with the same number.
 * This one and the next are kept in silence, because a refusal would tell that the account exists.
 */
export const PER_NUMBER: Limit[] = [{ times: 3, within: HOUR }, { times: 6, within: DAY }];
/** Codes of the whole app, so WhatsApp has no reason to ban the number they come from. */
export const PER_APP: Limit[] = [{ times: 20, within: HOUR }, { times: 60, within: DAY }];

/** When there is room again under every limit, from the times of what came before. Null when there is room at `now`. */
export function roomAgainAt(earlier: Date[], limits: Limit[], now: Date): Date | null {
  const newestFirst = earlier.map((d) => d.getTime()).sort((a, b) => b - a);
  const until = Math.max(0, ...limits.map(({ times, within }) => (newestFirst[times - 1] ?? -Infinity) + within));
  return until > now.getTime() ? new Date(until) : null;
}

/** Any numbers, as long as nothing else in this database uses them. Two, so asking never waits for a code being prepared. */
const LOCK = { ask: 7_310_143, send: 7_310_144 };
const lock = (tx: Db, id: number) => tx.execute(sql`select pg_advisory_xact_lock(${id})`);

const newToken = () => randomBytes(32).toString("base64url");
const lastDay = (now: Date) => gt(passwordResets.createdAt, new Date(now.getTime() - DAY));
const times = (rows: { at: Date }[]) => rows.map((r) => r.at);

export type AskResult =
  /** `token` goes into a cookie of the browser that asked. Pass `id` to `sendCode`, after answering. */
  | { ok: true; id: number; token: string }
  | { ok: false; because: "login" | "address"; until: Date };

/** Takes note that someone asked. Says nothing about, and does not look up, whose login it is. */
export async function askForCode(db: Db, input: { login: string; ip: string }, now = new Date()): Promise<AskResult> {
  const typed = readLogin(input.login);
  // The same number counts together however it is written.
  const login = disguised((looksLikePhone(typed) && phoneCandidates(typed).sort().join()) || typed);
  const token = newToken();
  return db.transaction(async (tx) => {
    await lock(tx, LOCK.ask);
    await tx.delete(passwordResets).where(lt(passwordResets.createdAt, new Date(now.getTime() - DAY)));
    const fromAddress = await tx.select({ at: passwordResets.createdAt }).from(passwordResets).where(eq(passwordResets.ip, input.ip));
    const forAddress = roomAgainAt(times(fromAddress), PER_ADDRESS, now);
    if (forAddress) return { ok: false, because: "address", until: forAddress };
    const forLogin = await nextAsk(tx, login, now);
    if (forLogin) return { ok: false, because: "login", until: forLogin };
    const [row] = await tx
      .insert(passwordResets)
      .values({ tokenHash: hashToken(token), login, ip: input.ip, createdAt: now })
      .returning({ id: passwordResets.id });
    if (!row) throw new Error("Could not take note of the question");
    return { ok: true, id: row.id, token };
  });
}

/** When the same login may be asked for again. `login` as stored. */
async function nextAsk(db: Db, login: string, now: Date) {
  const rows = await db
    .select({ at: passwordResets.createdAt })
    .from(passwordResets)
    .where(and(eq(passwordResets.login, login), lastDay(now)));
  return roomAgainAt(times(rows), PER_LOGIN, now);
}

/**
 * Queues the message for what was asked, when there is an account it may go to. Run it after the answer has gone out.
 * True when there is something to send.
 */
export async function sendCode(db: Db, id: number, login: string, now = new Date()): Promise<boolean> {
  const queued = await db.transaction(async (tx) => {
    await lock(tx, LOCK.send);
    const typed = readLogin(login);
    const accounts = (
      await tx
        .select({ id: users.id, level: users.level, active: users.active, blockedAt: users.blockedAt, phone: users.phone, language: users.language })
        .from(users)
        .where(matchesLogin(typed))
        .orderBy(asc(users.id))
    ).filter(canResetByCode);
    const [first] = accounts;
    // A number typed without its country can fit two people. Neither gets a code then; their user ID still works.
    if (!first?.phone || accounts.some((a) => a.phone !== first.phone)) return false;
    const { phone } = first;

    const others = await tx
      .select({ at: passwordResets.createdAt, phone: passwordResets.phone })
      .from(passwordResets)
      .where(and(isNotNull(passwordResets.phone), ne(passwordResets.id, id), lastDay(now)));
    const full = roomAgainAt(times(others), PER_APP, now) ? "app" : roomAgainAt(times(others.filter((o) => o.phone === phone)), PER_NUMBER, now) ? "number" : null;
    if (full) {
      console.warn(`A code for a new password was not sent: the limit per ${full} is reached.`);
      return false;
    }

    // The new code cancels the one before it. A person who already typed theirs can go on.
    await tx.update(passwordResets).set({ codeHash: null }).where(eq(passwordResets.phone, phone));
    await tx
      .update(passwordResets)
      .set({ phone, userId: looksLikePhone(typed) ? null : first.id })
      .where(eq(passwordResets.id, id));
    await tx.insert(messageOutbox).values({
      key: `reset_code:reset-${id}`,
      kind: "reset_code",
      toUserId: first.id,
      toPhone: phone,
      body: messages(translate(first.language)).reset_code(HIDDEN_CODE, RESET_LIMITS.minutes),
      sendAfter: now,
      createdAt: now,
    });
    return true;
  });
  // The work a real code takes, so the next answer is not slower only after a login that exists.
  if (!queued) await hashPassword(HIDDEN_CODE);
  return queued;
}

const minutesLeft = (askedAt: Date, now: Date) => Math.round((askedAt.getTime() + LIFE_MS - now.getTime()) / MINUTE);

/** Too late to send a code asked for at `askedAt`: it would stop working before anyone could type it. */
export const tooLateToSend = (askedAt: Date, now: Date) => minutesLeft(askedAt, now) < 1;

/**
 * The text of a queued code message, in the language it was queued in, with a code made just now. The code exists only in
 * what this returns: the database has its hash. Null when it may not go out any more, because a newer one was asked for or the number has changed.
 */
export async function writeCodeMessage(db: Db, row: { key: string; toPhone: string; body: string }, now: Date): Promise<string | null> {
  const id = Number(/^reset_code:reset-(\d+)$/.exec(row.key)?.[1]);
  if (!id) return null;
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const newer = alias(passwordResets, "newer");
  const [reset] = await db
    .update(passwordResets)
    .set({ codeHash: await hashPassword(code) })
    .where(
      and(
        eq(passwordResets.id, id),
        eq(passwordResets.phone, row.toPhone),
        isNull(passwordResets.verifiedAt),
        notExists(db.select({ id: newer.id }).from(newer).where(and(eq(newer.phone, row.toPhone), gt(newer.id, id)))),
      ),
    )
    .returning({ createdAt: passwordResets.createdAt });
  if (!reset || tooLateToSend(reset.createdAt, now)) return null;
  return messages(translate(asRead(row.body).lang)).reset_code(`*${code}*`, minutesLeft(reset.createdAt, now));
}

type Reset = typeof passwordResets.$inferSelect;

async function findReset(db: Db, token: string | undefined): Promise<Reset | null> {
  if (!token) return null;
  const [row] = await db
    .select()
    .from(passwordResets)
    .where(and(eq(passwordResets.tokenHash, hashToken(token)), isNull(passwordResets.usedAt)));
  return row ?? null;
}

const isOver = (since: Date, now: Date) => now.getTime() >= since.getTime() + LIFE_MS;

/** Whose password can be changed now that the code was right. */
async function accountsOf(db: Db, reset: Reset, t?: Translate) {
  if (!reset.phone) return [];
  const rows = await db
    .select({ user: users, kelompok: kelompok.name, desa: desa.name })
    .from(users)
    .leftJoin(kelompok, eq(kelompok.id, users.kelompokId))
    .leftJoin(desa, eq(desa.id, users.desaId))
    .where(and(eq(users.phone, reset.phone), reset.userId === null ? undefined : eq(users.id, reset.userId)))
    .orderBy(asc(users.id));
  return rows
    .filter(({ user }) => canResetByCode(user))
    .map(({ user, ...place }) => ({ id: user.id, username: user.username, role: roleLabel(user, place.kelompok ?? place.desa, t) }));
}

export type ResetStep =
  /** The same for a login that does not exist. `state` is `open` while a code can still be typed. */
  | { step: "code"; state: "open" | "over" | "used_up"; askedAt: Date; askAgainAt: Date | null }
  | { step: "password"; accounts: { id: number; username: string; role: string }[] };

/** Where the browser with this cookie is. Null when it has to ask first. */
export async function getResetStep(db: Db, token: string | undefined, now = new Date(), t?: Translate): Promise<ResetStep | null> {
  const reset = await findReset(db, token);
  if (!reset) return null;
  if (reset.verifiedAt) return isOver(reset.verifiedAt, now) ? null : { step: "password", accounts: await accountsOf(db, reset, t) };
  const state = isOver(reset.createdAt, now) ? "over" : reset.tries >= RESET_LIMITS.tries ? "used_up" : "open";
  return { step: "code", state, askedAt: reset.createdAt, askAgainAt: await nextAsk(db, reset.login, now) };
}

let dummyHash: Promise<string> | undefined;

export type CodeResult =
  /** A new `token` for the cookie. The one from before the code stops working. */
  | { ok: true; token: string }
  | { ok: false; error: "wrong"; left: number }
  | { ok: false; error: "over" | "used_up" };

/** Checks what was typed. `code` is six digits. */
export async function checkCode(db: Db, token: string | undefined, code: string, now = new Date()): Promise<CodeResult> {
  const reset = await findReset(db, token);
  if (!reset || reset.verifiedAt || isOver(reset.createdAt, now)) return { ok: false, error: "over" };
  // Count this try before checking it, so tries at the same time cannot slip past the limit.
  const [counted] = await db
    .update(passwordResets)
    .set({ tries: sql`${passwordResets.tries} + 1` })
    .where(and(eq(passwordResets.id, reset.id), isNull(passwordResets.verifiedAt), lt(passwordResets.tries, RESET_LIMITS.tries)))
    .returning({ codeHash: passwordResets.codeHash, tries: passwordResets.tries });
  if (!counted) return { ok: false, error: "used_up" };

  // Without a code, because there is no account or it was replaced, the check takes as long and fails.
  dummyHash ??= hashPassword(newToken());
  const correct = await verifyPassword(code, counted.codeHash ?? (await dummyHash));
  if (counted.codeHash && correct) {
    const next = newToken();
    const used = await db
      .update(passwordResets)
      .set({ verifiedAt: now, codeHash: null, tokenHash: hashToken(next) })
      .where(and(eq(passwordResets.id, reset.id), eq(passwordResets.codeHash, counted.codeHash), isNull(passwordResets.verifiedAt)))
      .returning({ id: passwordResets.id });
    if (used.length) return { ok: true, token: next };
  }
  const left = RESET_LIMITS.tries - counted.tries;
  return left > 0 ? { ok: false, error: "wrong", left } : { ok: false, error: "used_up" };
}

/** Saves the new password, signs the account out everywhere, tells its owner, and signs this browser in. */
export async function finishReset(
  db: Db,
  input: { token: string | undefined; userId: number | null; password: string; userAgent: string | null },
  now = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const reset = await findReset(db, input.token);
  if (!reset?.verifiedAt || isOver(reset.verifiedAt, now)) throw new RuleError("over", both("Waktunya sudah habis. Minta kode baru.", "The time is up. Ask for a new code."));
  const gone = () => new RuleError("no_account", both("Akun ini sekarang tidak bisa diatur ulang di sini. Hubungi admin.", "This account cannot be reset here now. Contact admin."));
  const accounts = await accountsOf(db, reset);
  if (!accounts.length) throw gone();
  const account = accounts.length === 1 ? accounts[0] : accounts.find((a) => a.id === input.userId);
  if (!account) throw new RuleError("choose", both("Pilih akunnya dulu.", "Choose the account first."));
  checkNewPassword(input.password, account.username);
  const passwordHash = await hashPassword(input.password);

  return db.transaction(async (tx) => {
    const [mine] = await tx
      .update(passwordResets)
      .set({ usedAt: now })
      .where(and(eq(passwordResets.id, reset.id), isNull(passwordResets.usedAt)))
      .returning({ phone: passwordResets.phone });
    if (!mine?.phone) throw gone();
    const [user] = await tx.select().from(users).where(eq(users.id, account.id)).for("update");
    // Admin may have blocked the account or changed its number while the password was being typed.
    if (!user || !canResetByCode(user) || user.phone !== mine.phone) throw gone();
    await tx
      .update(users)
      .set({ passwordHash, mustChangePassword: false, passwordChangedAt: now, updatedAt: now })
      .where(eq(users.id, user.id));
    await deleteUserSessions(tx, user.id);
    await clearFailures(tx, user.username);
    await tx.insert(messageOutbox).values({
      key: `password_changed:reset-${reset.id}`,
      kind: "password_changed",
      toUserId: user.id,
      toPhone: mine.phone,
      body: messages(translate(user.language)).password_changed(user.username, now),
      sendAfter: now,
      createdAt: now,
    });
    return createSession(tx, user.id, input.userAgent, now);
  });
}
