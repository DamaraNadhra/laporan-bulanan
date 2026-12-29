import { and, asc, desc, eq, gt, inArray, lte, sql } from "drizzle-orm";
import { tooLateToSend, writeCodeMessage } from "@/lib/auth/reset";
import { kelompok, messageOutbox, settings, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { printPageFor } from "@/lib/pdf";
import { getSettings } from "@/lib/settings";
import { SYDNEY } from "@/lib/time";
import { makePdf, type Print } from "./attachment";
import { AT_ONCE, goesAtOnce, hasPdf } from "./messages";
import { hasAppUrl, stillApplies, type OutboxRow } from "./notices";
import { nextSendTime } from "./schedule";
import { switchKey, switchOf } from "./switches";
import { NotSentError, type NotSentReason, type WhatsApp } from "./types";

/** A message that could not leave for this long, because WhatsApp was not connected, is given up. Admin can still send it again. */
export const GIVE_UP_AFTER_MS = 24 * 3_600_000;
/** Between two messages, also when two copies of the app are sending. */
const GAP_MS = 4_000;
/** Tries when the server certainly never got the message, or its PDF could not be made. */
const MAX_TRIES = 3;
/** Any number, as long as nothing else in this database uses it. */
const LOCK = 7_310_142;

/** Stored in `lastError`, shown through lib/whatsapp/log.ts. */
export type OutboxNote = "muted" | "not_wanted" | "not_connected" | "expired" | Exclude<NotSentReason, "locked"> | "no_answer";

export interface DispatchOptions {
  now?: () => Date;
  /** Waits between messages. Tests pass one that returns at once. */
  sleep?: (ms: number) => Promise<void>;
  gapMs?: number;
  /** Tests pass one that needs no browser. */
  print?: Print;
}

const set = (db: Db, id: number, values: Partial<OutboxRow>) => db.update(messageOutbox).set(values).where(eq(messageOutbox.id, id));

/** The number on the account now, which admin may have corrected since the message was made. Null when it has none any more. */
async function receiverOf(db: Db, row: OutboxRow) {
  if (row.toUserId === null) return { phone: row.toPhone, role: null };
  const [user] = await db.select({ phone: users.phone, role: users.role }).from(users).where(eq(users.id, row.toUserId));
  return user ?? { phone: null, role: null };
}

async function timeZoneOf(db: Db, row: OutboxRow) {
  if (row.toUserId === null) return SYDNEY;
  const [found] = await db
    .select({ timezone: kelompok.timezone })
    .from(users)
    .innerJoin(kelompok, eq(kelompok.id, users.kelompokId))
    .where(eq(users.id, row.toUserId));
  return found?.timezone ?? SYDNEY;
}

type Next = { do: "send"; row: OutboxRow } | { do: "again" } | { do: "wait" } | { do: "stop" };

/**
 * Decides about the oldest due message, or a code that is waiting, one copy of the app at a time. A message to be sent is marked `unknown` before this
 * returns, so whatever happens afterwards it is never picked up a second time.
 */
function takeNext(db: Db, connected: boolean, now: Date, gapMs: number): Promise<Next> {
  return db.transaction(async (tx): Promise<Next> => {
    await tx.execute(sql`select pg_advisory_xact_lock(${LOCK})`);
    const chosen = await getSettings(tx);
    const { whatsappSending, systemLocked } = chosen;
    const [row] = await tx
      .select()
      .from(messageOutbox)
      // Nobody can act on a report while the system is locked, so messages about one wait until it opens.
      .where(and(eq(messageOutbox.status, "pending"), lte(messageOutbox.sendAfter, now), systemLocked ? inArray(messageOutbox.kind, AT_ONCE) : undefined))
      .orderBy(desc(eq(messageOutbox.kind, "reset_code")), asc(messageOutbox.sendAfter), asc(messageOutbox.id))
      .limit(1);
    if (!row) return { do: "stop" };

    const { phone: toPhone, role } = await receiverOf(tx, row);
    if (toPhone === null || !(await stillApplies(tx, row, now))) {
      await set(tx, row.id, { status: "logged", lastError: "obsolete" satisfies OutboxNote });
      return { do: "again" };
    }
    const [on] = await tx.select({ since: settings.updatedAt }).from(settings).where(eq(settings.key, "whatsappSending"));
    if (!whatsappSending || !hasAppUrl() || !on || row.createdAt < on.since) {
      await set(tx, row.id, { status: "logged" });
      return { do: "again" };
    }
    // Turned off while it waited, for the morning or for a connection.
    const name = switchOf(row.kind, role);
    if (name && !chosen[switchKey(name)]) {
      await set(tx, row.id, { status: "logged", lastError: "muted" satisfies OutboxNote });
      return { do: "again" };
    }

    if (row.kind === "reset_code" && tooLateToSend(row.createdAt, now)) {
      await set(tx, row.id, { status: "failed", lastError: "expired" satisfies OutboxNote });
      return { do: "again" };
    }
    const allowed = goesAtOnce(row.kind) ? now : nextSendTime(now, await timeZoneOf(tx, row));
    if (now.getTime() - row.sendAfter.getTime() >= GIVE_UP_AFTER_MS) {
      await set(tx, row.id, { status: "failed", lastError: "not_connected" satisfies OutboxNote });
      return { do: "again" };
    }
    if (allowed > now) {
      await set(tx, row.id, { sendAfter: allowed });
      return { do: "again" };
    }
    if (!connected) return { do: "stop" };

    const [recent] = await tx
      .select({ id: messageOutbox.id })
      .from(messageOutbox)
      .where(gt(messageOutbox.attemptedAt, new Date(now.getTime() - gapMs)))
      .limit(1);
    // Someone is waiting for a code. How many can go out is limited in lib/auth/reset.ts.
    if (recent && row.kind !== "reset_code") return { do: "wait" };

    await set(tx, row.id, { status: "unknown", toPhone, attempts: row.attempts + 1, attemptedAt: now, lastError: null });
    return { do: "send", row: { ...row, toPhone, attempts: row.attempts + 1 } };
  });
}

/** Sends what is due, or only logs it while the switch is off. Safe to run in several copies of the app at once. */
export async function dispatch(db: Db, whatsapp: WhatsApp, options: DispatchOptions = {}) {
  const { now = () => new Date(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), gapMs = GAP_MS, print = printPageFor } = options;
  const [due] = await db
    .select({ id: messageOutbox.id })
    .from(messageOutbox)
    .where(and(eq(messageOutbox.status, "pending"), lte(messageOutbox.sendAfter, now())))
    .limit(1);
  if (!due) return;
  const { whatsappSending } = await getSettings(db);
  const connected = whatsappSending && (await whatsapp.connection()).state === "working";

  for (;;) {
    const next = await takeNext(db, connected, now(), gapMs);
    if (next.do === "stop") return;
    if (next.do === "wait") await sleep(gapMs / 2);
    if (next.do === "send") await send(db, whatsapp, next.row, now, print);
  }
}

/** A code is made right before it goes out, and is nowhere but in this text. */
async function textOf(db: Db, row: OutboxRow, now: Date) {
  if (row.kind !== "reset_code") return row.body;
  const text = await writeCodeMessage(db, row, now);
  if (text === null) throw new NotSentError("obsolete", "The code is not wanted any more");
  return text;
}

async function send(db: Db, whatsapp: WhatsApp, row: OutboxRow, now: () => Date, print: Print) {
  // The WhatsApp server can repeat the message in its error.
  const reason = (error: unknown) => (row.kind === "reset_code" ? "(hidden)" : String(error));
  try {
    const { id } = hasPdf(row.kind)
      ? await whatsapp.sendFile(row.toPhone, row.body, () => makePdf(db, row, print))
      : await whatsapp.sendText(row.toPhone, await textOf(db, row, now()));
    await set(db, row.id, { status: "sent", sentAt: now(), providerMessageId: id });
  } catch (error) {
    if (!(error instanceof NotSentError)) {
      console.error(`WhatsApp message ${row.id}: no clear answer, it stays unknown.`, reason(error));
      await set(db, row.id, { lastError: "no_answer" satisfies OutboxNote });
      return;
    }
    if (error.reason === "obsolete") {
      await set(db, row.id, { status: "logged", lastError: "obsolete" satisfies OutboxNote });
      return;
    }
    if (error.reason === "locked") {
      await set(db, row.id, { status: "pending", attempts: row.attempts - 1 });
      return;
    }
    console.error(`WhatsApp message ${row.id} was not sent (${error.reason}):`, reason(error));
    const again = (error.reason === "unreachable" || error.reason === "no_pdf") && row.attempts < MAX_TRIES;
    await set(db, row.id, {
      status: again ? "pending" : "failed",
      lastError: error.reason satisfies OutboxNote,
      ...(again && { sendAfter: new Date(now().getTime() + row.attempts * 60_000) }),
    });
  }
}
