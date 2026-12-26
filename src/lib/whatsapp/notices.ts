import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { listOpenPeriods } from "@/lib/data/periods";
import { kelompok, messageOutbox, periods, reportEvents, reports, users, type Kelompok, type ReportEvent, type UserRole } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { routes } from "@/lib/routes";
import { getSettings } from "@/lib/settings";
import { monthKey, monthLabel, SYDNEY, type Month } from "@/lib/time";
import { attachmentOf } from "./attachment";
import { hasPdf, messages, type About, type NoticeKind } from "./messages";
import { COPY_KI_DAYS_BEFORE, dayKey, endOfSending, KI_WAIT_HOURS, nextSendTime, REMIND_DAYS_BEFORE, reminderTime } from "./schedule";

export type OutboxRow = typeof messageOutbox.$inferSelect;

/** Where people open the app, for links in messages. */
export function appUrl() {
  return (process.env.APP_URL || "http://localhost:3100").replace(/\/$/, "");
}

/** Without its own address, the links in messages would lead nowhere. Nothing is sent then, only logged. */
export const hasAppUrl = () => Boolean(process.env.APP_URL);

export function about(k: Pick<Kelompok, "name" | "slug">, month: Month): About {
  return { kelompok: k.name, month: monthLabel(month), link: appUrl() + routes.report(k.slug, monthKey(month)) };
}

/** Accounts in use with this role and a number. Two accounts with one number get one message. */
async function recipients(db: Db, kelompokId: number, role: UserRole) {
  const rows = await db
    .select({ id: users.id, phone: users.phone })
    .from(users)
    .where(and(eq(users.kelompokId, kelompokId), eq(users.role, role), eq(users.active, true), isNull(users.blockedAt), isNotNull(users.phone)))
    .orderBy(asc(users.id));
  return rows.filter((r, i) => rows.findIndex((other) => other.phone === r.phone) === i) as { id: number; phone: string }[];
}

/** Someone who is both penerobos and KI, or shares a number, gets one message. */
const notAlso = <T extends { phone: string }>(people: T[], others: T[]) => people.filter((p) => !others.some((o) => o.phone === p.phone));

/** Whether this number already has a PDF of an earlier version of the report, or may have it. */
async function hasEarlierPdf(db: Db, reportId: number, phone: string) {
  const [earlier] = await db
    .select({ id: messageOutbox.id })
    .from(messageOutbox)
    .where(
      and(
        eq(messageOutbox.reportId, reportId),
        eq(messageOutbox.toPhone, phone),
        inArray(messageOutbox.kind, ["approved", "own_report"]),
        inArray(messageOutbox.status, ["sent", "unknown"]),
      ),
    )
    .limit(1);
  return Boolean(earlier);
}

interface Notice {
  kind: NoticeKind;
  /** What makes it one of a kind, besides the kind and the person. */
  about: string;
  body: string;
  sendAfter: Date;
  reportId?: number;
  periodId: number;
}

/** The same notice for the same person is stored once, however often this runs and in however many copies of the app. */
async function queue(db: Db, to: { id: number; phone: string }[], notice: Notice, now: Date) {
  if (!to.length) return;
  const { about: subject, ...values } = notice;
  await db
    .insert(messageOutbox)
    .values(
      to.map((user) => ({
        ...values,
        key: `${notice.kind}:${subject}:user-${user.id}`,
        toUserId: user.id,
        toPhone: user.phone,
        createdAt: now,
      })),
    )
    .onConflictDoNothing({ target: messageOutbox.key });
}

/** Queues the message that belongs to a change of a report. Runs in the transaction of that change. */
export async function queueReportNotice(tx: Db, event: ReportEvent) {
  if (event.type === "pulled_back") return;
  const [row] = await tx
    .select({ report: reports, kelompok, period: periods })
    .from(reports)
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .where(eq(reports.id, event.reportId));
  if (!row) return;
  const { report, period } = row;
  const { timezone } = row.kelompok;
  const topic = about(row.kelompok, period);
  const sendAfter = nextSendTime(event.createdAt, timezone);
  const notice = { about: `event-${event.id}`, sendAfter, reportId: report.id, periodId: period.id };
  if (event.type === "approved") {
    const fixUntil = report.graceEndsAt && report.graceEndsAt > sendAfter ? report.graceEndsAt : null;
    const penerobos = await recipients(tx, report.kelompokId, "penerobos");
    const ki = notAlso(await recipients(tx, report.kelompokId, "ki"), penerobos);
    for (const [to, people] of [["penerobos", penerobos], ["ki", ki]] as const) {
      for (const person of people) {
        const replaces = await hasEarlierPdf(tx, report.id, person.phone);
        const body = messages.approved(topic, { to, replaces, fixUntil, timeZone: timezone });
        await queue(tx, [person], { ...notice, kind: "approved", body }, event.createdAt);
      }
    }
    return;
  }
  const body = {
    submitted: () => messages.submitted(topic),
    returned: () => messages.returned(topic, event.note ?? ""),
    reopened: () => messages.reopened(topic, event.note),
  }[event.type]();
  await queue(
    tx,
    await recipients(tx, report.kelompokId, event.type === "submitted" ? "ki" : "penerobos"),
    { ...notice, kind: event.type, body },
    event.createdAt,
  );
}

/** Queues every reminder that has fallen due. A reminder missed because the app was down goes out later the same day, not after. The same holds for the system lock: none are made while it is on. */
export async function queueReminders(db: Db, now = new Date()) {
  if ((await getSettings(db)).systemLocked) return;
  await remindPenerobos(db, now);
  await remindKi(db, now);
}

