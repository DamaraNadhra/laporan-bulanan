import { and, asc, desc, eq, inArray, isNotNull, isNull, or, ne } from "drizzle-orm";
import { listOpenPeriods } from "@/lib/data/periods";
import { kelompok, messageOutbox, periods, reportEvents, reports, users, type Kelompok, type ReportEvent, type UserRole } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { ROLE_LABEL } from "@/lib/labels";
import { translate, type Lang } from "@/lib/language";
import { routes } from "@/lib/routes";
import { getSettings, type Settings } from "@/lib/settings";
import { monthKey, SYDNEY, type Month } from "@/lib/time";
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
  return { kelompok: k.name, month, link: appUrl() + routes.report(k.slug, monthKey(month)) };
}

interface Person {
  id: number;
  phone: string;
  language: Lang | null;
}

/** The messages in this person's own language. */
const to = (person: Person) => messages(translate(person.language));

/** Accounts in use with a number: admin's, those with one of these roles in a kelompok, or one account. Two accounts with one number get one message. */
export async function recipients(db: Db, who: "admin" | { kelompokId: number; roles: UserRole[] } | { userId: number }): Promise<Person[]> {
  const rows = await db
    .select({ id: users.id, phone: users.phone, language: users.language })
    .from(users)
    .where(
      and(
        who === "admin" ? eq(users.level, "admin") : "userId" in who ? eq(users.id, who.userId) : and(eq(users.kelompokId, who.kelompokId), inArray(users.role, who.roles)),
        eq(users.active, true),
        isNull(users.blockedAt),
        isNotNull(users.phone),
      ),
    )
    .orderBy(asc(users.id));
  return rows.filter((r, i) => rows.findIndex((other) => other.phone === r.phone) === i) as Person[];
}

/** Who has to decide about a waiting report: the KI, or the Wakil KI it was passed to. */
const whoHasIt = (db: Db, report: { kelompokId: number; passedTo: number | null }) =>
  recipients(db, report.passedTo === null ? { kelompokId: report.kelompokId, roles: ["ki"] } : { userId: report.passedTo });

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
async function queue(db: Db, user: Person, notice: Notice, now: Date, held: OutboxNote | null = null) {
  const { about: subject, ...values } = notice;
  await db
    .insert(messageOutbox)
    .values({
      ...values,
      key: `${notice.kind}:${subject}:user-${user.id}`,
      toUserId: user.id,
      toPhone: user.phone,
      createdAt: now,
      ...(held && { status: "logged" as const, lastError: held }),
    })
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
      await queue(db, person, { ...group.notice, body: await group.body(person) }, now, !isOn(group) ? "muted" : notify ? null : "not_wanted");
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
  const ki = { kelompokId: report.kelompokId, roles: ["ki" as const] };
  const [actor] = await tx.select({ role: users.role }).from(users).where(eq(users.id, event.actorId));
  const by = ROLE_LABEL[actor?.role === "wakil_ki" ? "wakil_ki" : "ki"].id;
  if (event.type === "approved") {
    const withPdf = async (person: Person) => to(person).approved(topic, { replaces: await hasEarlierPdf(tx, report.id, person.phone), by });
    const link = appUrl() + routes.admin.report(row.kelompok.slug, monthKey(period));
    await queueGroups(
      tx,
      chosen,
      [
        { name: "approved_penerobos", people: await recipients(tx, penerobos), notice: { ...notice, kind: "approved" }, body: withPdf },
        { name: "approved_ki", people: [...(await recipients(tx, ki)), ...(report.passedTo === null ? [] : await whoHasIt(tx, report))], notice: { ...notice, kind: "approved" }, body: withPdf },
        {
          name: "approved_admin",
          people: await recipients(tx, "admin"),
          notice: { ...notice, kind: "approved_admin", sendAfter: nextSendTime(event.createdAt, SYDNEY) },
          body: (person) => to(person).approved_admin({ ...topic, link }, by),
        },
      ],
      event.createdAt,
    );
    return;
  }
  const body = {
    submitted: (person: Person) => to(person).submitted(topic),
    passed_on: (person: Person) => to(person).passed_on(topic),
    returned: (person: Person) => to(person).returned(topic, event.note ?? "", by),
    reopened: (person: Person) => to(person).reopened(topic, event.note),
  }[event.type];
  const people = event.type === "submitted" || event.type === "passed_on" ? await whoHasIt(tx, report) : await recipients(tx, penerobos);
  await queueGroups(tx, chosen, [{ name: event.type, people, notice: { ...notice, kind: event.type }, body }], event.createdAt, notify);
  if (event.type === "returned" && actor?.role === "wakil_ki") {
    const toKi: Group = { name: "returned_ki", people: await recipients(tx, ki), notice: { ...notice, kind: "returned_ki" }, body: (person) => to(person).returned_ki(topic, event.note ?? "") };
    await queueGroups(tx, chosen, [toKi], event.createdAt);
  }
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
            body: (person) => to(person).remind_penerobos(about(k, period), period.deadlineAt),
          },
        ];
        if (days === COPY_KI_DAYS_BEFORE) {
          groups.push({
            name: "remind_ki_copy",
            people: await recipients(db, { kelompokId: k.id, roles: ["ki"] }),
            notice: { ...notice, kind: "remind_ki_copy" },
            body: (person) => to(person).remind_ki_copy(about(k, period), period.deadlineAt),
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
    if (event?.type !== "submitted" && event?.type !== "passed_on") continue;

    const onDeadline = reminderTime(period.deadlineAt, 0, k.timezone);
    const afterWaiting = nextSendTime(new Date(event.createdAt.getTime() + KI_WAIT_HOURS * 3_600_000), k.timezone);
    const due: { kind: "remind_ki_waiting" | "remind_ki_deadline"; at: Date; body: Group["body"] }[] = [];
    if (event.createdAt < onDeadline && onDeadline < period.deadlineAt && now < endOfSending(onDeadline, k.timezone)) {
      due.push({ kind: "remind_ki_deadline", at: onDeadline, body: (person) => to(person).remind_ki_deadline(about(k, period), period.deadlineAt) });
    }
    due.push({ kind: "remind_ki_waiting", at: afterWaiting, body: (person) => to(person).remind_ki_waiting(about(k, period)) });

    for (const { kind, at, body } of due.filter((d) => d.at <= now).sort((a, b) => a.at.getTime() - b.at.getTime())) {
      // One message a day about the same waiting report is enough.
      const earlier = await db
        .select({ key: messageOutbox.key, sendAfter: messageOutbox.sendAfter })
        .from(messageOutbox)
        .where(
          and(
            eq(messageOutbox.reportId, report.id),
            inArray(messageOutbox.kind, ["submitted", "passed_on", "remind_ki_deadline", "remind_ki_waiting"]),
            // One that is switched off told the KI nothing.
            or(isNull(messageOutbox.lastError), ne(messageOutbox.lastError, "muted" satisfies OutboxNote)),
          ),
        );
      const sameDay = earlier.some(
        (m) => m.key.includes(`:event-${event.id}:`) && dayKey(m.sendAfter, k.timezone) === dayKey(at, k.timezone),
      );
      if (sameDay) continue;
      const people = await whoHasIt(db, report);
      const notice = { kind, about: `event-${event.id}`, sendAfter: at, reportId: report.id, periodId: period.id };
      await queueGroups(db, chosen, [{ name: kind, people, notice, body }], now);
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
