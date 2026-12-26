import { asc, eq, max } from "drizzle-orm";
import { z } from "zod";
import { faq, type Faq } from "@/lib/db/schema";
import type { Db } from "@/lib/db/types";
import { NotFoundError, RuleError } from "@/lib/errors";
import { MAX_ANSWER, MAX_QUESTION } from "@/lib/faq";
import { assertAllowed, canManageFaq, type Viewer } from "@/lib/permissions";
import { record } from "./history";

const inOrder = [asc(faq.sortOrder), asc(faq.id)];

/** What everyone reads. Hidden ones stay out, for admin too, so admin sees what the others see. */
export async function listFaq(db: Db): Promise<Pick<Faq, "id" | "question" | "answer">[]> {
  return db
    .select({ id: faq.id, question: faq.question, answer: faq.answer })
    .from(faq)
    .where(eq(faq.hidden, false))
    .orderBy(...inOrder);
}

/** All of them, hidden ones included. */
export async function listAllFaq(db: Db, viewer: Viewer): Promise<Faq[]> {
  assertAllowed(canManageFaq(viewer));
  return db.select().from(faq).orderBy(...inOrder);
}

export async function getFaq(db: Db, viewer: Viewer, id: number): Promise<Faq> {
  assertAllowed(canManageFaq(viewer));
  const [row] = Number.isSafeInteger(id) && id < 2 ** 31 ? await db.select().from(faq).where(eq(faq.id, id)) : [];
  if (!row) throw new NotFoundError("Tanya jawab ini tidak ada lagi.");
  return row;
}

const input = z.object({
  question: z
    .string()
    .transform((s) => s.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(1, "Tulis pertanyaannya.").max(MAX_QUESTION, `Pertanyaan paling panjang ${MAX_QUESTION} huruf.`)),
  answer: z
    .string()
    .transform((s) => s.replace(/\r\n?/g, "\n").trim())
    .pipe(z.string().min(1, "Tulis jawabannya.").max(MAX_ANSWER, `Jawaban paling panjang ${MAX_ANSWER} huruf.`)),
});
export type FaqInput = z.input<typeof input>;

function check(values: FaqInput) {
  const parsed = input.safeParse(values);
  if (!parsed.success) throw new RuleError("input", parsed.error.issues[0]?.message ?? "Ada isian yang belum benar.");
  return parsed.data;
}

/** Added at the end. */
export async function createFaq(db: Db, viewer: Viewer, values: FaqInput): Promise<number> {
  assertAllowed(canManageFaq(viewer));
  const text = check(values);
  return db.transaction(async (tx) => {
    const [last] = await tx.select({ n: max(faq.sortOrder) }).from(faq);
    const [row] = await tx
      .insert(faq)
      .values({ ...text, sortOrder: (last?.n ?? -1) + 1, updatedBy: viewer.id })
      .returning({ id: faq.id });
    if (!row) throw new Error("The question could not be stored");
    await record(tx, viewer, "menambah tanya jawab", text.question);
    return row.id;
  });
}

export async function updateFaq(db: Db, viewer: Viewer, id: number, values: FaqInput) {
  const before = await getFaq(db, viewer, id);
  const text = check(values);
  if (text.question === before.question && text.answer === before.answer) return;
  await db.transaction(async (tx) => {
    await tx.update(faq).set({ ...text, updatedBy: viewer.id, updatedAt: new Date() }).where(eq(faq.id, id));
    await record(tx, viewer, "mengubah tanya jawab", text.question);
  });
}

export async function hideFaq(db: Db, viewer: Viewer, id: number, hidden: boolean) {
  const before = await getFaq(db, viewer, id);
  if (before.hidden === hidden) return;
  await db.transaction(async (tx) => {
    await tx.update(faq).set({ hidden, updatedBy: viewer.id, updatedAt: new Date() }).where(eq(faq.id, id));
    await record(tx, viewer, `${hidden ? "menyembunyikan" : "menampilkan lagi"} tanya jawab`, before.question);
  });
}

/** One place up or down. */
export async function moveFaq(db: Db, viewer: Viewer, id: number, by: -1 | 1) {
  assertAllowed(canManageFaq(viewer));
  await db.transaction(async (tx) => {
    const order = (await tx.select({ id: faq.id }).from(faq).orderBy(...inOrder).for("update")).map((f) => f.id);
    const from = order.indexOf(id);
    if (from < 0) throw new NotFoundError("Tanya jawab ini tidak ada lagi.");
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    order.splice(to, 0, ...order.splice(from, 1));
    for (const [sortOrder, each] of order.entries()) await tx.update(faq).set({ sortOrder }).where(eq(faq.id, each));
  });
}

export async function deleteFaq(db: Db, viewer: Viewer, id: number) {
  const before = await getFaq(db, viewer, id);
  await db.transaction(async (tx) => {
    await tx.delete(faq).where(eq(faq.id, id));
    await record(tx, viewer, "menghapus tanya jawab", before.question);
  });
}
