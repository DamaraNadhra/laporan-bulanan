import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { desaAdditions, kelompok, periods, reports, users } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { inputError } from "@/lib/input-error";
import { ITEM_LABEL } from "@/lib/labels";
import { both } from "@/lib/language";
import { assertAllowed, canAddForDesa, canChangeAddition, canViewDesa, desaScope, type Viewer } from "@/lib/permissions";
import { ADDITION_SECTIONS, MAX_BULLET_LENGTH, type AdditionSection } from "@/lib/report/types";
import { assertUnlocked } from "@/lib/settings";
import { monthLabel } from "@/lib/time";
import { record } from "./history";
import { getKelompok } from "./kelompok";
import { getPeriod } from "./periods";
import type { ReportRef } from "./reports";

/** A point the desa added after a kelompok's report was approved. Never part of that report itself. */
export interface Addition {
  id: number;
  section: AdditionSection;
  text: string;
  addedBy: string;
  addedAt: Date;
  /** Null until someone corrected it. */
  changedAt: Date | null;
  canChange: boolean;
}

/**
 * What was added to these reports, by report, oldest first. Only for desa and admin, and only while a report is approved:
 * one that admin opened again leaves the desa's pages together with its additions, and both come back with the next approval.
 */
export async function additionsOf(db: Db, viewer: Viewer, reportIds: number[]): Promise<Map<number, Addition[]>> {
  assertAllowed(canViewDesa(viewer));
  const found = new Map<number, Addition[]>();
  if (!reportIds.length) return found;
  const rows = await db
    .select({ a: desaAdditions, name: users.name })
    .from(desaAdditions)
    .innerJoin(reports, eq(reports.id, desaAdditions.reportId))
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .innerJoin(users, eq(users.id, desaAdditions.addedBy))
    .where(and(inArray(desaAdditions.reportId, reportIds), eq(reports.status, "approved"), desaScope(viewer, kelompok.desaId)))
    .orderBy(asc(desaAdditions.id));
  for (const { a, name } of rows) {
    const one = { id: a.id, section: a.section as AdditionSection, text: a.body, addedBy: name, addedAt: a.createdAt, changedAt: a.changedAt, canChange: canChangeAddition(viewer, a.addedBy) };
    found.set(a.reportId, [...(found.get(a.reportId) ?? []), one]);
  }
  return found;
}

const WRONG = {
  section: both("Pilih dulu ini usulan, kendala, atau laporan lainnya.", "First choose whether this is a suggestion, a problem or another matter."),
  text: both("Tulis dulu isinya.", "Write the text first."),
  textLong: both(`Paling panjang ${MAX_BULLET_LENGTH} huruf.`, `${MAX_BULLET_LENGTH} letters at most.`),
};
const input = z.object({
  section: z.enum(ADDITION_SECTIONS, WRONG.section.id),
  text: z.string(WRONG.text.id).trim().min(1, WRONG.text.id).max(MAX_BULLET_LENGTH, WRONG.textLong.id),
});
export type AdditionInput = z.input<typeof input>;

function read(values: AdditionInput) {
  const parsed = input.safeParse(values);
  if (!parsed.success) throw inputError(parsed.error, WRONG);
  return parsed.data;
}

const noted = ({ section, text }: { section: AdditionSection; text: string }) => `${ITEM_LABEL[section].id}: ${text}`;

/** Adds a point for one kelompok. Its report has to be approved: before that, the kelompok can still write it down itself. */
export async function addForDesa(db: Db, viewer: Viewer, ref: ReportRef, values: AdditionInput, now = new Date()): Promise<number> {
  const k = await getKelompok(db, viewer, { id: ref.kelompokId });
  assertAllowed(canAddForDesa(viewer));
  const point = read(values);
  const period = await getPeriod(db, ref.month, now);
  return db.transaction(async (tx) => {
    await assertUnlocked(tx, viewer);
    const [report] = await tx
      .select({ id: reports.id, status: reports.status })
      .from(reports)
      .where(and(eq(reports.kelompokId, k.id), eq(reports.periodId, period.id)))
      .for("share");
    if (report?.status !== "approved") {
      throw new RuleError("not_approved", both(`Laporan ${k.name} belum disetujui, jadi belum bisa ditambah desa. Kelompoknya sendiri masih bisa menulisnya.`, `The ${k.name} report is not approved yet, so the desa cannot add to it. The kelompok can still write it down itself.`));
    }
    const [row] = await tx.insert(desaAdditions).values({ reportId: report.id, section: point.section, body: point.text, addedBy: viewer.id, createdAt: now }).returning({ id: desaAdditions.id });
    if (!row) throw new Error("The addition could not be saved");
    await record(tx, viewer, "menulis tambahan desa untuk {}", [`${k.name} ${monthLabel(period)}`], noted(point));
    return row.id;
  });
}

/** Throws NotFoundError for one of another desa, and ForbiddenError for one that someone else added. */
async function lockAddition(tx: Db, viewer: Viewer, id: number) {
  assertAllowed(canViewDesa(viewer));
  const [found] = await tx
    .select({ a: desaAdditions, kelompok: kelompok.name, period: { year: periods.year, month: periods.month } })
    .from(desaAdditions)
    .innerJoin(reports, eq(reports.id, desaAdditions.reportId))
    .innerJoin(kelompok, eq(kelompok.id, reports.kelompokId))
    .innerJoin(periods, eq(periods.id, reports.periodId))
    .where(and(eq(desaAdditions.id, id), desaScope(viewer, kelompok.desaId)))
    .for("update", { of: desaAdditions });
  if (!found) throw new NotFoundError(both("Tambahan ini sudah tidak ada.", "This addition is no longer there."));
  assertAllowed(canChangeAddition(viewer, found.a.addedBy));
  return { ...found.a, about: `${found.kelompok} ${monthLabel(found.period)}` };
}

export async function changeAddition(db: Db, viewer: Viewer, id: number, values: AdditionInput, now = new Date()) {
  const point = read(values);
  await db.transaction(async (tx) => {
    await assertUnlocked(tx, viewer);
    const before = await lockAddition(tx, viewer, id);
    if (before.section === point.section && before.body === point.text) return;
    await tx.update(desaAdditions).set({ section: point.section, body: point.text, changedBy: viewer.id, changedAt: now }).where(eq(desaAdditions.id, id));
    await record(tx, viewer, "mengubah tambahan desa untuk {}", [before.about], noted(point));
  });
}

/** Its text stays in admin's history. */
export async function removeAddition(db: Db, viewer: Viewer, id: number) {
  await db.transaction(async (tx) => {
    await assertUnlocked(tx, viewer);
    const before = await lockAddition(tx, viewer, id);
    await tx.delete(desaAdditions).where(eq(desaAdditions.id, id));
    await record(tx, viewer, "menghapus tambahan desa untuk {}", [before.about], noted({ section: before.section as AdditionSection, text: before.body }));
  });
}
