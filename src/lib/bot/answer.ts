import { and, eq } from "drizzle-orm";
import { readAccount } from "@/lib/auth/session";
import { currentPeriod } from "@/lib/data/periods";
import { listKelompokReports } from "@/lib/data/reports";
import { listAskable, listProgress } from "@/lib/data/statuses";
import { users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { canViewKelompok, type Viewer } from "@/lib/permissions";
import { MAX_MONTHS, monthCount, monthsOf, type MonthRange } from "@/lib/report/range";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { addMonths, compareMonths, currentMonth, monthLabel, parseMonthKey, type Month } from "@/lib/time";
import { makePdf, type Print } from "@/lib/whatsapp/attachment";
import { appUrl } from "@/lib/whatsapp/notices";
import { periodWish, reportWish } from "@/lib/whatsapp/own";
import { NotSentError, type OutgoingFile, type WhatsApp } from "@/lib/whatsapp/types";
import type { Incoming } from "./incoming";
import { mayApologise, mayGetPdf, mayTellStranger, settle, take, type Outcome, type Taken } from "./log";
import { monthsMeant } from "./months";
import { missingMonths, monthsAsked, texts } from "./texts";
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

/** Takes up one message: nothing when it is not for the bot, otherwise at most one answer, in the chat it came from. */
export async function answerMessage(db: Db, message: Incoming, tools: BotTools) {
  const { whatsapp, now = () => new Date() } = tools;
  const chosen = await getSettings(db);
  const on = chosen.botOn && (message.inGroup ? chosen.botGroups.includes(message.chatId) : chosen.botPrivate);
  if (!on || !message.forBot || now().getTime() - message.at.getTime() > TOO_OLD_MS) return;
  const taken = await take(db, message, now());
  if (!taken) return;
  try {
    const answer = await decide(db, message, taken, chosen.systemLocked, tools);
    if (answer) await send(whatsapp, message, answer, tools);
    if (answer) await settle(db, taken.id, { outcome: answer.outcome, request: answer.request });
  } catch (error) {
    await settle(db, taken.id, { outcome: error instanceof NotSentError ? "not_sent" : "failed" });
    console.error(`Bot: question ${taken.id} has no answer.`, String(error));
  }
}

/** Like a person: reads, types for a moment, and only then sends. WAHA advises it against blocking. */
async function send(whatsapp: WhatsApp, { chatId }: Incoming, { text, file }: Answer, { sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }: BotTools) {
  await quietly(whatsapp.typing(chatId, true));
  await sleep(Math.min(700 + text.length * 8, 3_000) + Math.random() * 1_000);
  await quietly(whatsapp.typing(chatId, false));
  await whatsapp.reply(chatId, text, file);
}

/** For what only looks better. An answer does not fail over it. */
const quietly = (work: Promise<void>) => work.catch(() => {});

async function decide(db: Db, message: Incoming, taken: Taken, locked: boolean, tools: BotTools): Promise<Answer | null> {
  const { whatsapp, understand, now = () => new Date() } = tools;
  const viewer = taken.limit === "silent" ? null : await whoAsks(db, whatsapp, message);
  if (taken.limit === "silent") return null;
  if (!viewer) {
    const say = taken.limit === "ok" && (await mayTellStranger(db, taken, now()));
    if (!say) await settle(db, taken.id, { outcome: "declined" });
    return say ? { text: texts.stranger(), outcome: "stranger" } : null;
  }
  await settle(db, taken.id, { userId: viewer.id });
  await quietly(whatsapp.seen(message.chatId, { id: message.id, sender: message.inGroup ? message.sender : null }));
  if (taken.limit === "say") return { text: texts.tooMany(), outcome: "too_many" };
  if (locked) return { text: texts.locked(), outcome: "locked" };
  if (!message.text) return { text: texts.help(), outcome: "answered", request: "other" };

  await quietly(whatsapp.typing(message.chatId, true));
  const askable = await listAskable(db, viewer);
  let asked: Understood;
  try {
    asked = await understand(message.text, { kelompok: askable, now: now() });
  } catch (error) {
    console.error(`Bot: question ${taken.id} was not understood.`, String(error));
    if (await mayApologise(db, taken, now())) return { text: texts.failed(home()), outcome: "ai_failed" };
    await settle(db, taken.id, { outcome: "ai_failed" });
    await quietly(whatsapp.typing(message.chatId, false));
    return null;
  }
  const { request } = asked;
  if (request === "content") return { text: texts.content(home()), outcome: "declined", request };
  if (request === "other") return { text: texts.help(), outcome: "answered", request };
  if (!askable.length || asked.unlisted) return { text: texts.unlisted(askable.map((k) => k.name)), outcome: "declined", request };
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
  const firstMonth = parseMonthKey((await getSettings(db)).firstMonth);
  const open = await currentPeriod(db, now);
  const meant = monthsMeant(period, now);
  // Early in a month people also say "bulan ini" about the report that is due now, which is last month's.
  const months: Month[] = !meant ? (open ? [open] : []) : [...(period.type === "this" && open && compareMonths(open, meant.from) < 0 ? [open] : []), ...newest(meant, few ? MONTHS_OF_ONE : MONTHS_OF_ALL)];
  const known = months.filter((m) => (!firstMonth || compareMonths(m, firstMonth) >= 0) && compareMonths(m, currentMonth(now)) <= 12);
  if (!known.length) return { text: texts.noMonth(firstMonth ? monthLabel(firstMonth) : monthLabel(currentMonth(now))), outcome: "answered", request };

  const found = [];
  for (const month of known) found.push(await listProgress(db, viewer, month, now));
  if (!few) return { text: found.map((f) => texts.submitted(f.period, f.rows, now)).join("\n\n"), outcome: "answered", request };
  const wanted = found.map(({ period: p, rows }) => ({ period: p, rows: rows.filter((r) => (own ? r.kelompok.id === own : kelompok.includes(r.kelompok.slug))) }));
  return { text: texts.status(wanted, now), outcome: "answered", request };
}

const newest = (range: MonthRange, count: number) => monthsOf({ from: monthCount(range) > count ? addMonths(range.to, 1 - count) : range.from, to: range.to });

/** One kelompok's approved months, in one file. Whether this person may have it is asked here, and by `makePdf` before and after the file is made. */
async function pdf(db: Db, viewer: Viewer, { kelompok, period }: Understood, askable: Awaited<ReturnType<typeof listAskable>>, taken: Taken, { print, now = () => new Date() }: BotTools): Promise<Answer> {
  const request = "pdf";
  const say = (text: string, outcome: Outcome = "answered"): Answer => ({ text, outcome, request });
  const named = askable.filter((k) => (kelompok.length ? kelompok.includes(k.slug) : k.id === viewer.kelompokId));
  const refused = named.find((k) => !canViewKelompok(viewer, k));
  if (refused) return say(texts.notYours(refused.name), "declined");
  if (named.length > 1) return say(texts.oneAtATime());
  const [k] = named;
  if (!k) return say(texts.whichKelompok(askable.map((a) => a.name)));

  const at = now();
  const reports = await listKelompokReports(db, viewer, k.id, at);
  const approved = reports.filter((r) => r.status === "approved").map((r) => r.period);
  const latest = approved.at(-1) ?? (await currentPeriod(db, at));
  const meant = monthsMeant(period, at, approved) ?? (latest && { from: latest, to: latest });
  const firstMonth = reports[0]?.period ?? latest;
  if (!meant || (firstMonth && compareMonths(meant.to, firstMonth) < 0)) return say(texts.noMonth(monthLabel(firstMonth ?? currentMonth(at))));
  const asked = monthCount(meant) > MAX_MONTHS ? { from: addMonths(meant.to, 1 - MAX_MONTHS), to: meant.to } : meant;

  const reportOf = (m: Month) => reports.find((r) => compareMonths(r.period, m) === 0);
  const isApproved = (m: Month) => reportOf(m)?.status === "approved";
  const has = monthsOf(asked).filter(isApproved);
  const missing = monthsOf(asked)
    .filter((m) => !isApproved(m))
    .map((month) => ({ month, why: reportOf(month)?.state ?? (compareMonths(month, currentMonth(at)) > 0 ? ("upcoming" as const) : ("unknown" as const)) }));
  const [from, to] = [has[0], has.at(-1)];
  if (!from || !to) return say(texts.noPdf(k.name, monthsAsked(asked), missingMonths(asked, missing)));
  if (!(await mayGetPdf(db, taken, at))) return say(texts.tooManyPdfs(), "too_many");

  const range = { from, to };
  const wish = await (has.length === 1 ? reportWish(db, viewer, { kelompokId: k.id, month: from }, at) : periodWish(db, viewer, { kelompokId: k.id, range }, at));
  const [account] = await db.select({ phone: users.phone }).from(users).where(eq(users.id, viewer.id));
  const order = { kind: wish.kind, key: `${wish.kind}:${wish.about}:user-${viewer.id}:bot`, toUserId: viewer.id, toPhone: account?.phone ?? "", reportId: wish.reportId ?? null, periodId: wish.periodId ?? null };
  try {
    const file = await makePdf(db, order, print);
    return { text: texts.pdf(k.name, range, missingMonths(asked, missing)), file, outcome: "pdf", request };
  } catch (error) {
    if (!(error instanceof NotSentError)) throw error;
    console.error(`Bot: no PDF for question ${taken.id} (${error.reason}).`, String(error));
    if (error.reason === "locked") return say(texts.locked(), "locked");
    return say(error.reason === "obsolete" ? texts.pdfChanged() : texts.pdfFailed(home()), "pdf_failed");
  }
}
