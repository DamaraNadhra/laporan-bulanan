import { and, eq } from "drizzle-orm";
import { readAccount } from "@/lib/auth/session";
import { readCurrentPeriod } from "@/lib/data/periods";
import { lastEvent, listApproved, listAskable, listProgress } from "@/lib/data/statuses";
import { users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { translate } from "@/lib/language";
import { canViewKelompok, type Viewer } from "@/lib/permissions";
import { MAX_MONTHS, monthCount, monthsOf, rangeKey, type MonthRange } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { addMonths, compareMonths, currentMonth, parseMonthKey, type Month } from "@/lib/time";
import { makePdf, type PdfOrder, type Print } from "@/lib/whatsapp/attachment";
import { appUrl } from "@/lib/whatsapp/notices";
import { NotSentError, type OutgoingFile, type WhatsApp } from "@/lib/whatsapp/types";
import type { Incoming } from "./incoming";
import { mayApologise, mayGetPdf, mayTellStranger, settle, take, type Outcome, type Taken } from "./log";
import { monthsMeant } from "./months";
import { smallTalk } from "./smalltalk";
import { STRANGER, texts } from "./texts";
import type { RequestKind, Understand, Understood } from "./understand";

/** After time without the app or WhatsApp, old questions come in all at once. Nobody waits for those any more. */
export const TOO_OLD_MS = 5 * 60_000;
/** All kelompok over more months than this would be a very long message. */
const MONTHS_OF_ALL = 3;
const MONTHS_OF_ONE = 12;

export interface BotTools {
  whatsapp: WhatsApp;
  understand: Understand;
  print: Print;
  now?: () => Date;
  /** Tests pass one that returns at once. */
  sleep?: (ms: number) => Promise<void>;
}

interface Answer {
  text: string;
  file?: OutgoingFile;
  outcome: Outcome;
  request?: RequestKind;
}

const home = () => appUrl() + routes.home;
/** What the bot says to this person, in their own language, in a group too. */
const repliesTo = (viewer: Viewer) => texts(translate(viewer.language));

/** Takes up one message: nothing when it is not for the bot, otherwise at most one answer, in the chat it came from. */
export async function answerMessage(db: Db, message: Incoming, tools: BotTools) {
  const { whatsapp, now = () => new Date() } = tools;
  const chosen = await getSettings(db);
  const on = chosen.botOn && (message.inGroup ? chosen.botGroups.includes(message.chatId) : chosen.botPrivate);
  if (!on || !message.forBot || now().getTime() - message.at.getTime() > TOO_OLD_MS) return;
  const small = message.text ? smallTalk(message.text) : "greeting";
  if (small === "quiet") return;
  const taken = await take(db, message, now());
  if (!taken) return;
  try {
    const answer = await decide(db, message, taken, { locked: chosen.systemLocked, greeting: small === "greeting" }, tools);
    if (answer) await send(whatsapp, message, answer, tools);
    if (answer) await settle(db, taken.id, { outcome: answer.outcome, request: answer.request });
  } catch (error) {
    await settle(db, taken.id, { outcome: error instanceof NotSentError ? "not_sent" : "failed" });
    console.error(`Bot: question ${taken.id} has no answer.`, withoutNames(error));
  }
}

/** An error of the database has the values it was asked with in it, such as a number. */
export const withoutNames = (error: unknown) => String(error).split("\nparams:")[0];

/** Like a person: reads, types for a moment, and only then sends. WAHA advises it against blocking. */
async function send(whatsapp: WhatsApp, { chatId }: Incoming, { text, file }: Answer, { sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }: BotTools) {
  await quietly(whatsapp.typing(chatId, true));
  await sleep(Math.min(700 + text.length * 8, 3_000) + Math.random() * 1_000);
  await quietly(whatsapp.typing(chatId, false));
  await whatsapp.reply(chatId, text, file);
}

/** For what only looks better. An answer does not fail over it. */
const quietly = (work: Promise<void>) => work.catch(() => {});

async function decide(db: Db, message: Incoming, taken: Taken, { locked, greeting }: { locked: boolean; greeting: boolean }, tools: BotTools): Promise<Answer | null> {
  const { whatsapp, understand, now = () => new Date() } = tools;
  const viewer = taken.limit === "silent" ? null : await whoAsks(db, whatsapp, message);
  if (taken.limit === "silent") return null;
  if (!viewer) {
    const say = taken.limit === "ok" && (await mayTellStranger(db, taken, now()));
    if (!say) await settle(db, taken.id, { outcome: "declined" });
    return say ? { text: STRANGER, outcome: "stranger" } : null;
  }
  const reply = repliesTo(viewer);
  await settle(db, taken.id, { userId: viewer.id });
  await quietly(whatsapp.seen(message.chatId, { id: message.id, sender: message.inGroup ? message.sender : null }));
  if (taken.limit === "say") return { text: reply.tooMany(), outcome: "too_many" };
  if (locked) return { text: reply.locked(), outcome: "locked" };
  if (greeting) return { text: reply.help(), outcome: "answered", request: "other" };

  await quietly(whatsapp.typing(message.chatId, true));
  const askable = await listAskable(db, viewer);
  let asked: Understood;
  try {
    asked = await understand(message.text, { kelompok: askable, now: now() });
  } catch (error) {
    console.error(`Bot: question ${taken.id} was not understood.`, String(error));
    if (await mayApologise(db, taken, now())) return { text: reply.failed(home()), outcome: "ai_failed" };
    await settle(db, taken.id, { outcome: "ai_failed" });
    await quietly(whatsapp.typing(message.chatId, false));
    return null;
  }
  const { request } = asked;
  if (request === "content") return { text: reply.content(home()), outcome: "declined", request };
  if (request === "other") return { text: reply.help(), outcome: "answered", request };
  if (!askable.length || asked.unlisted) return { text: reply.unlisted(askable.map((k) => k.name)), outcome: "declined", request };
  return request === "pdf" ? pdf(db, viewer, asked, askable, taken, tools) : progress(db, viewer, asked, now());
}

/** The one account behind the sender's number. Null without one, when it is blocked, or when several accounts with different rights have it. */
export async function whoAsks(db: Db, whatsapp: WhatsApp, { sender, senderNumber }: Pick<Incoming, "sender" | "senderNumber">): Promise<Viewer | null> {
  const phone = senderNumber ?? (await whatsapp.numberOf(sender));
  if (!phone) return null;
  const rows = await db
    .select({ id: users.id, blockedAt: users.blockedAt })
    .from(users)
    .where(and(eq(users.phone, phone), eq(users.active, true)))
    .orderBy(users.id);
  if (rows.some((r) => r.blockedAt)) return null;
  const viewers = (await Promise.all(rows.map((r) => readAccount(db, r.id)))).filter((v) => v !== null);
  const [first] = viewers;
  const same = (v: Viewer) => v.level === first?.level && v.kelompokId === first.kelompokId && v.desaId === first.desaId;
  return first && viewers.every(same) ? first : null;
}

/** Who has sent, and how far reports are. Without a name that is the own kelompok, or all of them for desa and admin. */
async function progress(db: Db, viewer: Viewer, { request, kelompok, period }: Understood, now: Date): Promise<Answer> {
  const own = request === "status" && !kelompok.length && viewer.kelompokId;
  const few = kelompok.length > 0 || Boolean(own);
  const today = currentMonth(now);
  const first = parseMonthKey((await getSettings(db)).firstMonth) ?? today;
  const open = await readCurrentPeriod(db, now);
  const meant = monthsMeant(period, now);
  const reply = repliesTo(viewer);
  const say = (text: string): Answer => ({ text, outcome: "answered", request });
  if (meant && compareMonths(meant.from, today) > 0) return say(reply.notBegun(meant));
  const begun = meant && { from: meant.from, to: earlier(meant.to, today) };
  // Early in a month people also say "bulan ini" about the report that is due now, which is last month's.
  const months: Month[] = !begun ? (open ? [open] : []) : [...(period.type === "this" && open && compareMonths(open, begun.from) < 0 ? [open] : []), ...newest(begun, few ? MONTHS_OF_ONE : MONTHS_OF_ALL)];
  const known = months.filter((m) => compareMonths(m, first) >= 0);
  if (!known.length) return say(compareMonths(first, today) > 0 ? reply.notBegun({ from: first, to: first }) : reply.noMonth(first));
  const later = meant && compareMonths(meant.to, today) > 0 ? `\n\n${reply.notBegun({ from: addMonths(today, 1), to: meant.to })}` : "";

  const found = [];
  for (const month of known) found.push(await listProgress(db, viewer, month, now));
  if (!few) return say(found.map((f) => reply.submitted(f.period, f.rows, now)).join("\n\n") + later);
  const wanted = found.map(({ period: p, rows }) => ({ period: p, rows: rows.filter((r) => (own ? r.kelompok.id === own : kelompok.includes(r.kelompok.slug))) }));
  return say(reply.status(wanted, now) + later);
}

const earlier = (a: Month, b: Month) => (compareMonths(a, b) < 0 ? a : b);

const newest = (range: MonthRange, count: number) => monthsOf({ from: monthCount(range) > count ? addMonths(range.to, 1 - count) : range.from, to: range.to });

/** One kelompok's approved months, in one file. Whether this person may have it is asked here, and by `makePdf` before and after the file is made. */
async function pdf(db: Db, viewer: Viewer, { kelompok, period }: Understood, askable: Awaited<ReturnType<typeof listAskable>>, taken: Taken, { print, now = () => new Date() }: BotTools): Promise<Answer> {
  const request = "pdf";
  const reply = repliesTo(viewer);
  const say = (text: string, outcome: Outcome = "answered"): Answer => ({ text, outcome, request });
  const named = askable.filter((k) => (kelompok.length ? kelompok.includes(k.slug) : k.id === viewer.kelompokId));
  const refused = named.find((k) => !canViewKelompok(viewer, k));
  if (refused) return say(reply.notYours(refused.name), "declined");
  if (named.length > 1) return say(reply.oneAtATime());
  const [k] = named;
  if (!k) return say(reply.whichKelompok(askable.map((a) => a.name)));

  const at = now();
  const today = currentMonth(at);
  const first = parseMonthKey((await getSettings(db)).firstMonth) ?? today;
  const approved = (await listApproved(db, viewer, k)).filter((m) => compareMonths(m, first) >= 0);
  const latest = approved.at(-1) ?? (await readCurrentPeriod(db, at));
  const meant = monthsMeant(period, at, approved) ?? (latest && { from: latest, to: latest });
  if (meant && compareMonths(meant.from, today) > 0) return say(reply.notBegun(meant));
  if (!meant || compareMonths(meant.to, first) < 0) return say(reply.noMonth(first));
  const asked = monthCount(meant) > MAX_MONTHS ? { from: addMonths(meant.to, 1 - MAX_MONTHS), to: meant.to } : meant;

  const reportOf = (m: Month) => approved.find((r) => compareMonths(r, m) === 0);
  const has = monthsOf(asked).filter(reportOf);
  const missing = [];
  for (const month of monthsOf(asked).filter((m) => !reportOf(m))) {
    if (compareMonths(month, first) < 0) missing.push({ month, why: "unknown" as const });
    else if (compareMonths(month, today) > 0) missing.push({ month, why: "upcoming" as const });
    else missing.push({ month, why: (await listProgress(db, viewer, month, at)).rows.find((r) => r.kelompok.id === k.id)?.state ?? ("unknown" as const) });
  }
  const [from, to] = [has[0], has.at(-1)];
  if (!from || !to) return say(reply.noPdf(k.name, asked, reply.missing(asked, missing)));
  if (!(await mayGetPdf(db, taken, at))) return say(reply.tooManyPdfs(), "too_many");

  const range = { from, to };
  const reportId = has.length === 1 ? (reportOf(from)?.reportId ?? null) : null;
  const about = reportId ? `own_report:event-${await lastEvent(db, reportId)}` : `own_period:kelompok-${k.id}:range-${rangeKey(range)}`;
  const [account] = await db.select({ phone: users.phone }).from(users).where(eq(users.id, viewer.id));
  const order: PdfOrder = { kind: reportId ? "own_report" : "own_period", key: `${about}:user-${viewer.id}:bot`, toUserId: viewer.id, toPhone: account?.phone ?? "", reportId, periodId: null };
  try {
    const file = await makePdf(db, order, print);
    return { text: reply.pdf(k.name, range, reply.missing(asked, missing)), file, outcome: "pdf", request };
  } catch (error) {
    if (!(error instanceof NotSentError)) throw error;
    console.error(`Bot: no PDF for question ${taken.id} (${error.reason}).`, String(error));
    if (error.reason === "locked") return say(reply.locked(), "locked");
    return say(error.reason === "obsolete" ? reply.pdfChanged() : reply.pdfFailed(home()), "pdf_failed");
  }
}
