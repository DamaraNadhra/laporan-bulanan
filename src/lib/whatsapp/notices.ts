import { and, asc, desc, eq, inArray, isNotNull, isNull, or, ne } from "drizzle-orm";
import { listOpenPeriods } from "@/lib/data/periods";
import { kelompok, messageOutbox, periods, reportEvents, reports, users, type Kelompok, type ReportEvent, type UserRole } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { ROLE_LABEL } from "@/lib/labels";
import { decidingRoles } from "@/lib/permissions";
import { routes } from "@/lib/routes";
import { getSettings, type Settings } from "@/lib/settings";
import { monthKey, monthLabel, SYDNEY, type Month } from "@/lib/time";
import { attachmentOf } from "./attachment";
import type { OutboxNote } from "./dispatch";
import { goesAtOnce, hasPdf, messages, type About, type NoticeKind } from "./messages";
import { COPY_KI_DAYS_BEFORE, dayKey, endOfSending, KI_WAIT_HOURS, nextSendTime, REMIND_DAYS_BEFORE, reminderTime } from "./schedule";
import { switchKey, type SwitchName } from "./switches";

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

interface Person {
  id: number;
  phone: string;
}

/** Accounts in use with a number: admin's, or those with one of these roles in a kelompok. Two accounts with one number get one message. */
export async function recipients(db: Db, who: "admin" | { kelompokId: number; roles: UserRole[] }): Promise<Person[]> {
  const rows = await db
    .select({ id: users.id, phone: users.phone })
    .from(users)
    .where(
      and(
        who === "admin" ? eq(users.level, "admin") : and(eq(users.kelompokId, who.kelompokId), inArray(users.role, who.roles)),
        eq(users.active, true),
        isNull(users.blockedAt),
        isNotNull(users.phone),
      ),
    )
    .orderBy(asc(users.id));
  return rows.filter((r, i) => rows.findIndex((other) => other.phone === r.phone) === i) as Person[];
}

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

/**
 * The same notice for the same person is stored once, however often this runs and in however many copies of the app.
 * With `held` it is only written down, with the reason it does not go out.
 */
async function queue(db: Db, to: Person[], notice: Notice, now: Date, held: OutboxNote | null = null) {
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
        ...(held && { status: "logged" as const, lastError: held }),
      })),
    )
    .onConflictDoNothing({ target: messageOutbox.key });
}

interface Group {
  name: SwitchName;
  people: Person[];
  notice: Omit<Notice, "body">;
  body: (person: Person) => string | Promise<string>;
}

/**
 * Tells several groups about one thing. Someone in two of them, or who shares a number, gets the message of the first one
 * that is switched on. `notify` is false when whoever pressed the button chose to tell nobody.
 */
async function queueGroups(db: Db, chosen: Settings, groups: Group[], now: Date, notify = true) {
  const isOn = (g: Group) => chosen[switchKey(g.name)];
  const reached = new Set<string>();
  for (const group of [...groups.filter(isOn), ...groups.filter((g) => !isOn(g))]) {
    for (const person of group.people) {
      if (reached.has(person.phone)) continue;
      reached.add(person.phone);
      await queue(db, [person], { ...group.notice, body: await group.body(person) }, now, !isOn(group) ? "muted" : notify ? null : "not_wanted");
    }
  }
}

