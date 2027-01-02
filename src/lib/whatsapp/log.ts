import { both, indonesian, translate, type Translate } from "@/lib/language";
import { and, asc, count, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { desa, kelompok, messageOutbox, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { roleLabel } from "@/lib/labels";
import { assertAllowed, canManageWhatsApp, DECIDING_ROLES, type Viewer } from "@/lib/permissions";
import { normalizePhone } from "@/lib/phone";
import { getSettings } from "@/lib/settings";
import { SYDNEY } from "@/lib/time";
import type { OutboxNote } from "./dispatch";
import { messages, type NoticeKind } from "./messages";
import { stillApplies, type OutboxRow } from "./notices";
import { switchKey, switchOf } from "./switches";

/** What happened to a message, as admin sees it. */
export type MessageState = "waiting" | "sending" | "sent" | "failed" | "unknown" | "logged" | "obsolete" | "resent";

/** A message being handed over is stored as `unknown` too. After this long it really is. */
const SENDING_MS = 2 * 60_000;

export interface LoggedMessage {
  id: number;
  kind: NoticeKind;
  /** `KI Sydney 1`, or null for a test message. */
  to: string | null;
  phone: string;
  body: string;
  state: MessageState;
  note: OutboxNote | null;
  /** When it went out, or is meant to. */
  at: Date;
  timezone: string;
  attempts: number;
}

export const FILTERS = {
  all: null,
  waiting: ["pending"],
  sent: ["sent"],
  problems: ["failed", "unknown"],
  logged: ["logged"],
} as const satisfies Record<string, readonly OutboxRow["status"][] | null>;
export type LogFilter = keyof typeof FILTERS;

const PAGE = 30;
const againKey = (id: number) => `again-${id}`;

export function stateOf(row: OutboxRow, resent: boolean, now: Date): MessageState {
  if (resent) return "resent";
  if (row.status === "pending") return "waiting";
  if (row.status === "logged") return row.lastError === "obsolete" ? "obsolete" : "logged";
  if (row.status === "unknown") {
    return row.lastError === null && row.attemptedAt && now.getTime() - row.attemptedAt.getTime() < SENDING_MS ? "sending" : "unknown";
  }
  return row.status;
}

/** Newest first, `before` an id for the next page. */
export async function listMessages(
  db: Db,
  viewer: Viewer,
  { filter = "all", before }: { filter?: LogFilter; before?: number } = {},
  now = new Date(),
  t: Translate = indonesian,
): Promise<{ messages: LoggedMessage[]; next: number | null }> {
  assertAllowed(canManageWhatsApp(viewer));
  const statuses = FILTERS[filter];
  const rows = await db
    .select({ row: messageOutbox, user: { level: users.level, role: users.role, phone: users.phone }, kelompok: { name: kelompok.name, timezone: kelompok.timezone }, desa: { name: desa.name } })
    .from(messageOutbox)
    .leftJoin(users, eq(users.id, messageOutbox.toUserId))
    .leftJoin(kelompok, eq(kelompok.id, users.kelompokId))
    .leftJoin(desa, eq(desa.id, users.desaId))
    .where(and(statuses ? inArray(messageOutbox.status, [...statuses]) : undefined, before ? lt(messageOutbox.id, before) : undefined))
    .orderBy(desc(messageOutbox.id))
    .limit(PAGE + 1);
  const page = rows.slice(0, PAGE);
  const again = await db
    .select({ key: messageOutbox.key })
    .from(messageOutbox)
    .where(or(...page.map(({ row }) => sql`${messageOutbox.key} like ${`%:${againKey(row.id)}`}`), sql`false`));
  return {
    next: rows.length > PAGE ? (page.at(-1)?.row.id ?? null) : null,
    messages: page.map(({ row, user, kelompok: k, desa: d }) => ({
      id: row.id,
      kind: row.kind as NoticeKind,
      to: user ? roleLabel(user, k?.name ?? d?.name, t) : null,
      phone: (row.status === "pending" && user?.phone) || row.toPhone,
      body: row.body,
      state: stateOf(row, again.some((a) => a.key.endsWith(`:${againKey(row.id)}`)), now),
      note: row.lastError as OutboxNote | null,
      at: row.sentAt ?? row.attemptedAt ?? row.sendAfter,
      timezone: k?.timezone ?? SYDNEY,
      attempts: row.attempts,
    })),
  };
}

export async function countMessages(db: Db, viewer: Viewer): Promise<Record<LogFilter, number>> {
  assertAllowed(canManageWhatsApp(viewer));
  const rows = await db.select({ status: messageOutbox.status, total: count() }).from(messageOutbox).groupBy(messageOutbox.status);
  const sum = (statuses: readonly OutboxRow["status"][] | null) =>
    rows.filter((r) => !statuses || statuses.includes(r.status)).reduce((total, r) => total + r.total, 0);
  return Object.fromEntries(Object.entries(FILTERS).map(([name, statuses]) => [name, sum(statuses)])) as Record<LogFilter, number>;
}

/** Penerobos, KI and Wakil KI who get no messages, because their account has no number. */
export async function listWithoutPhone(db: Db, viewer: Viewer, t: Translate = indonesian): Promise<{ id: number; label: string }[]> {
  assertAllowed(canManageWhatsApp(viewer));
  const rows = await db
    .select({ id: users.id, level: users.level, role: users.role, kelompok: kelompok.name })
    .from(users)
    .innerJoin(kelompok, eq(kelompok.id, users.kelompokId))
    .where(and(eq(users.active, true), eq(kelompok.active, true), inArray(users.role, ["penerobos", ...DECIDING_ROLES]), isNull(users.phone)))
    .orderBy(asc(kelompok.sortOrder), asc(users.id));
  return rows.map((r) => ({ id: r.id, label: roleLabel(r, r.kelompok, t) }));
}

/** Queues a test message, in the language of whoever has this number. `requestId` comes with the form, so pressing twice is one message. */
export async function queueTest(db: Db, viewer: Viewer, input: { phone: string; requestId: string }, now = new Date()) {
  assertAllowed(canManageWhatsApp(viewer));
  const phone = normalizePhone(input.phone);
  if (!phone) throw new RuleError("phone", both("Nomor ini belum benar. Tulis dengan kode negara, misalnya +61 400 000 000.", "This number is not right yet. Write it with the country code, such as +61 400 000 000."));
  if (!/^[\w-]{8,64}$/.test(input.requestId)) throw new RuleError("request", both("Muat ulang halaman, lalu coba lagi.", "Reload the page, then try again."));
  const key = `test:${input.requestId}`;
  const [person] = await db.select({ language: users.language }).from(users).where(and(eq(users.phone, phone), eq(users.active, true))).orderBy(asc(users.id)).limit(1);
  await db
    .insert(messageOutbox)
    .values({ key, kind: "test", toPhone: phone, body: messages(translate(person?.language)).test(), sendAfter: now, createdAt: now })
    .onConflictDoNothing({ target: messageOutbox.key });
  return key;
}

/** Where a test message ended up, for the answer on screen. */
export async function messageState(db: Db, viewer: Viewer, key: string, now = new Date()) {
  assertAllowed(canManageWhatsApp(viewer));
  const [row] = await db.select().from(messageOutbox).where(eq(messageOutbox.key, key));
  return row ? { state: stateOf(row, false, now), note: row.lastError as OutboxNote | null } : null;
}

/** A code belongs to the browser that asked for it, so only that person can ask for another. */
export const canSendAgain = (kind: string) => kind !== "reset_code";

/**
 * Sends a failed message again, or one without a clear answer after admin has looked in WhatsApp. It becomes a new line in
 * the log, and only one: pressing twice, or two admins at once, still sends it once.
 */
export async function sendAgain(db: Db, viewer: Viewer, id: number, now = new Date()) {
  assertAllowed(canManageWhatsApp(viewer));
  const [row] = await db.select().from(messageOutbox).where(eq(messageOutbox.id, id));
  if (!row) throw new NotFoundError(both("Pesan tidak ditemukan.", "Message not found."));
  if (!canSendAgain(row.kind)) throw new RuleError("code", both("Kode tidak bisa dikirim lagi dari sini. Orangnya meminta kode baru di halaman masuk.", "A code cannot be sent again from here. The person asks for a new one on the login page."));
  const state = stateOf(row, false, now);
  if (state !== "failed" && state !== "unknown") throw new RuleError("state", both("Hanya pesan yang gagal atau tidak pasti yang bisa dikirim lagi.", "Only a message that failed or is not certain can be sent again."));
  const chosen = await getSettings(db);
  if (!chosen.whatsappSending) throw new RuleError("off", both("Notifikasi sedang mati. Nyalakan dulu, lalu kirim lagi.", "Notifications are off. Turn them on first, then send again."));
  const [user] = row.toUserId ? await db.select({ phone: users.phone, role: users.role }).from(users).where(eq(users.id, row.toUserId)) : [];
  const name = switchOf(row.kind, user?.role ?? null);
  if (name && !chosen[switchKey(name)]) throw new RuleError("muted", both("Jenis pesan ini sedang dimatikan. Nyalakan dulu di Notifikasi, lalu kirim lagi.", "This kind of message is off. Turn it on under Notifications first, then send again."));
  if (!(await stillApplies(db, row, now))) throw new RuleError("obsolete", both("Pesan ini sudah tidak berlaku, karena laporannya sudah berubah sejak itu.", "This message no longer applies, because the report has changed since then."));
  const added = await db
    .insert(messageOutbox)
    .values({
      key: `${row.key}:${againKey(row.id)}`,
      kind: row.kind,
      toUserId: row.toUserId,
      // A number corrected in the meantime is usually why it is sent again.
      toPhone: user?.phone ?? row.toPhone,
      body: row.body,
      reportId: row.reportId,
      periodId: row.periodId,
      sendAfter: now,
      createdAt: now,
    })
    .onConflictDoNothing({ target: messageOutbox.key })
    .returning({ id: messageOutbox.id });
  if (!added.length) throw new RuleError("again", both("Pesan ini sudah dikirim ulang.", "This message has already been sent again."));
}
