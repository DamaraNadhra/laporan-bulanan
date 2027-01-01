import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { roomAgainAt } from "@/lib/auth/reset";
import { botQuestions } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { anonymous } from "@/lib/whatsapp/hook";
import type { Incoming } from "./incoming";

/** What became of a question. `started` stays when the app stopped halfway. */
export type Outcome = "started" | "answered" | "pdf" | "declined" | "stranger" | "locked" | "too_many" | "ai_failed" | "pdf_failed" | "not_sent" | "failed";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Each question costs a fraction of a cent, and each answer is a message from a number WhatsApp can block. */
export const PER_PERSON = [{ times: 15, within: HOUR }, { times: 40, within: DAY }];
/** All accounts together. Numbers without an account do not count here, or a few of them could silence the bot for everyone. */
export const PER_APP = [{ times: 100, within: HOUR }, { times: 300, within: DAY }];
/** Making one takes the small server many seconds. */
export const PDFS_PER_PERSON = [{ times: 8, within: HOUR }];
/** How often someone without an account hears so, and how often someone hears that the bot is out of order. */
const STRANGER_ANSWERS = [{ times: 2, within: DAY }];
/** To all of them together. After that they get no answer, and nobody else notices. */
export const STRANGERS_PER_APP = [{ times: 20, within: DAY }];
const APOLOGIES = { times: 1, within: 10 * 60_000 };
const KEPT_MS = 90 * DAY;

/** Any number, as long as nothing else in this database uses it. */
const LOCK = 7_310_145;

export interface Taken {
  id: number;
  senderHash: string;
  /** `say`: over the limit, and not told yet. `silent`: told already, or the whole app is over it. */
  limit: "ok" | "say" | "silent";
}

/** Writes the message down as taken up. Null when it was before, also by another copy of the app. */
export async function take(db: Db, message: Incoming, now: Date): Promise<Taken | null> {
  const senderHash = anonymous(message.sender);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${LOCK})`);
    await tx.delete(botQuestions).where(lt(botQuestions.createdAt, new Date(now.getTime() - KEPT_MS)));
    const earlier = await tx
      .select({ sender: botQuestions.senderHash, userId: botQuestions.userId, outcome: botQuestions.outcome, at: botQuestions.createdAt })
      .from(botQuestions)
      .where(gt(botQuestions.createdAt, new Date(now.getTime() - DAY)))
      .orderBy(desc(botQuestions.id));
    // Those that were refused do not count, or someone who keeps asking would never get room again.
    const taken = earlier.filter((q) => q.outcome !== "too_many");
    const times = (rows: typeof earlier) => rows.map((q) => q.at);
    const own = earlier.filter((q) => q.sender === senderHash);
    // One that is still being looked at may be from an account.
    const ofAccounts = taken.filter((q) => q.userId !== null || q.outcome === "started");
    const appFull = roomAgainAt(times(ofAccounts), PER_APP, now) !== null;
    const full = appFull || roomAgainAt(times(taken.filter((q) => q.sender === senderHash)), PER_PERSON, now) !== null;
    const limit = !full ? "ok" : appFull || own[0]?.outcome === "too_many" ? "silent" : "say";
    const [row] = await tx
      .insert(botQuestions)
      .values({ messageHash: anonymous(message.id), senderHash, inGroup: message.inGroup, outcome: full ? "too_many" : "started", createdAt: now })
      .onConflictDoNothing({ target: botQuestions.messageHash })
      .returning({ id: botQuestions.id });
    return row ? { id: row.id, senderHash, limit } : null;
  });
}

export const settle = (db: Db, id: number, values: Partial<Pick<typeof botQuestions.$inferInsert, "userId" | "request" | "outcome">>) =>
  db.update(botQuestions).set(values).where(eq(botQuestions.id, id));

/** `senderHash` is left out for everyone together. */
async function mayAgain(db: Db, { senderHash }: Partial<Taken>, outcome: Outcome, limits: { times: number; within: number }[], now: Date) {
  const rows = await db
    .select({ at: botQuestions.createdAt })
    .from(botQuestions)
    .where(and(senderHash ? eq(botQuestions.senderHash, senderHash) : undefined, eq(botQuestions.outcome, outcome), gt(botQuestions.createdAt, new Date(now.getTime() - DAY))));
  return roomAgainAt(rows.map((r) => r.at), limits, now) === null;
}

export const mayTellStranger = async (db: Db, taken: Taken, now: Date) =>
  (await mayAgain(db, taken, "stranger", STRANGER_ANSWERS, now)) && (await mayAgain(db, {}, "stranger", STRANGERS_PER_APP, now));
export const mayApologise = (db: Db, taken: Taken, now: Date) => mayAgain(db, taken, "ai_failed", [APOLOGIES], now);
export const mayGetPdf = (db: Db, taken: Taken, now: Date) => mayAgain(db, taken, "pdf", PDFS_PER_PERSON, now);