/** Queues the message that belongs to a change of a report. Runs in the transaction of that change. */
export async function queueReportNotice(tx: Db, event: ReportEvent, { notify = true }: { notify?: boolean } = {}) {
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
  const chosen = await getSettings(tx);
  const penerobos = { kelompokId: report.kelompokId, roles: ["penerobos" as const] };
  const ki = { kelompokId: report.kelompokId, roles: decidingRoles() };
  const [actor] = await tx.select({ role: users.role }).from(users).where(eq(users.id, event.actorId));
  const by = ROLE_LABEL[actor?.role === "wakil_ki" ? "wakil_ki" : "ki"].id;
  if (event.type === "approved") {
    const withPdf = async ({ phone }: Person) => messages.approved(topic, { replaces: await hasEarlierPdf(tx, report.id, phone), by });
    const link = appUrl() + routes.admin.report(row.kelompok.slug, monthKey(period));
    await queueGroups(
      tx,
      chosen,
      [
        { name: "approved_penerobos", people: await recipients(tx, penerobos), notice: { ...notice, kind: "approved" }, body: withPdf },
        { name: "approved_ki", people: await recipients(tx, ki), notice: { ...notice, kind: "approved" }, body: withPdf },
        {
          name: "approved_admin",
          people: await recipients(tx, "admin"),
          notice: { ...notice, kind: "approved_admin", sendAfter: nextSendTime(event.createdAt, SYDNEY) },
          body: () => messages.approved_admin({ ...topic, link }, by),
        },
      ],
      event.createdAt,
    );
    return;
  }
  const body = {
    submitted: () => messages.submitted(topic),
    returned: () => messages.returned(topic, event.note ?? "", by),
    reopened: () => messages.reopened(topic, event.note),
  }[event.type];
  const people = await recipients(tx, event.type === "submitted" ? ki : penerobos);
  await queueGroups(tx, chosen, [{ name: event.type, people, notice: { ...notice, kind: event.type }, body }], event.createdAt, notify);
}

/** Queues every reminder that has fallen due. A reminder missed because the app was down goes out later the same day, not after. The same holds for the system lock: none are made while it is on. */
export async function queueReminders(db: Db, now = new Date()) {
  const chosen = await getSettings(db);
  if (chosen.systemLocked) return;
  await remindPenerobos(db, chosen, now);
  await remindKi(db, chosen, now);
}

async function remindPenerobos(db: Db, chosen: Settings, now: Date) {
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
        const groups: Group[] = [
          {
            name: "remind_penerobos",
            people: await recipients(db, { kelompokId: k.id, roles: ["penerobos"] }),
            notice: { ...notice, kind: "remind_penerobos" },
            body: () => messages.remind_penerobos(about(k, period), period.deadlineAt),
          },
        ];
        if (days === COPY_KI_DAYS_BEFORE) {
          groups.push({
            name: "remind_ki_copy",
            people: await recipients(db, { kelompokId: k.id, roles: decidingRoles() }),
            notice: { ...notice, kind: "remind_ki_copy" },
            body: () => messages.remind_ki_copy(about(k, period), period.deadlineAt),
          });
        }
        await queueGroups(db, chosen, groups, now);
      }
    }
  }
}

async function remindKi(db: Db, chosen: Settings, now: Date) {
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
    const due: { kind: "remind_ki_waiting" | "remind_ki_deadline"; at: Date; body: string }[] = [];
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
            // One that is switched off told the KI nothing.
            or(isNull(messageOutbox.lastError), ne(messageOutbox.lastError, "muted" satisfies OutboxNote)),
          ),
        );
      const sameDay = earlier.some(
        (m) => m.key.includes(`:event-${event.id}:`) && dayKey(m.sendAfter, k.timezone) === dayKey(at, k.timezone),
      );
      if (sameDay) continue;
      const people = await recipients(db, { kelompokId: k.id, roles: decidingRoles() });
      const notice = { kind, about: `event-${event.id}`, sendAfter: at, reportId: report.id, periodId: period.id };
      await queueGroups(db, chosen, [{ name: kind, people, notice, body: () => body }], now);
    }
  }
}

/** False once something happened that makes a waiting message wrong, such as a review link for a report already approved. */
export async function stillApplies(db: Db, row: OutboxRow, now: Date): Promise<boolean> {
  if (row.toUserId !== null) {
    const [user] = await db.select({ active: users.active, blockedAt: users.blockedAt, level: users.level }).from(users).where(eq(users.id, row.toUserId));
    if (!user?.active || user.blockedAt) return false;
    // It leads to a page only admin can open.
    if (row.kind === "approved_admin" && user.level !== "admin") return false;
  }
  // Whether a code is still wanted is asked when it is made, right before sending.
  if (goesAtOnce(row.kind)) return true;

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