async function remindPenerobos(db: Db, now: Date) {
  const everyKelompok = await db.select().from(kelompok).where(eq(kelompok.active, true));
  for (const period of await listOpenPeriods(db, now)) {
    if (now >= period.deadlineAt) continue;
    const rows = await db.select().from(reports).where(eq(reports.periodId, period.id));
    for (const k of everyKelompok) {
      const report = rows.find((r) => r.kelompokId === k.id);
      if (report && report.status !== "draft" && report.status !== "returned") continue;
      for (const days of REMIND_DAYS_BEFORE) {
        const due = reminderTime(period.deadlineAt, days, k.timezone);
        if (now < due || now >= endOfSending(due, k.timezone) || due >= period.deadlineAt) continue;
        // It was with the KI at 09:00 and came back later that day: whoever took it back knows.
        if (report?.openedAt && report.openedAt > due) continue;
        const notice = {
          about: `period-${period.id}:kelompok-${k.id}:deadline-${dayKey(period.deadlineAt, SYDNEY)}:${days}-days`,
          sendAfter: due,
          reportId: report?.id,
          periodId: period.id,
        };
        const penerobos = await recipients(db, k.id, "penerobos");
        await queue(
          db,
          penerobos,
          { ...notice, kind: "remind_penerobos", body: messages.remind_penerobos(about(k, period), period.deadlineAt) },
          now,
        );
        if (days !== COPY_KI_DAYS_BEFORE) continue;
        await queue(
          db,
          notAlso(await recipients(db, k.id, "ki"), penerobos),
          { ...notice, kind: "remind_ki_copy", body: messages.remind_ki_copy(about(k, period), period.deadlineAt) },
          now,
        );
      }
    }
  }
}

async function remindKi(db: Db, now: Date) {
  const waiting = await db
    .select({ report: reports, kelompok, period: periods })
    .from(reports)
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .where(and(eq(reports.status, "submitted"), eq(kelompok.active, true)));
  for (const { report, kelompok: k, period } of waiting) {
    const [event] = await db
      .select()
      .from(reportEvents)
      .where(eq(reportEvents.reportId, report.id))
      .orderBy(desc(reportEvents.id))
      .limit(1);
    if (event?.type !== "submitted") continue;

    const onDeadline = reminderTime(period.deadlineAt, 0, k.timezone);
    const afterWaiting = nextSendTime(new Date(event.createdAt.getTime() + KI_WAIT_HOURS * 3_600_000), k.timezone);
    const due: { kind: NoticeKind; at: Date; body: string }[] = [];
    if (event.createdAt < onDeadline && onDeadline < period.deadlineAt && now < endOfSending(onDeadline, k.timezone)) {
      due.push({ kind: "remind_ki_deadline", at: onDeadline, body: messages.remind_ki_deadline(about(k, period), period.deadlineAt) });
    }
    due.push({ kind: "remind_ki_waiting", at: afterWaiting, body: messages.remind_ki_waiting(about(k, period)) });

    for (const { kind, at, body } of due.filter((d) => d.at <= now).sort((a, b) => a.at.getTime() - b.at.getTime())) {
      // One message a day about the same waiting report is enough.
      const earlier = await db
        .select({ key: messageOutbox.key, sendAfter: messageOutbox.sendAfter })
        .from(messageOutbox)
        .where(
          and(
            eq(messageOutbox.reportId, report.id),
            inArray(messageOutbox.kind, ["submitted", "remind_ki_deadline", "remind_ki_waiting"]),
          ),
        );
      const sameDay = earlier.some(
        (m) => m.key.includes(`:event-${event.id}:`) && dayKey(m.sendAfter, k.timezone) === dayKey(at, k.timezone),
      );
      if (sameDay) continue;
      await queue(
        db,
        await recipients(db, k.id, "ki"),
        { kind, about: `event-${event.id}`, body, sendAfter: at, reportId: report.id, periodId: period.id },
        now,
      );
    }
  }
}

/** False once something happened that makes a waiting message wrong, such as a review link for a report already approved. */
export async function stillApplies(db: Db, row: OutboxRow, now: Date): Promise<boolean> {
  if (row.toUserId !== null) {
    const [user] = await db.select({ active: users.active, blockedAt: users.blockedAt }).from(users).where(eq(users.id, row.toUserId));
    if (!user?.active || user.blockedAt) return false;
  }
  if (row.kind === "test") return true;

  if (hasPdf(row.kind)) return (await attachmentOf(db, row)) !== null;

  if (row.kind === "remind_penerobos" || row.kind === "remind_ki_copy") {
    const kelompokId = Number(/:kelompok-(\d+):/.exec(row.key)?.[1]);
    if (row.periodId === null || !kelompokId) return false;
    const [period] = await db.select().from(periods).where(eq(periods.id, row.periodId));
    const [report] = await db
      .select({ status: reports.status })
      .from(reports)
      .where(and(eq(reports.periodId, row.periodId), eq(reports.kelompokId, kelompokId)));
    const sameDeadline = period && row.key.includes(`:deadline-${dayKey(period.deadlineAt, SYDNEY)}:`);
    const unsent = !report || report.status === "draft" || report.status === "returned";
    return Boolean(sameDeadline && unsent && now < period.deadlineAt && !(period.closedAt && period.closedAt <= now));
  }

  if (row.reportId === null) return false;
  const [latest] = await db
    .select({ id: reportEvents.id })
    .from(reportEvents)
    .where(eq(reportEvents.reportId, row.reportId))
    .orderBy(desc(reportEvents.id))
    .limit(1);
  return row.key.includes(`:event-${latest?.id}:`);
}
